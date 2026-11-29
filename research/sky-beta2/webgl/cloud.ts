// 雲の光の収支（tools/cloud_model.py と同じ式の TypeScript 版。11/29、#537）。比較ページで、晴天の帯（Hillaire 15 波長、線形 sRGB の cd/m²）に
// 一様な 1 枚の雲（光学的厚さ τ、高さ hc km）を重ねる。説明と確かめは cloud_model.py（`python3 -I research/sky-beta2/tools/cloud_model.py`）。
// - 雲を通り抜けた晴天の光：e^(−τ / sin 高さ) × 晴天
// - 全透過率：DISORT の表（cloud_table.ts、11/29。直射は太陽の高さで引き、空の光は表を角度で積分した拡散入射の値）。g が 0.85 以外は δ-Eddington
// - 雲が散らした光：直射（雲の高さから太陽へ大気を積分した透過。太陽が地平線の下でも雲の高さから見えれば雲の底を下から照らす）と、
//   空の光（地表の天空照度で代用）を、届いた光ごとに「散乱で抜けた分」だけ数える。τ → 0 で晴天に戻る。分布は CIE 標準曇天空。
import { DIR_DPHI, DIR_EL, DIR_L, DIR_TAU, DIR_VZ } from "./cloud_dir_table";
import { CLOUD_EL, CLOUD_T, CLOUD_TAU } from "./cloud_table";
import { SPECTRAL_CMF, SPECTRAL_GROUPS, SPECTRAL_STEP_NM } from "./hillaire_spectral";

const R0 = 6360;
const RT = 6420;
const MIE_H = 1.2;
const M = [
  [3.2406, -1.5372, -0.4986],
  [-0.9689, 1.8758, 0.0415],
  [0.0557, -0.204, 1.057],
];
export const YW = [0.2126, 0.7152, 0.0722];
export const lumY = (c: ArrayLike<number>) => YW[0] * c[0] + YW[1] * c[1] + YW[2] * c[2];

// 15 波長の定数（SPECTRAL_CMF と同じ並び：組ごとに lambdas[2], [1], [0]）
const BANDS = SPECTRAL_GROUPS.flatMap((g) => [2, 1, 0].map((k) => ({ ray: g.rayleighScattering[k], mie: g.mieExtinction[k], oz: g.ozoneAbsorption[k], sol: g.solarIrradiance[k] })));

/** 高さ h から見た、見かけの地平線の伏角（°）。屈折は入れない。 */
export const dipDeg = (h: number) => (Math.acos(R0 / (R0 + h)) * 180) / Math.PI;

/** 高さ h の点から、高さ alt の方向（太陽）へ大気の上端までの透過率（15 波長）。途中で地球に当たれば 0。 */
export function pathTransmittance(h: number, altDeg: number, n = 600): number[] {
  const a = (altDeg * Math.PI) / 180;
  const o = [0, 0, R0 + h];
  const d = [Math.cos(a), 0, Math.sin(a)];
  const b = o[2] * d[2];
  const oo = o[2] * o[2];
  const disc = b * b - (oo - R0 * R0);
  if (disc > 0 && -b - Math.sqrt(disc) > 0) return BANDS.map(() => 0);
  const tmax = -b + Math.sqrt(b * b - (oo - RT * RT));
  let r = 0;
  let m = 0;
  let z = 0;
  for (let k = 0; k < n; k++) {
    const e0 = tmax * (k / n) ** 2;
    const e1 = tmax * ((k + 1) / n) ** 2;
    const t = (e0 + e1) / 2;
    const dt = e1 - e0;
    const hh = Math.hypot(t * d[0], o[2] + t * d[2]) - R0;
    r += Math.exp(-hh / 8) * dt;
    m += Math.exp(-hh / MIE_H) * dt;
    z += Math.max(0, Math.min(1, hh < 25 ? hh / 15 - 2 / 3 : -hh / 15 + 8 / 3)) * dt;
  }
  return BANDS.map((x) => Math.exp(-(x.ray * r + x.mie * m + x.oz * z)));
}

