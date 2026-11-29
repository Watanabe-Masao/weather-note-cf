// 角度の確かめ（11/29 渡辺さん「平面として画像描画を行っていないか」）：
// 1) β1 の angleBetween（球面の余弦定理）が、3D の単位ベクトルの内積の角と同じか（ランダムな 10 万組）
// 2) 固定事例の視線ごとに、平面で測った差 √(Δ方位² + Δ高度²) と 3D の角の違い
// 3) β1 の horizonBase（地平の暖色を方位の差だけで薄める）を、3D の角で薄めたときとの色の差（帯 0.5° 刻み、0〜60°）
// npx tsx research/sky-beta2/check/angles.ts <cases.json> > out.json
import { readFileSync } from "node:fs";
import { skyAt } from "../../../shared/sky";
import { angleBetween, azimuthDiff, type SceneInput, skyRgb, skyWeatherFrom } from "../../../shared/skyScene";

const RAD = Math.PI / 180;
const vec = (az: number, alt: number) => [Math.sin(az * RAD) * Math.cos(alt * RAD), Math.cos(az * RAD) * Math.cos(alt * RAD), Math.sin(alt * RAD)];
const dotAngle = (a: number[], b: number[]) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / RAD;

// 1)
let maxErr = 0;
let s = 12345;
const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
for (let k = 0; k < 100000; k++) {
  const a1 = rnd() * 360, h1 = rnd() * 180 - 90, a2 = rnd() * 360, h2 = rnd() * 180 - 90;
  maxErr = Math.max(maxErr, Math.abs(angleBetween(a1, h1, a2, h2) - dotAngle(vec(a1, h1), vec(a2, h2))));
}

const cases = JSON.parse(readFileSync(process.argv[2], "utf8"));
// 2)
const views = cases.cases.map((c: { id: string; sunAz: number; sunAlt: number; views: { id: string; az: number; alt: number }[] }) => ({
  id: c.id,
  rows: c.views.map((v) => {
    const d3 = angleBetween(v.az, v.alt, c.sunAz, c.sunAlt);
    const flat = Math.hypot(azimuthDiff(v.az, c.sunAz), v.alt - c.sunAlt);
    return { id: v.id, az: +v.az.toFixed(1), alt: v.alt, dAz: +azimuthDiff(v.az, c.sunAz).toFixed(1), angle3d: +d3.toFixed(1), flat: +flat.toFixed(1), flatMinus3d: +(flat - d3).toFixed(1) };
  }),
}));

// 3) horizonBase（地平の下地の暖色を、方位の差 35〜120° で中立色へ寄せる）を、方位の差の代わりに 3D の角で寄せたときとの差。
//    clearLin は c = mix(horizonBase, 天頂, smooth(0,55,高度)) のあと太陽・月のまわりを mix/add するだけなので、
//    下地の差は (1 − smooth(0,55,高度)) を掛けた分より大きくならない（あとの mix は差を縮めるだけ）。その上限を、表示の色（0〜255）で測る。
import { horizonBase } from "../../../shared/skyScene";
const smooth = (e0: number, e1: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const toSrgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);
const toLin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const band = cases.cases.map((c: { id: string; sunAz: number; sunAlt: number }) => {
  const scene: SceneInput = { clear: skyAt(c.sunAlt, 1, 0, true), sunAlt: c.sunAlt, sunAz: c.sunAz, moonAlt: -30, moonAz: 0, moonLit: 0, wx: skyWeatherFrom([], 1, "47893"), seed: 1 };
  let worst = { d: 0, az: 0, alt: 0, dAz: 0, angle3d: 0 };
  let n = 0, over1 = 0, over3 = 0;
  for (let alt = 0; alt <= 60; alt += 0.5)
    for (let az = 0; az < 360; az += 0.5) {
      const ang = angleBetween(az, alt, c.sunAz, c.sunAlt);
      const now = horizonBase(scene, az);
      // 3D 版：方位の差が 3D の角と同じになる太陽の方位（高さは同じ）で下地を出す
      const h3 = horizonBase({ ...scene, sunAz: (az + Math.min(180, ang)) % 360 }, az);
      const wgt = 1 - smooth(0, 55, alt);
      const out = skyRgb(scene, az, alt).map((x) => toLin(x));
      // 表示の色での差（今の色に、下地の差 × 重みを足した色と比べる）
      const d = Math.max(...out.map((x, i) => Math.abs(toSrgb(Math.max(0, x + wgt * (h3[i] - now[i]))) - toSrgb(x)) * 255));
      n++;
      if (d > 1) over1++;
      if (d > 3) over3++;
      if (d > worst.d) worst = { d: +d.toFixed(1), az, alt, dAz: +azimuthDiff(az, c.sunAz).toFixed(1), angle3d: +ang.toFixed(1) };
    }
  return { id: c.id, sunAlt: +c.sunAlt.toFixed(2), points: n, over1, over3, worst };
});

console.log(JSON.stringify({ angleBetweenVsVectorMaxErrDeg: maxErr, views, band }, null, 1));
