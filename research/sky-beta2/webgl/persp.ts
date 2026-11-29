// 360° の帯と、スマホのカメラと同じ画角の透視図を、同じ計算で並べる（11/29、外部レビュー、#537）。
// 帯は方位 × 高さを平面に並べたもので、高い所ほど方位の差が実際の角より広く見える（高さ 60° で方位差 90° は角 41.4°）。
// 透視図は、画素ごとの 3D の視線で Hillaire（15 波長）をもう一度計算する（帯から引き伸ばさない）。
// 帯をタップすると透視図がその方向を向き、両方の数値（方位・高さ・太陽からの角・輝度 Y・550 nm の放射輝度）を出す。
// 帯の画素の値と、同じ方向を透視図で計算し直した値が一致すれば、「同じ視線から同じ光が届く」ことの確かめになる。

const R = Math.PI / 180;
export const dirOf = (az: number, alt: number): [number, number, number] => [Math.sin(az * R) * Math.cos(alt * R), Math.cos(az * R) * Math.cos(alt * R), Math.sin(alt * R)];
export const angleDeg = (a: number[], b: number[]) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / R;
export const azAltOf = (d: number[]): [number, number] => [((Math.atan2(d[0], d[1]) / R) % 360 + 360) % 360, Math.asin(Math.max(-1, Math.min(1, d[2]))) / R];

/** iPhone の広角（1×、26 mm 相当、4:3）を縦に持ったときの画角（横 54.4°・縦 69.4°。メーカーの公表値でなく 26 mm・4:3 からの計算） */
export const CAMERA = { hfov: 54.4, vfov: 69.4 };

/** 透視図の画素ごとの視線（中心が az・alt、横 w・縦 h、回転なし。上の行から順） */
export function perspectiveDirs(az: number, alt: number, w: number, h: number, hfov = CAMERA.hfov, vfov = CAMERA.vfov): Float32Array {
  const f = dirOf(az, alt);
  // 右：水平で f に直交（真上・真下を向いたときは東を右に）
  const rt = [Math.cos(az * R), -Math.sin(az * R), 0];
  const up = [rt[1] * f[2] - rt[2] * f[1], rt[2] * f[0] - rt[0] * f[2], rt[0] * f[1] - rt[1] * f[0]];
  const tx = Math.tan((hfov / 2) * R);
  const ty = Math.tan((vfov / 2) * R);
  const out = new Float32Array(w * h * 3);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = ((i + 0.5) / w) * 2 - 1;
      const y = 1 - ((j + 0.5) / h) * 2;
      const v = [f[0] + x * tx * rt[0] + y * ty * up[0], f[1] + x * tx * rt[1] + y * ty * up[1], f[2] + x * tx * rt[2] + y * ty * up[2]];
      const n = Math.hypot(v[0], v[1], v[2]);
      out.set([v[0] / n, v[1] / n, v[2] / n], (j * w + i) * 3);
    }
  return out;
}
