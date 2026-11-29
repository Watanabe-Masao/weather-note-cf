// β2 の比較ページ（#537）：高知の固定事例（太陽 +5°・−1.9°・−6.8°）で、太陽側・横・反対側を同じ視線で並べる。
// - β1：今の空の絵（shared/skyScene.ts の晴天大気。表示用の色）
// - OpenGL 参照：Bruneton のモデルを PC（Mesa llvmpipe）で計算した輝度（15 波長を CIE の等色関数で積分した表、opengl/kochi_ref）
// - WebGL 2：同じ事前計算の表（半精度）を、このブラウザで同じ視線に読み出した輝度
// 色変換：輝度 L（cd/m²、線形 sRGB）→ 1 − exp(−E·L) → sRGB の符号化。露出 E は 2 通り：
//   固定（3 事例で同じ。日没に伴う暗さを比べる）と、場面ごと（その場面の帯の明るい所（99 パーセンタイル）が白に飛ばない値。方位ごとの色を比べる）。
// β1 は物理の明るさを持たないので、色だけを並べる。
import { skyAt } from "../../../shared/sky";
import { type SceneInput, skyKindOf, skyRgb, skyWeatherFrom } from "../../../shared/skyScene";
import { directAtCloud, dipDeg, lumY, skyIrradiance, underCloud } from "./cloud";
import { HILLAIRE_PARAMS, HillaireSky } from "./hillaire";
import { CAMERA, angleDeg, azAltOf, dirOf, perspectiveDirs } from "./persp";
import { SPECTRAL_CMF, SPECTRAL_GROUPS, SPECTRAL_STEP_NM } from "./hillaire_spectral";

type View = { id: string; diff: number | null; az: number; alt: number };
type Case = { id: string; date: string; time: string; sunAlt: number; sunAz: number; views: View[] };
type Cases = { observerHeightM: number; panorama: { az: number[]; alt: number[] }; cases: Case[] };
type RefView = { luminance: number[]; spectral: number[]; radiance: number[]; transmittance: number[] };
type Ref = { meta: Record<string, Record<string, string[]>>; cases: Record<string, Record<string, RefView>> };

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const log = (t: string) => {
  $("#status").textContent = t;
};
const BOTTOM_RADIUS_KM = 6360;
const DIMS = { transmittance: [256, 64], scattering: [256, 128, 32], irradiance: [64, 16] };

/** 固定の露出（3 事例で同じ）：+5° の太陽側の低空（約 2 万 cd/m²）が白に飛ばない値。 */
const E_FIXED = 1e-4;
/** 3 波長の近似（今までの比較）の露出（Bruneton のデモと同じ 10、白は太陽スペクトル）。 */
const E_RAD = 10;
let WHITE = [1, 1, 1];

function dir(azDeg: number, altDeg: number): [number, number, number] {
  const az = (azDeg * Math.PI) / 180;
  const alt = (altDeg * Math.PI) / 180;
  return [Math.sin(az) * Math.cos(alt), Math.cos(az) * Math.cos(alt), Math.sin(alt)];
}
const srgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
function tone(l: number[], e: number, white = [1, 1, 1]): number[] {
  return l.slice(0, 3).map((x, i) => Math.round(255 * Math.min(1, Math.max(0, srgb(1 - Math.exp((-Math.max(0, x) / white[i]) * e))))));
}
const hex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const fmtE = (e: number) => e.toExponential(2).replace("e", "×10^");

// 表・帯は base64 の文字（.f16.txt。非公開のページは任意の 2 進のファイルを配らないため）
async function f16(url: string): Promise<Uint16Array> {
  const res = await fetch(url + ".txt");
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const bin = atob(await res.text());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Uint16Array(bytes.buffer);
}
function halfToFloat(h: number): number {
  const s = h & 0x8000 ? -1 : 1;
  const e = (h >> 10) & 0x1f;
  const f = h & 0x3ff;
  if (e === 0) return s * Math.pow(2, -14) * (f / 1024);
  if (e === 31) return f ? NaN : s * Infinity;
  return s * Math.pow(2, e - 15) * (1 + f / 1024);
}

const FRAGMENT = `
uniform vec3 camera;
uniform vec3 sun_direction;
uniform highp sampler2D views;
layout(location = 0) out vec4 luminance;
vec3 GetSkyLuminance(vec3 camera, vec3 view_ray, float shadow_length, vec3 sun_direction, out vec3 transmittance);
void main() {
  vec3 v = normalize(texelFetch(views, ivec2(gl_FragCoord.xy), 0).xyz);
  vec3 t;
  luminance = vec4(GetSkyLuminance(camera, v, 0.0, sun_direction, t), 1.0);
}`;

