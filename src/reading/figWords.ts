// 読みものの図の、数の言葉（昼の長さ・差・平年の気温）。立春・春分・立夏の図がここを読む。丸めるのは、字にするときの 1 回だけ。
import { formatNumber } from "../../shared/numbers";

/** 昼の長さ：丸める前の長さを、分に丸めて書く。 */
export const dayLength = (gap: number) => {
  const m = Math.round(720 + gap);
  return `${Math.floor(m / 60)}時間${m % 60}分`;
};
/** 十二時間との差：秒に丸めて書く。 */
export const gapWords = (gap: number) => {
  const s = Math.round(Math.abs(gap) * 60);
  const m = Math.floor(s / 60);
  return `${s === 0 ? "" : gap < 0 ? "−" : "＋"}${m ? `${m}分` : ""}${s % 60}秒`;
};
/** 平年値（0.1℃ を 1 とした整数）を、小数 1 桁の字に。 */
export const deg1 = (t: number) => formatNumber(t / 10, 1).replace("-", "−");
