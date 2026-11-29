// 比較ページの「AOD 0.17・補正なし／あり」の帯を、軽い解像度（方位・高さ 1° 刻み）で作る（11/29、#537。画面なしの確かめ用）。結果は window.__aer。
import { HillaireSky } from "./hillaire";
import { SPECTRAL_CMF, SPECTRAL_GROUPS, SPECTRAL_STEP_NM } from "./hillaire_spectral";

const R = Math.PI / 180;
const CASES = [["sun+5", 5.0085, 244.5211], ["sunset-1.9", -1.8999, 249.5775], ["dusk-6.8", -6.8329, 252.9031]] as const;
const W = 360, H = 63; // 方位 0〜359°、高さ −2〜60°
const XYZ_TO_SRGB = [[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.204, 1.057]];
const gl = document.createElement("canvas").getContext("webgl2")!;
const dirs = new Float32Array(W * H * 3);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const az = i * R, al = (j - 2) * R;
  dirs.set([Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al)], (j * W + i) * 3);
}
const out: Record<string, number[]> = {};
for (const fit of [0, 1]) {
  const groups = SPECTRAL_GROUPS.map((g) => {
    const e = g.lambdas.map((l) => (0.17 / 1.2) * Math.pow(l / 550, -1.3));
    return new HillaireSky(gl, 96, 128, { ...g, mieExtinction: e, mieScattering: e.map((x) => 0.9 * x), mieScaleHeight: 1.2, msLambdas: g.lambdas, msFit: fit });
  });
  for (const [id, sAlt, sAz] of CASES) {
    const sun: [number, number, number] = [Math.sin(sAz * R) * Math.cos(sAlt * R), Math.cos(sAz * R) * Math.cos(sAlt * R), Math.sin(sAlt * R)];
    const rads = groups.map((s) => s.evaluate(dirs, W, H, 10, sun).rad);
    const lum: number[] = new Array(W * H * 3).fill(0);
    for (let k = 0; k < W * H; k++) {
      const xyz = [0, 0, 0];
      rads.forEach((rad, g) => {
        for (let ch = 0; ch < 3; ch++) for (let q = 0; q < 3; q++) xyz[q] += 683 * SPECTRAL_STEP_NM * rad[k * 3 + ch] * SPECTRAL_CMF[3 * g + (2 - ch)][q];
      });
      for (let q = 0; q < 3; q++) lum[k * 3 + q] = XYZ_TO_SRGB[q][0] * xyz[0] + XYZ_TO_SRGB[q][1] * xyz[1] + XYZ_TO_SRGB[q][2] * xyz[2];
    }
    out[`${id}|${fit}`] = lum.map((x) => +x.toPrecision(5));
  }
}
(window as unknown as { __aer: unknown }).__aer = out;