class WebGlSky {
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  floatTarget: boolean;
  constructor(shaderSource: string, tables: Record<string, Uint16Array>) {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    if (!gl) throw new Error("WebGL 2 が使えない");
    this.gl = gl;
    this.floatTarget = !!gl.getExtension("EXT_color_buffer_float");
    if (!this.floatTarget && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("浮動小数の描き先が使えない");
    const tex = (unit: number, target: number) => {
      const t = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(target, t);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (target === gl.TEXTURE_3D) gl.texParameteri(target, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    };
    tex(0, gl.TEXTURE_2D);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, DIMS.transmittance[0], DIMS.transmittance[1], 0, gl.RGBA, gl.HALF_FLOAT, tables.transmittance);
    tex(1, gl.TEXTURE_3D);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, DIMS.scattering[0], DIMS.scattering[1], DIMS.scattering[2], 0, gl.RGBA, gl.HALF_FLOAT, tables.scattering);
    tex(2, gl.TEXTURE_2D);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, DIMS.irradiance[0], DIMS.irradiance[1], 0, gl.RGBA, gl.HALF_FLOAT, tables.irradiance);
    tex(3, gl.TEXTURE_3D);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, DIMS.scattering[0], DIMS.scattering[1], DIMS.scattering[2], 0, gl.RGBA, gl.HALF_FLOAT, tables.single_mie_scattering);
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      return s;
    };
    const vs = sh(gl.VERTEX_SHADER, "#version 300 es\nlayout(location = 0) in vec2 p;\nvoid main() { gl_Position = vec4(p, 0.0, 1.0); }");
    const fs = sh(
      gl.FRAGMENT_SHADER,
      shaderSource.replace("#version 330", "#version 300 es\nprecision highp float;\nprecision highp sampler3D;\nprecision highp sampler2D;") + FRAGMENT,
    );
    const p = gl.createProgram()!;
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
    this.program = p;
    gl.useProgram(p);
    const u = (n: string) => gl.getUniformLocation(p, n);
    gl.uniform1i(u("transmittance_texture"), 0);
    gl.uniform1i(u("scattering_texture"), 1);
    gl.uniform1i(u("irradiance_texture"), 2);
    gl.uniform1i(u("single_mie_scattering_texture"), 3);
    gl.uniform1i(u("views"), 5);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  /** 方向（w×h）ごとの輝度。読み戻しまでの時間（ms）も返す。 */
  evaluate(dirs: Float32Array, w: number, h: number, heightM: number, sun: [number, number, number]): { lum: Float32Array; ms: number } {
    const gl = this.gl;
    const t0 = performance.now();
    gl.uniform3f(gl.getUniformLocation(this.program, "camera"), 0, 0, BOTTOM_RADIUS_KM + heightM / 1000);
    gl.uniform3f(gl.getUniformLocation(this.program, "sun_direction"), ...sun);
    const vt = gl.createTexture();
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, vt);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB32F, w, h, 0, gl.RGB, gl.FLOAT, dirs);
    const target = gl.createTexture();
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, target);
    gl.texImage2D(gl.TEXTURE_2D, 0, this.floatTarget ? gl.RGBA32F : gl.RGBA16F, w, h, 0, gl.RGBA, this.floatTarget ? gl.FLOAT : gl.HALF_FLOAT, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
    gl.viewport(0, 0, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const rgba = new Float32Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, rgba);
    const ms = performance.now() - t0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
    gl.deleteTexture(target);
    gl.deleteTexture(vt);
    const lum = new Float32Array(w * h * 3);
    for (let k = 0; k < w * h; k++) for (let c = 0; c < 3; c++) lum[k * 3 + c] = rgba[k * 4 + c];
    return { lum, ms };
  }
}

function beta1Scene(c: Case): SceneInput {
  // 晴れ（雲を描かない）、月なし。今の空の絵と同じ晴天大気。
  return { clear: skyAt(c.sunAlt, 1, 0, true), sunAlt: c.sunAlt, sunAz: c.sunAz, moonAlt: -30, moonAz: 0, moonLit: 0, wx: skyWeatherFrom([], 1, "47893"), seed: 1 };
}

type Result = { c: Case; webViews: Float32Array; webPano: Float32Array; refPano: Float32Array; viewMs: number; panoMs: number; eScene: number; hilViews: Float32Array; hilTrans: Float32Array; hilPano: Float32Array; hilMs: number; eHil: number; radPano: Float32Array | null; specViews: Float32Array; specPano: Float32Array; specMs: number; aerPano: Float32Array | null; aerFitPano: Float32Array | null };

/**
 * 場面ごとの露出：帯（地平線より上）の輝度（G）の 99 パーセンタイルが 0.9（1 − exp(−2.3)）になる値。
 * 画素は cos(高度)（その画素が受け持つ空の広さ）で重みを付けて数える（11/29、帯は方位 × 高度の平面の並べ方なので、
 * 高い所の画素ほど空の上では狭い。check/exposure.py で、同じ重みとの違いは E で 4〜9%）。
 */
function sceneExposure(pano: Float32Array, w: number, h: number, alt0: number, altStep: number): number {
  const v: [number, number][] = [];
  for (let j = 0; j < h; j++) {
    const alt = alt0 + j * altStep;
    if (alt < 0) continue;
    const wt = Math.cos((alt * Math.PI) / 180);
    for (let i = 0; i < w; i++) v.push([pano[(j * w + i) * 3 + 1], wt]);
  }
  v.sort((a, b) => a[0] - b[0]);
  const total = v.reduce((a, x) => a + x[1], 0);
  let acc = 0;
  for (const [g, wt] of v) if ((acc += wt) >= total * 0.99) return 2.3 / Math.max(1e-6, g);
  return 2.3 / Math.max(1e-6, v[v.length - 1][0]);
}
/** 一部だけ慣れる露出（11/29 の案 A）：固定と場面ごとの間（対数で k の割合だけ場面ごとへ寄せる）。日中と薄明の差を縮めつつ、薄明は暗いまま。 */
const ADAPT_K = 0.75;
const adapted = (eScene: number, eFixed: number) => eFixed ** (1 - ADAPT_K) * eScene ** ADAPT_K;

/** 太陽から見た 3D の角（°）。帯の上の輪（20・40・60・90°）と、表の「太陽からの角」に使う。 */
function sunAngle(az: number, alt: number, c: Case): number {
  const R = Math.PI / 180;
  const v = Math.sin(alt * R) * Math.sin(c.sunAlt * R) + Math.cos(alt * R) * Math.cos(c.sunAlt * R) * Math.cos((az - c.sunAz) * R);
  return Math.acos(Math.max(-1, Math.min(1, v))) / R;
}
const RINGS = [20, 40, 60, 90];
/** 11/13 の粒子（AOD は CAMS 全球の 17 時のモデル値、α は暫定、H は既定の 1.2 km） */
const AER = { aod: 0.17, alpha: 1.3, h: 1.2 };

