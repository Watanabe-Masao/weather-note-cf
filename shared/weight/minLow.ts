// 重さ：今冬のいちばん低い最低気温との比べの札に出すかの線（2026-12-24、言葉の層 shared/words/minLow.ts から移した。移すだけで、出す・出さないは変わらない）。
// 前は選ばれた言葉の名前と、文に差し込んだ数を読んでいた。ここは主張（shared/claims/periodLow.ts）の見せる差とその種類だけを読む。
import type { KeyedClaim } from "../claims/keyText";
import type { ValueKind } from "../claims/types";
import { WEIGHT_LINES } from "./lines";

/** 段の名前（見せ方が読むのはこれだけ）。 */
export interface MinLowWeight {
  /**
   * 札に出してよい重さ。記録より高い日は、見せる差が線（minLow.card）以内のときだけ。並んだ・下回った日は差に関係なく出してよい。
   * 差が下限（少なくとも x℃）の日は、本当の差がもっと大きいかもしれないので出さない（近いと言えない）。
   * 差が無いときは、この線では止めない（言えるかどうかは言葉の条件が決める）。
   */
  card: boolean;
}
/**
 * 差の値の種類ごとに、差をそのまま線と比べてよいか。下限だけ比べられない。
 * 種類を全部並べる：新しい種類を足すと、ここが型の検査で止まり、比べてよいかを決めるまで通らない。
 */
const COMPARABLE: Readonly<Record<ValueKind, boolean>> = { fixed: true, upper: true, estimate: true, unknown: true, lower: false };
/** 主張から、段の名前を決める。 */
export const minLowWeightOf = (i: KeyedClaim): MinLowWeight => {
  const d = i.claim.conds.lowest?.shown?.d;
  if (d == null || d <= 0) return { card: true };
  return { card: COMPARABLE[i.claim.value.kind] && d <= WEIGHT_LINES["minLow.card"].value.within };
};