/** 分光の放射照度（15 波長、W/m²/nm）→ 線形 sRGB（lx 相当） */
function specToRgb(e: number[]): number[] {
  const xyz = [0, 0, 0];
  e.forEach((v, k) => {
    for (let q = 0; q < 3; q++) xyz[q] += 683 * SPECTRAL_STEP_NM * v * SPECTRAL_CMF[k][q];
  });
  return M.map((row) => row[0] * xyz[0] + row[1] * xyz[1] + row[2] * xyz[2]);
}

/** 雲の高さでの直射（線形 sRGB、水平面に投影）と、雲の高さから太陽が見えるか。sunScale は地球と太陽の距離の倍率。 */
export function directAtCloud(sunAlt: number, hc: number, sunScale = 1): { rgb: number[]; visible: boolean } {
  const T = pathTransmittance(hc, sunAlt);
  const s = Math.abs(Math.sin((sunAlt * Math.PI) / 180));
  return { rgb: specToRgb(BANDS.map((x, k) => x.sol * sunScale * T[k] * s)), visible: Math.max(...T) > 0 };
}

/** 拡散光が入るときの全透過率（2 流近似、保存散乱）。空の光に使う。 */
export const tTotal = (tau: number, g = 0.85) => 1 / (1 + 0.75 * (1 - g) * tau);

/** 直射が角 μ0 で入るときの全透過率（δ-Eddington、保存散乱、地面は黒）。cloud_model.py の t_total_dir と同じ。 */
export function tTotalDir(tau: number, mu0: number, g = 0.85): number {
  const mu = Math.max(mu0, 0.01);
  const ts = tau * (1 - g * g);
  const gs = g / (1 + g);
  const g1 = 0.75 * (1 - gs);
  const g3 = (2 - 3 * gs * mu) / 4;
  return 1 - (g1 * ts + (g3 - g1 * mu) * (1 - Math.exp(-ts / mu))) / (1 + g1 * ts);
}

// DISORT の全透過率表（11/29、cloud_model.py の t_dir_table・t_diff_table と同じ補間）
const LT = CLOUD_TAU.map(Math.log);
const K2 = 0.75 * (1 - 0.85);
function interpEl(row: number[], el: number): number {
  const e = Math.min(Math.max(el, CLOUD_EL[0]), CLOUD_EL[CLOUD_EL.length - 1]);
  let j = 0;
  while (j < CLOUD_EL.length - 2 && CLOUD_EL[j + 1] <= e) j++;
  const b = (e - CLOUD_EL[j]) / (CLOUD_EL[j + 1] - CLOUD_EL[j]);
  return row[j] * (1 - b) + row[j + 1] * b;
}
function interpTau(tau: number, at: (i: number) => number): number {
  if (tau <= 0) return 1;
  const x = Math.log(tau);
  const n = LT.length;
  if (x <= LT[0]) return 1 + (at(0) - 1) * (tau / CLOUD_TAU[0]);
  if (x >= LT[n - 1]) return (at(n - 1) * (1 + K2 * CLOUD_TAU[n - 1])) / (1 + K2 * tau);
  let i = 0;
  while (i < n - 2 && LT[i + 1] <= x) i++;
  const a = (x - LT[i]) / (LT[i + 1] - LT[i]);
  return at(i) * (1 - a) + at(i + 1) * a;
}
/** 直射を太陽の高さ el で入れたときの全透過率（DISORT の表。2° より下は 2° の値）。 */
export const tDirTable = (tau: number, el: number) => interpTau(tau, (i) => interpEl(CLOUD_T[i], el));
const DIFF_E: number[] = [];
const DIFF_W: number[] = [];
for (let e = 0.125; e < 90; e += 0.25) {
  DIFF_E.push(e);
  DIFF_W.push(Math.sin((e * Math.PI) / 180) * Math.cos((e * Math.PI) / 180) * ((0.25 * Math.PI) / 180) * 2);
}
const TDIF = CLOUD_T.map((row) => DIFF_E.reduce((s, e, k) => s + interpEl(row, e) * DIFF_W[k], 0));
/** 拡散入射（空の光）の全透過率と、そのうち散乱せずに抜ける分。 */
export function tDiffTable(tau: number): [number, number] {
  const direct = DIFF_E.reduce((s, e, k) => s + Math.exp(-tau / Math.sin((e * Math.PI) / 180)) * DIFF_W[k], 0);
  return [interpTau(tau, (i) => TDIF[i]), tau <= 0 ? 1 : direct];
}

