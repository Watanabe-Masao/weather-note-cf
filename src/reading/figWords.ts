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
/** 平年の気温の字。 */
export const degWords = (t: number) => `${deg1(t)}℃`;
/** 2 つの日の平年の気温の差の字（0.1℃ を 1 とした整数の差）。 */
export const heatGap = (gap: number) => (gap === 0 ? "同じ" : `${degWords(Math.abs(gap))}${gap < 0 ? "低い" : "高い"}`);
/** 真昼の太陽の高さ（度、太陽のまん中、空気のぶんは入れない）。 */
export const noonHeight = (date: string, at: { lat: number; lon: number }) => solarAltitude(date, solarNoon(date, at.lon), at.lat, at.lon);
/** 全体のうちの割合と、その元の数の字（2 行）。割合は丸める前の数から。 */
export const shareWords = (part: number, all: number, unit: string) => `${Math.round((100 * part) / all)}%\n（${Math.round(part)}／${Math.round(all)}${unit}）`;

/** 0 時からの分を、時刻の字に。丸めるのはここだけ。 */
export const clockWords = (min: number) => {
  const m = Math.round(min);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
};
/** くらべる日との時刻の差（分）。丸める前の差で、1 分に届かなければそう言う。 */
export const shiftWords = (gap: number) => (Math.abs(gap) < 1 ? "差は1分未満" : `${Math.round(Math.abs(gap))}分${gap < 0 ? "早い" : "遅い"}`);
/** 割合（100 でぜんぶ）を、整数の字に。 */
export const percentWord = (p: number) => `${Math.round(p)}％`;
/** 蒸気圧の平年値（hPa、小数 1 桁）の字。 */
export const vaporWord = (v: number) => `${formatNumber(v, 1)}hPa`;
/** 太陽の高さなど、角度の字。丸めるのはここだけ。 */
export const angleWord = (v: number, digits = 0) => `${formatNumber(v, digits)}度`;
/** 昼の長さの目盛りの字。 */
export const hoursTick = (h: number) => `${h}時間`;
/** 昔の空とのちがいの字（＋・− つき）。丸めて 0 なら「同じ」。 */
export const signedWords = (v: number, digits: number, unit: string) => {
  const w = formatNumber(Math.abs(v), digits);
  return Number(w) === 0 ? "同じ" : `${v > 0 ? "＋" : "−"}${w}${unit}`;
};
/** 「およそ 6 時間」：時間の差の大きさ（時間）を、整数に丸めて言う。 */
export const aboutHours = (hours: number) => `およそ${Math.round(Math.abs(hours))}時間`;
