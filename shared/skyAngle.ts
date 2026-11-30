// 空の写真：カメラの向きと太陽の間の角度（2026-11-30 渡辺さん承認、#569 の決定）。
// 方位の差だけで比べると、真上を写しても方位が近ければ「太陽のほう」と出てしまう。
// 仰角があるときは、カメラの向き（方位・仰角）と太陽（方位・高さ）を球の上の 2 点とみて、その間の角度（大円距離）を出す。
// 仰角が無いとき（写真を選んだときなど）は、今までどおり方位の差だけで比べ、そう書き添える。

const RAD = Math.PI / 180;

/** 方位 az1・高さ alt1 の向きと、方位 az2・高さ alt2 の向きの間の角度（度、0〜180）。方位は真北から時計回り、高さは地平線 0°・真上 90°。 */
export function skyAngle(az1: number, alt1: number, az2: number, alt2: number): number {
  // 球面上の距離を haversine で（小さい角でも丸めの誤差が出にくい）。
  const dAlt = (alt2 - alt1) * RAD;
  const dAz = (az2 - az1) * RAD;
  const h = Math.sin(dAlt / 2) ** 2 + Math.cos(alt1 * RAD) * Math.cos(alt2 * RAD) * Math.sin(dAz / 2) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(Math.max(0, h))))) / RAD;
}

/** 方位の差（度、整数、-180〜179。今までの式のまま）。写した方角 − 太陽の方位。 */
export function azimuthDiff(bearing: number, sunAz: number): number {
  return Math.round((((bearing - sunAz) % 360) + 540) % 360) - 180;
}

/** 「撮った時の太陽」の下に出す 1 行。方位（bearing）が無ければ null。 */
export function sunAngleNote(bearing: number | null, elevation: number | null, sun: { az: number; alt: number }): string | null {
  if (bearing == null) return null;
  if (elevation != null) {
    const a = Math.round(skyAngle(bearing, elevation, sun.az, sun.alt));
    return `画面の中心から太陽まで ${a}°${a < 20 ? "（太陽が写りそう。まわりが白く飛びます）" : ""}`;
  }
  const d = azimuthDiff(bearing, sun.az);
  return `写した方角との差 ${d > 0 ? "+" : ""}${d}°（方角だけで比べています）${Math.abs(d) < 20 ? "（太陽のほう。太陽が入ると、まわりが白く飛びます）" : ""}`;
}
