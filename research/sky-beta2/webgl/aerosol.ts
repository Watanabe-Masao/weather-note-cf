// Hillaire（15 波長）にエアロゾルの量・波長の弱まり方・高さを入れ、Bruneton の感度表（results.md 11/27 19:10・19:40）と同じ条件・同じ視線で比べる（#537、11/29）。
// エアロゾル：地表の消散係数 β0 = AOD550 / H（高さ方向 exp(−h/H) を積むと AOD550）、波長 λ では β0·(λ/550)^−α、散乱 = 0.9 × 消散（単散乱アルベド 0.9）、g 0.8。
// Bruneton の参照（opengl/kochi_ref の 5・6 番目の引数）と同じ作り方。結果は window.__aer に（tools/aerosol_web.py が読む）。
import { HILLAIRE_PARAMS, HillaireSky } from "./hillaire";
import { SPECTRAL_CMF, SPECTRAL_GROUPS, SPECTRAL_STEP_NM } from "./hillaire_spectral";

/** 視線あたりの段数（?steps=256 など。濃い粒子の層が薄いときに、段の粗さで値が動くかを見る） */
const STEPS = Number(new URLSearchParams(location.search).get("steps")) || 96;
/** 多重散乱の表の段数と刻み（?ms_steps=20&ms_quad=0 で 11/29 より前の作り方） */
const QS = new URLSearchParams(location.search);
const MS = { msSteps: Number(QS.get("ms_steps")) || 40, msQuad: QS.get("ms_quad") !== "0", aureole: Number(QS.get("aureole")) || 0, msFit: Number(QS.get("fit")) || 0 };
type Case = { id: string; sunAlt: number; sunAz: number };
const R = Math.PI / 180;
const dir = (az: number, alt: number): [number, number, number] => [Math.sin(az * R) * Math.cos(alt * R), Math.cos(az * R) * Math.cos(alt * R), Math.sin(alt * R)];
const XYZ_TO_SRGB = [
  [3.2406, -1.5372, -0.4986],
  [-0.9689, 1.8758, 0.0415],
  [0.0557, -0.204, 1.057],
];
/** 条件：null は Hillaire の既定（Bruneton の既定と同じ、AOD≈0.005・α 0・H 1.2 km） */
const CONDS: { id: string; aod: number; alpha: number; h: number }[] = [
  { id: "標準", aod: 0.005328 * 1.2, alpha: 0, h: 1.2 },
  { id: "AOD 0.3・α 1.3・H 0.5", aod: 0.3, alpha: 1.3, h: 0.5 },
  { id: "AOD 0.3・α 1.3・H 1.2", aod: 0.3, alpha: 1.3, h: 1.2 },
  { id: "AOD 0.3・α 1.3・H 3", aod: 0.3, alpha: 1.3, h: 3 },
  { id: "AOD 0.17・α 1.3・H 0.5", aod: 0.17, alpha: 1.3, h: 0.5 },
  { id: "AOD 0.17・α 1.3・H 1.2", aod: 0.17, alpha: 1.3, h: 1.2 },
  { id: "AOD 0.17・α 1.3・H 3", aod: 0.17, alpha: 1.3, h: 3 },
];

async function main() {
  const cases = ((await (await fetch("data/cases.json")).json()) as { cases: Case[] }).cases;
  const gl = document.createElement("canvas").getContext("webgl2")!;
  const out: Record<string, Record<string, Record<string, { G: number; warm: number; r550?: number; r680?: number; r440?: number; ss?: number[] }>>> = {};
  for (const cond of CONDS) {
    const groups = SPECTRAL_GROUPS.map((g) => {
      const b0 = cond.aod / cond.h; // /km
      const ext = g.lambdas.map((l) => b0 * Math.pow(l / 550, -cond.alpha));
      return new HillaireSky(gl, STEPS, 128, { ...g, mieExtinction: ext, mieScattering: ext.map((x) => 0.9 * x), mieScaleHeight: cond.h, miePhaseG: HILLAIRE_PARAMS.miePhaseG, msLambdas: g.lambdas, ...MS });
    });
    // 3 波長（680・550・440 nm）でも：550 nm の放射輝度を Bruneton の表（mW/m²/sr/nm）と直接比べる
    const b0 = cond.aod / cond.h;
    const e3 = [680, 550, 440].map((l) => b0 * Math.pow(l / 550, -cond.alpha));
    const tri = new HillaireSky(gl, STEPS, 128, { mieExtinction: e3, mieScattering: e3.map((x) => 0.9 * x), mieScaleHeight: cond.h, ...MS });
    const triSS = new HillaireSky(gl, STEPS, 128, { mieExtinction: e3, mieScattering: e3.map((x) => 0.9 * x), mieScaleHeight: cond.h, ...MS, msScale: 0 });
    for (const c of cases) {
      const vs: [string, number, number][] = [
        ["太陽側3", c.sunAz, 3],
        ["横3", c.sunAz + 90, 3],
        ["反対側3", c.sunAz + 180, 3],
        ["反対側20", c.sunAz + 180, 20],
        ["天頂", 0, 90],
      ];
      const d = new Float32Array(vs.length * 3);
      vs.forEach((v, k) => d.set(dir(v[1], v[2]), k * 3));
      const sun = dir(c.sunAz, c.sunAlt);
      const rads = groups.map((s) => s.evaluate(d, vs.length, 1, 10, sun).rad);
      const r3 = tri.evaluate(d, vs.length, 1, 10, sun).rad;
      const s3 = triSS.evaluate(d, vs.length, 1, 10, sun).rad;
      const row: Record<string, { G: number; warm: number; r550?: number; r680?: number; r440?: number; ss?: number[] }> = {};
      vs.forEach((v, k) => {
        const xyz = [0, 0, 0];
        rads.forEach((rad, g) => {
          for (let ch = 0; ch < 3; ch++) {
            const wgt = SPECTRAL_CMF[3 * g + (2 - ch)];
            for (let q = 0; q < 3; q++) xyz[q] += 683 * SPECTRAL_STEP_NM * rad[k * 3 + ch] * wgt[q];
          }
        });
        const rgb = XYZ_TO_SRGB.map((m) => m[0] * xyz[0] + m[1] * xyz[1] + m[2] * xyz[2]);
        row[v[0]] = { G: rgb[1], warm: (rgb[0] - rgb[2]) / (rgb[0] + rgb[1] + rgb[2]), r550: r3[k * 3 + 1] * 1000, r680: r3[k * 3] * 1000, r440: r3[k * 3 + 2] * 1000, ss: [0, 1, 2].map((q) => s3[k * 3 + q] * 1000) };
      });
      ((out[c.id] ??= {})[cond.id] = row);
    }
  }
  (window as unknown as { __aer: unknown }).__aer = out;
  document.body.textContent = "done";
}
main().catch((e) => ((window as unknown as { __aer: unknown }).__aer = { error: String(e) }));
