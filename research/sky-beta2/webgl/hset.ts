// MC の表（tools/mc_dataset.py）と同じ条件・同じ視線で、Hillaire（3 波長、一回散乱と多重散乱を分けて）を出す（11/29、#537）。結果は window.__hset。
import { HillaireSky } from "./hillaire";

const R = Math.PI / 180;
const dir = (az: number, alt: number): [number, number, number] => [Math.sin(az * R) * Math.cos(alt * R), Math.cos(az * R) * Math.cos(alt * R), Math.sin(alt * R)];
// ?suns=-4,-6.8&conds=0.05:0.8,…&views=d0a3:0:3;… で MC の表（mc_dataset.py の SUNS・CONDS・VIEWS）に合わせる
const Q = new URLSearchParams(location.search);
const SUNS = (Q.get("suns") ?? "30,15,5,-1.9").split(",").map(Number);
const CONDS = (Q.get("conds") ?? "0.05:0.8,0.05:2,0.17:0.8,0.17:2,0.3:0.8,0.3:2").split(",").map((x) => x.split(":").map(Number));
const VIEWS: [string, number, number][] = Q.get("views")
  ? Q.get("views")!.split(";").map((v) => { const [n, a, b] = v.split(":"); return [n, Number(a), Number(b)] as [string, number, number]; })
  : [];
if (!VIEWS.length) {
  for (const dz of [0, 45, 90, 180]) for (const al of [3, 10, 30]) VIEWS.push([`d${dz}a${al}`, dz, al]);
  VIEWS.push(["zen", 0, 90]);
}

const gl = document.createElement("canvas").getContext("webgl2")!;
const out: Record<string, Record<string, { tot: number[]; ss: number[]; fit: number[] }>> = {};
for (const [aod, h] of CONDS) {
  const e3 = [680, 550, 440].map((l) => (aod / h) * Math.pow(l / 550, -1.3));
  const p = { mieExtinction: e3, mieScattering: e3.map((x) => 0.9 * x), mieScaleHeight: h };
  const full = new HillaireSky(gl, 96, 128, p);
  const ss = new HillaireSky(gl, 96, 128, { ...p, msScale: 0 });
  const fit = new HillaireSky(gl, 96, 128, { ...p, msFit: 1 });
  for (const sun of SUNS) {
    const d = new Float32Array(VIEWS.length * 3);
    VIEWS.forEach((v, k) => d.set(dir(180 + v[1], v[2]), k * 3));
    const s = dir(180, sun);
    const a = full.evaluate(d, VIEWS.length, 1, 10, s).rad;
    const b = ss.evaluate(d, VIEWS.length, 1, 10, s).rad;
    const f = fit.evaluate(d, VIEWS.length, 1, 10, s).rad;
    const row: Record<string, { tot: number[]; ss: number[]; fit: number[] }> = {};
    VIEWS.forEach((v, k) => (row[v[0]] = { tot: [0, 1, 2].map((q) => a[k * 3 + q] * 1000), ss: [0, 1, 2].map((q) => b[k * 3 + q] * 1000), fit: [0, 1, 2].map((q) => f[k * 3 + q] * 1000) }));
    out[`${sun}|${aod}|${h}`] = row;
  }
}
(window as unknown as { __aer: unknown }).__aer = out;
