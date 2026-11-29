// β3 案 C の晴天空の表を読む・補間する（#565。端末の側の実装。Linux 側の同じ手順は tools/report_c.py の interp）。
// 手順（順序を固定）：
//   1. 太陽との方位の差を 0〜180° に折り返す（雲を重ねる側には元の方位を渡すこと）
//   2. 太陽の高さで挟む 2 つの層それぞれで、(高さ, 方位の差) を双線形に補間し、その層の倍率を掛けて物理量に戻す
//   3. 2 つの層の物理量を、太陽の高さの方向に線形に補間する（正規化した値のまま層をまたいで混ぜない）。
//      11/29 の 11/13 の試験で、対数の補間は格子の中間で 0.4〜2.6% 低く出た（線形は 0.85% 以内）ので、既定は線形
export type TableC = {
  version: string;
  axes: { sunAlt: number[]; alt: number[]; dphi: number[] };
  scaleLum: number[];
  scaleRad550: number[];
  lum: string;
  rad550: string;
};
export type Decoded = { t: TableC; lum: Float32Array; rad: Float32Array };

export function halfToFloat(h: number): number {
  const s = h & 0x8000 ? -1 : 1;
  const e = (h >> 10) & 0x1f;
  const f = h & 0x3ff;
  if (e === 0) return s * f * 2 ** -24;
  if (e === 31) return f ? NaN : s * Infinity;
  return s * (1 + f / 1024) * 2 ** (e - 15);
}
function b64ToHalf(b64: string): Float32Array {
  const bin = typeof atob === "function" ? atob(b64) : Buffer.from(b64, "base64").toString("binary");
  const out = new Float32Array(bin.length / 2);
  for (let k = 0; k < out.length; k++) out[k] = halfToFloat(bin.charCodeAt(2 * k) | (bin.charCodeAt(2 * k + 1) << 8));
  return out;
}
export const decode = (t: TableC): Decoded => ({ t, lum: b64ToHalf(t.lum), rad: b64ToHalf(t.rad550) });

/** 太陽との方位の差（0〜180°、0 が太陽側） */
export const foldDphi = (az: number, sunAz: number) => Math.abs((((az - sunAz + 180) % 360) + 360) % 360 - 180);

function bracket(grid: number[], x: number): [number, number] {
  const v = Math.min(Math.max(x, grid[0]), grid[grid.length - 1]);
  let i = 0;
  while (i < grid.length - 2 && grid[i + 1] <= v) i++;
  return [i, (v - grid[i]) / (grid[i + 1] - grid[i])];
}

/** 1 つの層の中で (高さ, 方位の差) を双線形に。ch は lum の成分（0〜2）か、-1 で rad550。物理量で返す。 */
function inLayer(d: Decoded, k: number, alt: number, dphi: number, ch: number): number {
  const { alt: A, dphi: D } = d.t.axes;
  const [ai, ab] = bracket(A, alt);
  const [di, db] = bracket(D, dphi);
  const nA = A.length;
  const nD = D.length;
  const at = (a: number, f: number) => (ch < 0 ? d.rad[(k * nA + a) * nD + f] : d.lum[((k * nA + a) * nD + f) * 3 + ch]);
  const v = at(ai, di) * (1 - ab) * (1 - db) + at(ai + 1, di) * ab * (1 - db) + at(ai, di + 1) * (1 - ab) * db + at(ai + 1, di + 1) * ab * db;
  return v * (ch < 0 ? d.t.scaleRad550[k] : d.t.scaleLum[k]);
}

/** 視線（方位・高さ）と太陽（高さ・方位）での値。mode：太陽の高さの方向の補間（"linear" 既定・"log" は比べる用）。 */
export function sample(d: Decoded, sunAlt: number, sunAz: number, az: number, alt: number, mode: "log" | "linear" = "linear"): { lum: number[]; rad550: number; dphi: number } {
  const dphi = foldDphi(az, sunAz);
  const [k, w] = bracket(d.t.axes.sunAlt, sunAlt);
  const mix = (a: number, b: number) => (mode === "log" && a > 0 && b > 0 ? Math.exp(Math.log(a) * (1 - w) + Math.log(b) * w) : a * (1 - w) + b * w);
  const lum = [0, 1, 2].map((c) => mix(inLayer(d, k, alt, dphi, c), inLayer(d, k + 1, alt, dphi, c)));
  return { lum, rad550: mix(inLayer(d, k, alt, dphi, -1), inLayer(d, k + 1, alt, dphi, -1)), dphi };
}

/** 画面：固定の露出 E で 1 − exp(−E·L) と sRGB の符号化（比較ページと同じ）。白飛び（255）・黒つぶれ（0）も返す。 */
export function toScreen(lum: number[], e: number): { rgb: number[]; clipped: boolean; crushed: boolean } {
  const srgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  const rgb = lum.map((x) => Math.round(255 * Math.min(1, Math.max(0, srgb(1 - Math.exp(-Math.max(0, x) * e))))));
  return { rgb, clipped: rgb.some((v) => v >= 255), crushed: rgb.every((v) => v <= 0) };
}