function drawPanoramas(results: Result[], cases: Cases) {
  const [az0, az1, azStep] = cases.panorama.az;
  const [alt0, alt1, altStep] = cases.panorama.alt;
  const w = Math.round((az1 - az0) / azStep);
  const h = Math.round((alt1 - alt0) / altStep) + 1;
  const host = $("#panos");
  host.textContent = "";
  for (const r of results) {
    const box = document.createElement("section");
    box.className = "case";
    const title = document.createElement("h2");
    title.textContent = `${r.c.id}：${r.c.date} ${r.c.time}・太陽 高さ ${r.c.sunAlt.toFixed(1)}°・方位 ${r.c.sunAz.toFixed(1)}°`;
    const ex = document.createElement("p");
    ex.className = "ex";
    ex.textContent = `露出 E：Bruneton（輝度）固定 ${fmtE(E_FIXED)}／場面ごと ${fmtE(r.eScene)}（固定の ${(r.eScene / E_FIXED).toFixed(1)} 倍）。Hillaire（3 波長の放射輝度）固定 ${E_RAD}／場面ごと ${r.eHil.toFixed(1)}（${(r.eHil / E_RAD).toFixed(1)} 倍）`;
    box.append(title, ex);
    const at = (pano: Float32Array, i: number, j: number) => Array.from(pano.subarray((j * w + i) * 3, (j * w + i) * 3 + 3));
    const rows: [string, (i: number, j: number) => number[]][] = [
      ["β1（今の空の絵・表示の色）", (i, j) => skyRgb(beta1Scene(r.c), az0 + i * azStep, Math.max(0, alt0 + j * altStep)).map((v) => v * 255)],
      ["OpenGL 参照（PC）・固定の露出", (i, j) => tone(at(r.refPano, i, j), E_FIXED)],
      ["WebGL 2（このブラウザ）・固定の露出", (i, j) => tone(at(r.webPano, i, j), E_FIXED)],
      ["WebGL 2（このブラウザ）・場面ごとの露出", (i, j) => tone(at(r.webPano, i, j), r.eScene)],
      [`WebGL 2（このブラウザ）・一部だけ慣れる露出（固定と場面ごとの間、k=${ADAPT_K}）`, (i, j) => tone(at(r.webPano, i, j), adapted(r.eScene, E_FIXED))],
      ...((r.aerPano && r.aerFitPano
        ? [
            [`Hillaire（15 波長）・AOD ${AER.aod}（11/13）・多重散乱の補正なし・一部だけ慣れる露出`, (i: number, j: number) => tone(at(r.aerPano!, i, j), adapted(sceneExposure(r.aerPano!, w, h, alt0, altStep), E_FIXED))],
            [`Hillaire（15 波長）・AOD ${AER.aod}（11/13）・多重散乱の補正あり（MC に合わせた式）・一部だけ慣れる露出`, (i: number, j: number) => tone(at(r.aerFitPano!, i, j), adapted(sceneExposure(r.aerFitPano!, w, h, alt0, altStep), E_FIXED))],
          ]
        : []) as [string, (i: number, j: number) => number[]][]),
      ["Hillaire（WebGL 2、3 波長）・固定の露出", (i, j) => tone(at(r.hilPano, i, j), E_RAD, WHITE)],
      ["Hillaire（WebGL 2、3 波長）・場面ごとの露出", (i, j) => tone(at(r.hilPano, i, j), r.eHil, WHITE)],
    ];
    // Hillaire の 15 波長（Bruneton の 15 波長と同じ表示・同じ露出。11/27）
    rows.splice(4, 0, ["Hillaire（WebGL 2、15 波長・Bruneton と同じ表示）・Bruneton と同じ場面ごとの露出", (i, j) => tone(at(r.specPano, i, j), r.eScene)]);
    // 同じ 3 波長・同じ表示・同じ露出の Bruneton（方式の違いだけを見る。11/27）
    const rp = r.radPano;
    if (rp) {
      rows.splice(rows.length - 2, 0, ["Bruneton（PC、3 波長・Hillaire と同じ表示）・固定の露出", (i, j) => tone(at(rp, i, j), E_RAD, WHITE)]);
      rows.push(["Bruneton（PC、3 波長・Hillaire と同じ表示）・Hillaire と同じ場面ごとの露出", (i, j) => tone(at(rp, i, j), r.eHil, WHITE)]);
    }
    for (const [label, px] of rows) {
      const fig = document.createElement("figure");
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      const g = cv.getContext("2d")!;
      const img = g.createImageData(w, h);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const c = px(i, j);
          const k = ((h - 1 - j) * w + i) * 4;
          img.data[k] = c[0];
          img.data[k + 1] = c[1];
          img.data[k + 2] = c[2];
          img.data[k + 3] = 255;
        }
      // 太陽から 20・40・60・90° の輪（3D の角。帯の上では、高い所ほど横に広がった形になる）
      for (let j = 1; j < h; j++)
        for (let i = 1; i < w; i += 2) {
          const a = sunAngle(az0 + i * azStep, alt0 + j * altStep, r.c);
          const below = sunAngle(az0 + i * azStep, alt0 + (j - 1) * altStep, r.c);
          const left = sunAngle(az0 + (i - 1) * azStep, alt0 + j * altStep, r.c);
          if (RINGS.some((d) => (a < d) !== (below < d) || (a < d) !== (left < d))) {
            const k = ((h - 1 - j) * w + i) * 4;
            img.data[k] = 255;
            img.data[k + 1] = 230;
            img.data[k + 2] = 150;
          }
        }
      g.putImageData(img, 0, 0);
      const sx = ((r.c.sunAz - az0) / (az1 - az0)) * w;
      g.fillStyle = "#fff";
      g.fillRect(Math.round(sx), h - 6, 1, 6);
      const ticks = document.createElement("div");
      ticks.className = "ticks";
      ticks.innerHTML = ["北", "東", "南", "西", "北"].map((t, k) => `<span style="left:${k * 25}%">${t}</span>`).join("");
      const cap = document.createElement("figcaption");
      cap.textContent = `${label}（点線は太陽から 20・40・60・90°）`;
      fig.append(cv, ticks, cap);
      box.append(fig);
    }
    host.append(box);
  }
}

/**
 * 雲を重ねた比較（11/29、渡辺さん「β2 と比較できるように空の絵にも」）。同じ時刻・同じ天気で、β1（今の空の絵：天気の言葉から雲の量を決め、
 * 表示用の色で描く）と、β2（Hillaire 15 波長の晴天に cloud.ts の一様な 1 枚の雲を重ねる。物理の明るさ）を並べる。
 * β2 の露出は晴れの空で決めた「一部だけ慣れる」露出のまま（雲で暗くなった分は暗く見える）。β1 は表示の色なので、明るさは比べられない。
 */