/** 届いた光ごとの、雲が散らして下へ送る割合：直射・上から、直射・底を下から、空の光。 */
export function scatteredParts(tau: number, sunAlt: number, visible: boolean, g = 0.85): [number, number, number] {
  const mu0 = Math.sin((sunAlt * Math.PI) / 180);
  if (Math.abs(g - 0.85) < 1e-9) {
    const top = mu0 > 0 ? Math.max(tDirTable(tau, sunAlt) - Math.exp(-tau / mu0), 0) : 0;
    const base = mu0 <= 0 && visible ? 1 - tDirTable(tau, -sunAlt) : 0;
    const [tot, direct] = tDiffTable(tau);
    return [top, base, Math.max(tot - direct, 0)];
  }
  const top = mu0 > 0 ? Math.max(tTotalDir(tau, mu0, g) - Math.exp(-tau / mu0), 0) : 0;
  const base = mu0 <= 0 && visible ? 1 - tTotalDir(tau, -mu0, g) : 0;
  const sky = Math.max(tTotal(tau, g) - Math.exp(-1.66 * tau), 0);
  return [top, base, sky];
}

/** 天空の水平面照度（線形 sRGB）：帯の 0〜60° は帯から、60〜90° は 60° の行の平均と天頂の間を線形に（weather_sim.py と同じ）。 */
export function skyIrradiance(pano: Float32Array, w: number, h: number, alt0: number, altStep: number, azStep: number, zenith: ArrayLike<number>): number[] {
  const R = Math.PI / 180;
  const E = [0, 0, 0];
  const dA = altStep * R;
  const dZ = azStep * R;
  for (let j = 0; j < h; j++) {
    const alt = alt0 + j * altStep;
    if (alt < 0) continue;
    const wgt = Math.sin(alt * R) * Math.cos(alt * R) * dA * dZ;
    for (let i = 0; i < w; i++) for (let c = 0; c < 3; c++) E[c] += pano[(j * w + i) * 3 + c] * wgt;
  }
  const row60 = [0, 0, 0];
  for (let i = 0; i < w; i++) for (let c = 0; c < 3; c++) row60[c] += pano[((h - 1) * w + i) * 3 + c] / w;
  for (let a = 60.25; a < 90; a += 0.5) {
    const t = (a - 60) / 30;
    const wgt = Math.sin(a * R) * Math.cos(a * R) * 0.5 * R * 2 * Math.PI;
    for (let c = 0; c < 3; c++) E[c] += ((1 - t) * row60[c] + t * zenith[c]) * wgt;
  }
  return E;
}

