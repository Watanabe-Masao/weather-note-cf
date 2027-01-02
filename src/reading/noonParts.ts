// 真昼を動かす二つの分（秋分の図 2 と、共通ページ「季節の、ものさし」三章の図が同じものを読む）。
const RAD = Math.PI / 180;
/**
 * 真昼を動かす二つの分（分、＋は遅い）。式は shared/sunTimes.ts と同じもと（NOAA、Meeus）を、分けて数えたもの。
 *   speed＝進む速さの分：近い所で速く、遠い所で遅く進むことのずれ（中心差）。
 *   tilt＝自転軸の傾きの分：通り道に沿って測った位置と、赤道に沿って測った位置のずれ。
 * 和が実際の真昼（solarNoon）と 3 秒までで合うことを、test/data/shubun-facts.test.ts が見る。
 */
export function noonParts(date: string) {
  const t = (Date.parse(`${date}T12:00:00+09:00`) / 86_400_000 + 2440587.5 - 2451545) / 36525;
  const mean = 280.46646 + t * (36000.76983 + t * 0.0003032);
  const m = (357.52911 + t * (35999.05029 - 0.0001537 * t)) * RAD;
  const center = Math.sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * m) * (0.019993 - 0.000101 * t) + Math.sin(3 * m) * 0.000289;
  const path = (mean + center) * RAD;
  const equator = Math.atan2(Math.cos(23.4393 * RAD) * Math.sin(path), Math.cos(path));
  const turn = (equator - path) / RAD;
  return { speed: center * 4, tilt: (turn - 360 * Math.round(turn / 360)) * 4 };
}