const WX = [
  { id: "thin", label: "薄曇り", text: "薄曇", tau: 3 },
  { id: "cloudy", label: "曇り", text: "曇", tau: 10 },
  { id: "thick", label: "厚い曇り", text: "曇", tau: 30 },
  { id: "rain", label: "雨（仮）", text: "雨", tau: 80 },
];
let lastResults: Result[] = [];
let lastCases: Cases | null = null;
function beta1Weather(c: Case, text: string): SceneInput {
  return { ...beta1Scene(c), wx: { kind: skyKindOf(text), source: "予報", text, hour: null } };
}
function drawWeather() {
  const host = document.querySelector("#wxpanos");
  const cases = lastCases;
  if (!host || !cases) return;
  const wx = WX.find((x) => x.id === ($("#wxsel") as HTMLSelectElement).value) ?? WX[1];
  const hc = Number(($("#wxh") as HTMLSelectElement).value) || 2;
  const tauPath = Number((document.querySelector("#wxpath") as HTMLSelectElement | null)?.value ?? 0) || 0;
  const [az0, az1, azStep] = cases.panorama.az;
  const [alt0, alt1, altStep] = cases.panorama.alt;
  const w = Math.round((az1 - az0) / azStep);
  const h = Math.round((alt1 - alt0) / altStep) + 1;
  const sunScale = Number(new URLSearchParams(location.search).get("sun")) || 1;
  host.textContent = "";
  for (const r of lastResults) {
    const zi = r.c.views.findIndex((v) => v.id === "zenith");
    const eSky = skyIrradiance(r.specPano, w, h, alt0, altStep, azStep, r.specViews.subarray(zi * 3, zi * 3 + 3));
    const cl = underCloud(r.specPano, w, h, alt0, altStep, wx.tau, r.c.sunAlt, hc, eSky, sunScale, 0.85, { az0, azStep, sunAz: r.c.sunAz, tauSunPath: tauPath });
    // 高さ 30° の太陽側と反太陽側の輝度 Y の比（雲が「どちらから明るく見えるか」）
    const pix = (azd: number, altd: number) => {
      const i = Math.round((((azd - az0) % 360) + 360) % 360 / azStep) % w;
      const j = Math.round((altd - alt0) / altStep);
      return lumY(cl.subarray((j * w + i) * 3, (j * w + i) * 3 + 3));
    };
    const sideRatio = pix(r.c.sunAz, 30) / pix(r.c.sunAz + 180, 30);
    const dc = directAtCloud(r.c.sunAlt, hc, sunScale);
    const meanY = (p: Float32Array) => {
      let s = 0;
      let n = 0;
      for (let j = 0; j < h; j++) if (alt0 + j * altStep >= 0) for (let i = 0; i < w; i++) (s += lumY(p.subarray((j * w + i) * 3))), n++;
      return s / n;
    };
    const ratio = meanY(cl) / meanY(r.specPano);
    const e = adapted(r.eScene, E_FIXED);
    const at = (pano: Float32Array, i: number, j: number) => Array.from(pano.subarray((j * w + i) * 3, (j * w + i) * 3 + 3));
    const box = document.createElement("section");
    box.className = "case";
    const title = document.createElement("h2");
    title.textContent = `${r.c.id}：太陽 高さ ${r.c.sunAlt.toFixed(1)}°・${wx.label}`;
    const ex = document.createElement("p");
    ex.className = "ex";
    const sunNote = r.c.sunAlt > 0 ? "雲の上から日が当たる" : dc.visible ? `地上は日没後だが、高さ ${hc} km の雲の底には直射が届く（雲の高さの見かけの地平線は ${dipDeg(hc).toFixed(2)}° 下）` : `高さ ${hc} km の雲は地球の影（見かけの地平線は ${dipDeg(hc).toFixed(2)}° 下）`;
    ex.textContent = `β2：τ ${wx.tau}・雲の高さ ${hc} km。${sunNote}。空の平均の輝度 Y は晴れの ${ratio.toFixed(2)} 倍。高さ 30° の太陽側 ÷ 反太陽側 ${sideRatio.toFixed(2)}。${tauPath > 0 ? `太陽からの経路に別の雲（τ ${tauPath}、直射は ${Math.exp(-tauPath).toFixed(2)} 倍）。` : ""}β1：天気「${wx.text}」として描いた今の空の絵。`;
    box.append(title, ex);
    const rows: [string, (i: number, j: number) => number[]][] = [
      ["β1（今の空の絵）・晴れ", (i, j) => skyRgb(beta1Scene(r.c), az0 + i * azStep, Math.max(0, alt0 + j * altStep)).map((v) => v * 255)],
      [`β1（今の空の絵）・天気「${wx.text}」`, (i, j) => skyRgb(beta1Weather(r.c, wx.text), az0 + i * azStep, Math.max(0, alt0 + j * altStep)).map((v) => v * 255)],
      ["β2（Hillaire 15 波長）・晴れ・一部だけ慣れる露出", (i, j) => tone(at(r.specPano, i, j), e)],
      [`β2（Hillaire 15 波長＋一様な雲）・${wx.label} τ ${wx.tau}・雲 ${hc} km${tauPath > 0 ? `・太陽への経路の雲 τ ${tauPath}` : ""}・晴れと同じ露出`, (i, j) => tone(at(cl, i, j), e)],
    ];
    for (const [label, px] of rows) {
      const fig = document.createElement("figure");
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      const g = cv.getContext("2d")!;
      const img = g.createImageData(w, h);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const c = px(i, j);
          const k = ((h - 1 - j) * w + i) * 4;
          img.data[k] = c[0];
          img.data[k + 1] = c[1];
          img.data[k + 2] = c[2];
          img.data[k + 3] = 255;
        }
      g.putImageData(img, 0, 0);
      const sx = ((r.c.sunAz - az0) / (az1 - az0)) * w;
      g.fillStyle = "#fff";
      g.fillRect(Math.round(sx), h - 6, 1, 6);
      const ticks = document.createElement("div");
      ticks.className = "ticks";
      ticks.innerHTML = ["北", "東", "南", "西", "北"].map((t, k) => `<span style="left:${k * 25}%">${t}</span>`).join("");
      const cap = document.createElement("figcaption");
      cap.textContent = label;
      fig.append(cv, ticks, cap);
      box.append(fig);
    }
    host.append(box);
  }
}