/** 雲の下の空の帯（clear と同じ形）。 */
// 方向別の放射輝度（実験 (a)、cloud_model.py の dir_shape と同じ）：表の値を格子の上で半球に積分した散乱フラックスで割った形 S
const NT = DIR_TAU.length, NE = DIR_EL.length, NZ = DIR_VZ.length, NF = DIR_DPHI.length;
const DIR_S = (() => {
  const S = new Float64Array(DIR_L.length);
  const th = DIR_VZ.map((z) => (z * Math.PI) / 180);
  const ph = DIR_DPHI.map((f) => (f * Math.PI) / 180);
  const trap = (y: number[], x: number[]) => y.slice(1).reduce((s, v, k) => s + ((v + y[k]) / 2) * (x[k + 1] - x[k]), 0);
  for (let a = 0; a < NT; a++)
    for (let b = 0; b < NE; b++) {
      const base = (a * NE + b) * NZ * NF;
      const az = DIR_VZ.map((_, z) => trap(DIR_DPHI.map((_, f) => DIR_L[base + z * NF + f]), ph) * 2);
      const F = trap(az.map((v, z) => Math.cos(th[z]) * Math.sin(th[z]) * v), th) + (az[NZ - 1] * Math.cos(th[NZ - 1]) * Math.sin(th[NZ - 1]) * ((3 * Math.PI) / 180)) / 2;
      for (let k = 0; k < NZ * NF; k++) S[base + k] = DIR_L[base + k] / F;
    }
  return S;
})();
const LDT = DIR_TAU.map(Math.log);
function idx(grid: number[], x: number): [number, number] {
  const v = Math.min(Math.max(x, grid[0]), grid[grid.length - 1]);
  let i = 0;
  while (i < grid.length - 2 && grid[i + 1] <= v) i++;
  return [i, (v - grid[i]) / (grid[i + 1] - grid[i])];
}
/** 雲の底の散乱光の向きの形 S（sr⁻¹、∫S cosθ dΩ = 1）。方位の差 0 が太陽側。表の外は端の値。 */
export function dirShape(tau: number, sunEl: number, viewAlt: number, dphi: number): number {
  const [ti, ta] = idx(LDT, Math.log(Math.max(tau, 1e-9)));
  const [ei, eb] = idx(DIR_EL, sunEl);
  const [zi, zb] = idx(DIR_VZ, 90 - viewAlt);
  const [fi, fb] = idx(DIR_DPHI, Math.abs(((((dphi + 180) % 360) + 360) % 360) - 180));
  let out = 0;
  for (const [a, wa] of [[ti, 1 - ta], [ti + 1, ta]])
    for (const [b, wb] of [[ei, 1 - eb], [ei + 1, eb]]) {
      const base = (a * NE + b) * NZ * NF;
      const at = (z: number, f: number) => DIR_S[base + z * NF + f];
      out += wa * wb * (at(zi, fi) * (1 - zb) * (1 - fb) + at(zi + 1, fi) * zb * (1 - fb) + at(zi, fi + 1) * (1 - zb) * fb + at(zi + 1, fi + 1) * zb * fb);
    }
  return out;
}

/** 雲の下の空の帯（clear と同じ形）。opt に方位（az0・azStep・sunAz）を渡すと、上から入った直射が散った光を方向別の表で割り振る（太陽側が明るい）。
 * tauSunPath：太陽からこの雲までの経路にある、ほかの雲の光学的厚さ（実験 (b) の西の切れ間。0 で切れ間あり。その雲が前へ散らす光は入れない）。 */
export function underCloud(clear: Float32Array, w: number, h: number, alt0: number, altStep: number, tau: number, sunAlt: number, hc: number, eSky: number[], sunScale = 1, g = 0.85, opt: { az0?: number; azStep?: number; sunAz?: number; tauSunPath?: number } = {}): Float32Array {
  const dc = directAtCloud(sunAlt, hc, sunScale);
  const [top, base, sky] = scatteredParts(tau, sunAlt, dc.visible, g);
  const fromTop = sunAlt > 0;
  const cut = Math.exp(-(opt.tauSunPath ?? 0));
  const directional = opt.az0 != null && opt.azStep != null && opt.sunAz != null && Math.abs(g - 0.85) < 1e-9;
  const eTop = [0, 1, 2].map((c) => (fromTop ? top * dc.rgb[c] * cut : 0));
  const eRest = [0, 1, 2].map((c) => (fromTop ? 0 : base * dc.rgb[c] * cut) + sky * eSky[c]);
  const LzAll = [0, 1, 2].map((c) => (9 * (eRest[c] + (directional ? 0 : eTop[c]))) / (7 * Math.PI));
  const out = new Float32Array(clear.length);
  const shapeRow = new Float64Array(w);
  for (let j = 0; j < h; j++) {
    const alt = alt0 + j * altStep;
    const sa = Math.sin((alt * Math.PI) / 180);
    const thr = Math.exp(-tau / Math.max(sa, 0.05));
    const dome = alt >= 0 ? (1 + 2 * Math.max(sa, 0)) / 3 : 0;
    if (directional && alt >= 0) for (let i = 0; i < w; i++) shapeRow[i] = dirShape(tau, Math.max(sunAlt, 0), alt, opt.az0! + i * opt.azStep! - opt.sunAz!);
    for (let i = 0; i < w; i++)
      for (let c = 0; c < 3; c++) {
        const k = (j * w + i) * 3 + c;
        out[k] = thr * clear[k] + dome * LzAll[c] + (directional && alt >= 0 ? shapeRow[i] * eTop[c] : 0);
      }
  }
  return out;
}
