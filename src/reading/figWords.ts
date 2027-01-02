// 読みものの図の、数の言葉（昼の長さ・差・平年の気温）。立春・春分・立夏・夏至の図がここを読む。丸めるのは、字にするときの 1 回だけ。
import { formatNumber } from "../../shared/numbers";
import { solarAltitude, solarNoon } from "../../shared/sunTimes";

/** 昼の長さ：丸める前の長さを、分に丸めて書く。 */
export const dayLength = (gap: number) => {
  const m = Math.round(720 + gap);
  return `${Math.floor(m / 60)}時間${m % 60}分`;
};
/** 長さの差の大きさ（符号なし）：丸める前の差を、秒に丸めて書く。 */
export const sizeWords = (gap: number) => {
  const s = Math.round(Math.abs(gap) * 60);
  const m = Math.floor(s / 60);
  return `${m ? `${m}分` : ""}${s % 60}秒`;
};
/** 長さの差（＋・− つき）。0 秒に丸まる差には符号を付けない。 */
export const gapWords = (gap: number) => {
  const size = sizeWords(gap);
  return `${size === "0秒" ? "" : gap < 0 ? "−" : "＋"}${size}`;
};
/** 平年値（0.1℃ を 1 とした整数）を、小数 1 桁の字に。 */
export const deg1 = (t: number) => formatNumber(t / 10, 1).replace("-", "−");
/** 真昼の太陽の高さ（度、太陽のまん中、空気のぶんは入れない）。 */
export const noonHeight = (date: string, at: { lat: number; lon: number }) => solarAltitude(date, solarNoon(date, at.lon), at.lat, at.lon);
