// 状態：日の寒暖差（最高と最低の差、℃）。見せる桁（0.1℃）にそろえてから引き、差も同じ桁にする（数と単位の正本 N9）。
// 画面に出す差も、「10℃ 以上の日」の数えも、気づきの文も、ここの差だけを読む。丸める前の差で比べると、16.4℃ と 6.4℃ の差が
// 9.999999999999998 になり、画面に 10.0℃ と出る日を数え落とす（12/25 渡辺さん「見せる桁にそろえて数える」）。
import { roundJma } from "../numbers";
import { digitsOf } from "../shownDigits";

const DIGITS = digitsOf("℃");
/** 最高か最低が無ければ null。資料不足の値を渡さないのは呼ぶ側。 */
export const dayRangeOf = (max: number | null, min: number | null): number | null => (max == null || min == null ? null : roundJma(roundJma(max, DIGITS) - roundJma(min, DIGITS), DIGITS));