/** 透視図のための計算（main で設定）：視線の並び → 15 波長の輝度（線形 sRGB、cd/m²）と、3 波長（680・550・440 nm）の放射輝度 */
// 視線は横 w × 縦 h で渡す（1 行に並べると、表の幅の上限（多くは 16384）を超えて 0 になる）
let perspEval: { spec: (d: Float32Array, w: number, h: number, sun: [number, number, number]) => Float32Array; hil: (d: Float32Array, w: number, h: number, sun: [number, number, number]) => Float32Array; f0: number } | null = null;
let perspState = { k: 0, az: 0, alt: 10 };
const PW = 240;
const PH = Math.round((PW * Math.tan((CAMERA.vfov / 2) * Math.PI / 180)) / Math.tan((CAMERA.hfov / 2) * Math.PI / 180));
function drawPersp() {
  const host = document.querySelector("#perspbody");
  const cases = lastCases;
  if (!host || !cases || !perspEval) return;
  const r = lastResults[perspState.k];
  if (!r) return;
  const [az0, az1, azStep] = cases.panorama.az;
  const [alt0, alt1, altStep] = cases.panorama.alt;
  const w = Math.round((az1 - az0) / azStep);
  const h = Math.round((alt1 - alt0) / altStep) + 1;
  const sun = dir(r.c.sunAz, r.c.sunAlt);
  const e = adapted(r.eScene, E_FIXED);
  const ringHit = (a: number[], b: number[], c: number[]) => {
    const x = angleDeg(a, sun);
    const y = angleDeg(b, sun);
    const z = angleDeg(c, sun);
    return RINGS.some((d) => (x < d) !== (y < d) || (x < d) !== (z < d));
  };
  // 帯（クリックで向きを変える）。透視図の枠を帯の上に描く（四角い画面が帯ではゆがんだ形になる）
  const band = document.createElement("canvas");
  band.width = w;
  band.height = h;
  band.style.cursor = "crosshair";
  const g = band.getContext("2d")!;
  const img = g.createImageData(w, h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const c = tone(Array.from(r.specPano.subarray((j * w + i) * 3, (j * w + i) * 3 + 3)), e);
      const k = ((h - 1 - j) * w + i) * 4;
      img.data.set([c[0], c[1], c[2], 255], k);
    }
  g.putImageData(img, 0, 0);
  const toBand = (d: number[]) => {
    const [a, l] = azAltOf(d);
    return [((a - az0 + 360) % 360) / azStep, h - 1 - (l - alt0) / altStep];
  };
  const edge = perspectiveDirs(perspState.az, perspState.alt, 48, 64);
  g.fillStyle = "#ffd54a";
  for (let j = 0; j < 64; j++)
    for (let i = 0; i < 48; i++) {
      if (i !== 0 && i !== 47 && j !== 0 && j !== 63) continue;
      const [x, y] = toBand(Array.from(edge.subarray((j * 48 + i) * 3, (j * 48 + i) * 3 + 3)));
      if (y >= 0 && y < h) g.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
  const [cx, cy] = toBand(dirOf(perspState.az, perspState.alt));
  g.strokeStyle = "#fff";
  g.strokeRect(Math.round(cx) - 3, Math.round(cy) - 3, 7, 7);
  const sx = ((r.c.sunAz - az0) / (az1 - az0)) * w;
  g.fillStyle = "#fff";
  g.fillRect(Math.round(sx), h - 6, 1, 6);
  // 透視図（画素ごとの 3D の視線で計算し直す）
  const pd = perspectiveDirs(perspState.az, perspState.alt, PW, PH);
  const t0 = performance.now();
  const lum = perspEval.spec(pd, PW, PH, sun);
  const ms = performance.now() - t0;
  const pc = document.createElement("canvas");
  pc.width = PW;
  pc.height = PH;
  pc.style.cursor = "crosshair";
  const pg = pc.getContext("2d")!;
  const pimg = pg.createImageData(PW, PH);
  const at = (i: number, j: number) => Array.from(pd.subarray((j * PW + i) * 3, (j * PW + i) * 3 + 3));
  for (let j = 0; j < PH; j++)
    for (let i = 0; i < PW; i++) {
      const d = at(i, j);
      let c = d[2] < 0 ? [24, 22, 20] : tone(Array.from(lum.subarray((j * PW + i) * 3, (j * PW + i) * 3 + 3)), e);
      if (i > 0 && j > 0 && ringHit(d, at(i - 1, j), at(i, j - 1)) && (i + j) % 3 !== 0) c = [255, 213, 74];
      if (j > 0 && (d[2] < 0) !== (at(i, j - 1)[2] < 0)) c = [255, 255, 255];
      pimg.data.set([c[0], c[1], c[2], 255], (j * PW + i) * 4);
    }
  pg.putImageData(pimg, 0, 0);
  const out = document.createElement("div");
  out.className = "ex";
  out.id = "perspread";
  const readout = (d: number[], bandPix: [number, number] | null, where: string) => {
    const [a, l] = azAltOf(d);
    const one = new Float32Array(d);
    const y = lumY(perspEval!.spec(one, 1, 1, sun));
    const l550 = perspEval!.hil(one, 1, 1, sun)[1] / perspEval!.f0;
    let bandTxt = "（帯の外：帯は高さ −2〜60°）";
    if (bandPix) {
      const [bi, bj] = bandPix;
      const by = lumY(r.specPano.subarray((bj * w + bi) * 3, (bj * w + bi) * 3 + 3));
      const b550 = r.hilPano[(bj * w + bi) * 3 + 1] / perspEval!.f0;
      const bd = dirOf(az0 + bi * azStep, alt0 + bj * altStep);
      bandTxt = `帯のいちばん近い画素（方位 ${(az0 + bi * azStep).toFixed(1)}°・高さ ${(alt0 + bj * altStep).toFixed(1)}°、視線との角 ${angleDeg(bd, d).toFixed(2)}°）：Y ${by.toPrecision(4)} cd/m²・550 nm ${(b550 * 1e6).toPrecision(4)}（計算し直した値との比 ${(by / y).toFixed(3)}・${(b550 / l550).toFixed(3)}）`;
    }
    out.innerHTML = `<b>${where}</b>：方位 ${a.toFixed(1)}°・高さ ${l.toFixed(1)}°・太陽からの角 ${angleDeg(d, sun).toFixed(1)}°（3D）。この視線で計算し直した値：輝度 Y ${y.toPrecision(4)} cd/m²、550 nm の放射輝度 ${(l550 * 1e6).toPrecision(4)}（L/F₀、10⁻⁶ sr⁻¹）。<br>${bandTxt}。<br>帯の上では、この高さの方位 1° は実際の角 ${Math.cos(l * Math.PI / 180).toFixed(3)}°。`;
  };
  const bandPixOf = (d: number[]): [number, number] | null => {
    const [a, l] = azAltOf(d);
    const bj = Math.round((l - alt0) / altStep);
    if (bj < 0 || bj >= h) return null;
    return [Math.round(((a - az0 + 360) % 360) / azStep) % w, bj];
  };
  band.onclick = (ev) => {
    const rc = band.getBoundingClientRect();
    const i = ((ev.clientX - rc.left) / rc.width) * w;
    const j = h - 1 - ((ev.clientY - rc.top) / rc.height) * h;
    perspState = { ...perspState, az: az0 + i * azStep, alt: Math.max(-2, Math.min(85, alt0 + j * altStep)) };
    drawPersp();
  };
  pc.onclick = (ev) => {
    const rc = pc.getBoundingClientRect();
    const i = Math.min(PW - 1, Math.floor(((ev.clientX - rc.left) / rc.width) * PW));
    const j = Math.min(PH - 1, Math.floor(((ev.clientY - rc.top) / rc.height) * PH));
    const d = at(i, j);
    readout(d, bandPixOf(d), "透視図でタップした点");
  };
  host.textContent = "";
  const f1 = document.createElement("figure");
  const t1 = document.createElement("div");
  t1.className = "ticks";
  t1.innerHTML = ["北", "東", "南", "西", "北"].map((t, k) => `<span style="left:${k * 25}%">${t}</span>`).join("");
  const c1 = document.createElement("figcaption");
  c1.textContent = `β2（Hillaire 15 波長）の帯・一部だけ慣れる露出。黄色の点線は透視図の枠（四角い画面が帯の上ではこう広がる）、白い四角は透視図の中心。帯をタップすると透視図がその方向を向く。`;
  f1.append(band, t1, c1);
  const f2 = document.createElement("figure");
  f2.style.maxWidth = "360px";
  const c2 = document.createElement("figcaption");
  c2.textContent = `透視図：iPhone の広角（1×）を縦に持った画角（横 ${CAMERA.hfov}°・縦 ${CAMERA.vfov}°、回転なし）。画素ごとの 3D の視線で計算し直したもの（${PW}×${PH}、${ms.toFixed(0)} ms）。黄色は太陽から 20・40・60・90° の輪、白い線は地平線。タップした点の値を下に出す。`;
  f2.append(pc, c2);
  host.append(f1, f2, out);
  readout(dirOf(perspState.az, perspState.alt), bandPixOf(dirOf(perspState.az, perspState.alt)), "透視図の中心");
}

function drawTable(results: Result[], ref: Ref) {
  const host = $("#table");
  host.textContent = "";
  const t = document.createElement("table");
  t.innerHTML =
    "<thead><tr><th>事例</th><th>視線</th><th>太陽からの角（3D）</th><th>β1</th><th>WebGL 2（場面ごと）</th><th>多波長 CPU（場面ごと）</th><th>3 波長の近似</th><th>Hillaire（3 波長）</th><th>Hillaire（15 波長・場面ごと）</th><th>輝度 cd/m²（OpenGL、15 波長）</th><th>多波長 CPU / 15 波長</th><th>WebGL / OpenGL</th><th>550 nm mW（Bruneton / Hillaire）</th><th>透過率（680/550/440 nm）</th></tr></thead>";
  const tb = document.createElement("tbody");
  for (const r of results) {
    r.c.views.forEach((v, k) => {
      if (!(v.id === "zenith" || [0, 90, 180].includes(v.diff ?? -1)) || ![3, 20, 90].includes(v.alt)) return;
      const o = ref.cases[r.c.id][v.id];
      const web = Array.from(r.webViews.subarray(k * 3, k * 3 + 3));
      const b1 = skyRgb(beta1Scene(r.c), v.az, v.alt).map((x) => x * 255);
      const sw = (c: number[]) => `<span class="sw" style="background:${hex(c)}"></span>${hex(c)}`;
      const hil = Array.from(r.hilViews.subarray(k * 3, k * 3 + 3));
      const ratio = (a: number[], b: number[]) => a.map((x, i) => (Math.abs(b[i]) > 1 ? (x / b[i]).toFixed(3) : "—")).join(" / ");
      // 名前は方位の差（0・90・180°）で付けている。高い所では 3D の角と違うので、隣に 3D の角を出す（11/29）
      const name = v.id === "zenith" ? "天頂" : `${v.diff === 0 ? "太陽側" : v.diff === 90 ? "横" : "反対側"}（方位差 ${v.diff}°）・高さ ${v.alt}°`;
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${r.c.id}</td><td>${name}</td><td>${sunAngle(v.az, v.alt, r.c).toFixed(1)}°</td><td>${sw(b1)}</td><td>${sw(tone(web, r.eScene))}</td><td>${sw(tone(o.spectral, r.eScene))}</td><td>${sw(
        tone(o.radiance, E_RAD, WHITE),
      )}</td><td>${sw(tone(hil, E_RAD, WHITE))}</td><td>${sw(tone(Array.from(r.specViews.subarray(k * 3, k * 3 + 3)), r.eScene))}</td><td>${o.luminance.map((x) => x.toFixed(1)).join(" / ")}</td><td>${ratio(o.spectral, o.luminance)}</td><td>${ratio(web, o.luminance)}</td><td>${(o.radiance[1] * 1000).toFixed(2)} / ${(hil[1] * 1000).toFixed(2)}</td><td>${o.transmittance
        .map((x) => x.toFixed(3))
        .join(" / ")}</td>`;
      tb.append(tr);
    });
  }
  t.append(tb);
  host.append(t);
}

async function main() {
  const t0 = performance.now();
  log("読み込み中…");
  const [cases, ref, shader, transmittance, scattering, single_mie_scattering, irradiance] = await Promise.all([
    fetch("data/cases.json").then((r) => r.json() as Promise<Cases>),
    fetch("data/ref.json").then((r) => r.json() as Promise<Ref>),
    fetch("data/atmosphere_shader.glsl").then((r) => r.text()),
    f16("data/transmittance.f16"),
    f16("data/scattering.f16"),
    f16("data/single_mie_scattering.f16"),
    f16("data/irradiance.f16"),
  ]);
  const tLoad = performance.now() - t0;
  WHITE = (ref.meta.radiance.white_point?.[0] ?? "1 1 1").split(" ").map(Number);
  const t1 = performance.now();
  const sky = new WebGlSky(shader, { transmittance, scattering, single_mie_scattering, irradiance });
  const tInit = performance.now() - t1;
  const [az0, az1, azStep] = cases.panorama.az;
  const [alt0, alt1, altStep] = cases.panorama.alt;
  const w = Math.round((az1 - az0) / azStep);
  const h = Math.round((alt1 - alt0) / altStep) + 1;
  const pano = new Float32Array(w * h * 3);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pano.set(dir(az0 + i * azStep, alt0 + j * altStep), (j * w + i) * 3);
  const hgl = document.createElement("canvas").getContext("webgl2");
  if (!hgl) throw new Error("WebGL 2 が使えない");
  // Hillaire の視線あたりの段数（?steps=192 などで変える。−6.8° の東の暗い弧が刻み数で動くかを見る）
  const steps = Number(new URLSearchParams(location.search).get("steps")) || 96;
  // 多重散乱の表の大きさ（?ms=32 など。既定 128：32 では深い薄明の暗い側が 2〜3 倍明るく出た、results.md 21:40）
  const msSize = Number(new URLSearchParams(location.search).get("ms")) || 128;
  // 太陽の放射照度の倍率（?sun=1.0343 など。地球と太陽の距離による (1 au / r)²。既定 1＝平均の距離。11/27 比較）
  const sunScale = Number(new URLSearchParams(location.search).get("sun")) || 1;
  const hil = new HillaireSky(hgl, steps, msSize, { solarIrradiance: HILLAIRE_PARAMS.solarIrradiance.map((x) => x * sunScale) });
  // Hillaire の多波長（15 波長を 3 波長ずつ 5 回、Bruneton と同じ等色関数で輝度に。11/27）。表は 5 組（作る時間に含む）
  const tSpec0 = performance.now();
  const spec = SPECTRAL_GROUPS.map((g) => new HillaireSky(hgl, steps, msSize, { ...g, solarIrradiance: g.solarIrradiance.map((x) => x * sunScale) }));
  // 11/13 の AOD（CAMS 全球のモデル値 0.17、α 1.3 は暫定、H 1.2 km）を入れた Hillaire（15 波長）を、多重散乱の補正なし・ありで（11/29）
  const aerOf = (fit: number) =>
    SPECTRAL_GROUPS.map((g) => {
      const e = g.lambdas.map((l) => (AER.aod / AER.h) * Math.pow(l / 550, -AER.alpha));
      return new HillaireSky(hgl, steps, msSize, { ...g, solarIrradiance: g.solarIrradiance.map((x) => x * sunScale), mieExtinction: e, mieScattering: e.map((x) => 0.9 * x), mieScaleHeight: AER.h, msLambdas: g.lambdas, msFit: fit });
    });
  // 重いので、ボタンを押したときだけ作る（11/29：比較ページ全体で 15 波長を 3 組作ると、端末によっては重すぎた）
  const buildAer = async () => {
    const aer = aerOf(0);
    const aerFit = aerOf(1);
    for (const r of results) {
      const sun = dir(r.c.sunAz, r.c.sunAlt);
      r.aerPano = toLum(aer.map((x) => x.evaluate(pano, w, h, cases.observerHeightM, sun).rad), w * h);
      r.aerFitPano = toLum(aerFit.map((x) => x.evaluate(pano, w, h, cases.observerHeightM, sun).rad), w * h);
      await new Promise((ok) => setTimeout(ok, 0));
    }
    drawPanoramas(results, cases);
  };
  const specLutMs = performance.now() - tSpec0;
  const XYZ_TO_SRGB = [
    [3.2406, -1.5372, -0.4986],
    [-0.9689, 1.8758, 0.0415],
    [0.0557, -0.204, 1.057],
  ];
  /** 5 回の 3 波長の放射輝度 → 線形 sRGB の輝度（cd/m²）。枠 R・G・B は λ[3g+2]・λ[3g+1]・λ[3g]（spec.sh と同じ）。 */
  const toLum = (outs: Float32Array[], n: number) => {
    const o = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const xyz = [0, 0, 0];
      outs.forEach((rad, g) => {
        for (let ch = 0; ch < 3; ch++) {
          const wgt = SPECTRAL_CMF[3 * g + (2 - ch)];
          const L = rad[k * 3 + ch];
          for (let q = 0; q < 3; q++) xyz[q] += 683 * SPECTRAL_STEP_NM * L * wgt[q];
        }
      });
      for (let q = 0; q < 3; q++) o[k * 3 + q] = XYZ_TO_SRGB[q][0] * xyz[0] + XYZ_TO_SRGB[q][1] * xyz[1] + XYZ_TO_SRGB[q][2] * xyz[2];
    }
    return o;
  };
  const results: Result[] = [];
  for (const c of cases.cases) {
    const sun = dir(c.sunAz, c.sunAlt);
    const vd = new Float32Array(c.views.length * 3);
    c.views.forEach((v, k) => vd.set(dir(v.az, v.alt), k * 3));
    const a = sky.evaluate(vd, c.views.length, 1, cases.observerHeightM, sun);
    const b = sky.evaluate(pano, w, h, cases.observerHeightM, sun);
    const raw = await f16(`data/${c.id}.pano.f16`);
    const refPano = new Float32Array(raw.length);
    for (let k = 0; k < raw.length; k++) refPano[k] = halfToFloat(raw[k]);
    const hv = hil.evaluate(vd, c.views.length, 1, cases.observerHeightM, sun);
    const hp = hil.evaluate(pano, w, h, cases.observerHeightM, sun);
    let radPano: Float32Array | null = null;
    try {
      const rr = await f16(`data/${c.id}.radpano.f16`);
      radPano = new Float32Array(rr.length);
      for (let k = 0; k < rr.length; k++) radPano[k] = halfToFloat(rr[k]);
    } catch {
      radPano = null; // 古いデータ（3 波長の帯なし）
    }
    const sv = spec.map((x) => x.evaluate(vd, c.views.length, 1, cases.observerHeightM, sun).rad);
    const tSp = performance.now();
    const sp = spec.map((x) => x.evaluate(pano, w, h, cases.observerHeightM, sun).rad);
    const specMs = performance.now() - tSp;
    const hpWhite = new Float32Array(hp.rad.length);
    for (let k = 0; k < hp.rad.length; k++) hpWhite[k] = hp.rad[k] / WHITE[k % 3];
    results.push({
      c,
      webViews: a.lum,
      webPano: b.lum,
      refPano,
      viewMs: a.ms,
      panoMs: b.ms,
      eScene: sceneExposure(b.lum, w, h, alt0, altStep),
      hilViews: hv.rad,
      hilTrans: hv.trans,
      hilPano: hp.rad,
      hilMs: hp.ms,
      radPano,
      specViews: toLum(sv, c.views.length),
      specPano: toLum(sp, w * h),
      aerPano: null,
      aerFitPano: null,
      specMs,
      eHil: sceneExposure(hpWhite, w, h, alt0, altStep),
    });
  }
  let worst = 0;
  for (const r of results)
    r.c.views.forEach((v, k) => {
      const o = ref.cases[r.c.id][v.id].luminance;
      for (let i = 0; i < 3; i++) if (o[i] > 1) worst = Math.max(worst, Math.abs(r.webViews[k * 3 + i] / o[i] - 1));
    });
  const gl = sky.gl;
  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  const info = {
    renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    floatTarget: sky.floatTarget,
    loadMs: Math.round(tLoad),
    initMs: Math.round(tInit),
    viewsMs: results.map((r) => +r.viewMs.toFixed(1)),
    panoMs: results.map((r) => +r.panoMs.toFixed(1)),
    worstRelDiff: +worst.toPrecision(3),
    exposures: results.map((r) => ({ id: r.c.id, fixed: E_FIXED, scene: +r.eScene.toPrecision(3), hilFixed: E_RAD, hilScene: +r.eHil.toPrecision(3) })),
    hillaire: { lutMs: Math.round(hil.lutMs), panoMs: results.map((r) => +r.hilMs.toFixed(1)), steps: hil.steps, msSize: hil.msSize, spectralLutMs: Math.round(specLutMs), sunScale, spectralPanoMs: results.map((r) => +r.specMs.toFixed(1)) },
    userAgent: navigator.userAgent,
  };
  (window as unknown as { __b2: unknown }).__b2 = {
    info,
    results: results.map((r) => {
      // 太陽の反対の方位の縦の列（高さ −2〜60°）：Bruneton と Hillaire の G
      const col = Math.round((((r.c.sunAz + 180) % 360) - az0) / azStep) % w;
      const prof = (pano: Float32Array) => Array.from({ length: h }, (_, j) => pano[(j * w + col) * 3 + 1]);
      return { id: r.c.id, views: Array.from(r.webViews), eScene: r.eScene, hillaire: Array.from(r.hilViews), hillaireTrans: Array.from(r.hilTrans), antiBruneton: prof(r.webPano), antiHillaire: prof(r.hilPano), hillaireSpectral: Array.from(r.specViews), ...(new URLSearchParams(location.search).has("dump") ? { hillaireSpectralPano: Array.from(r.specPano, (x) => +x.toPrecision(5)), panoSize: [w, h] } : {}) };
    }),
  };
  $("#info").textContent =
    `描画：${info.renderer}（描き先 ${info.floatTarget ? "32bit" : "16bit"}）・表の読み込み ${info.loadMs} ms・準備 ${info.initMs} ms・` +
    `視線 ${info.viewsMs.join("/")} ms・帯（${w}×${h}）${info.panoMs.join("/")} ms・OpenGL との最大の差 ${info.worstRelDiff < 1e-4 ? "0.01% 未満" : (info.worstRelDiff * 100).toFixed(2) + "%"}（輝度 1 cd/m² 超の視線）。Hillaire：表を作る ${info.hillaire.lutMs} ms・帯 ${info.hillaire.panoMs.join("/")} ms（視線あたり ${info.hillaire.steps} 段・多重散乱の表 ${info.hillaire.msSize}×${info.hillaire.msSize}）。Hillaire 15 波長：表を作る ${info.hillaire.spectralLutMs} ms（5 組）・帯 ${info.hillaire.spectralPanoMs.join("/")} ms`;
  lastResults = results;
  lastCases = cases;
  {
    const toLumOne = toLum;
    const hM = cases.observerHeightM;
    perspEval = {
      spec: (d, w, h, sun) => toLumOne(spec.map((x) => x.evaluate(d, w, h, hM, sun).rad), w * h),
      hil: (d, w, h, sun) => hil.evaluate(d, w, h, hM, sun).rad,
      f0: HILLAIRE_PARAMS.solarIrradiance[1] * sunScale,
    };
    const box = document.querySelector("#persp") as HTMLElement | null;
    const sel = document.querySelector("#perspcase") as HTMLSelectElement | null;
    if (box && sel) {
      box.hidden = false;
      sel.innerHTML = results.map((r, k) => `<option value="${k}">${r.c.id}（太陽 ${r.c.sunAlt.toFixed(1)}°）</option>`).join("");
      const reset = () => {
        const r = results[perspState.k];
        perspState = { ...perspState, az: (r.c.sunAz + 180) % 360, alt: 10 };
      };
      sel.onchange = () => {
        perspState.k = Number(sel.value);
        reset();
        drawPersp();
      };
      perspState.k = results.length - 1;
      sel.value = String(perspState.k);
      reset();
      drawPersp();
    }
  }
  const wxBox = document.querySelector("#wx") as HTMLElement | null;
  if (wxBox) {
    wxBox.hidden = false;
    ($("#wxsel") as HTMLSelectElement).onchange = drawWeather;
    ($("#wxh") as HTMLSelectElement).onchange = drawWeather;
    const wp = document.querySelector("#wxpath") as HTMLSelectElement | null;
    if (wp) wp.onchange = drawWeather;
    drawWeather();
  }
  drawPanoramas(results, cases);
  drawTable(results, ref);
  const btn = document.querySelector("#aer") as HTMLButtonElement | null;
  if (btn) {
    btn.hidden = false;
    btn.onclick = async () => {
      btn.disabled = true;
      btn.textContent = "作っています…（数十秒）";
      try {
        await buildAer();
        btn.textContent = "作りました（各事例の WebGL 2 の帯の下）";
      } catch (e) {
        btn.textContent = `作れませんでした：${e instanceof Error ? e.message : String(e)}`;
      }
    };
  }
  log("");
}

main().catch((e) => log(`止まりました：${e instanceof Error ? e.message : e}`));
