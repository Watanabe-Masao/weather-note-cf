// 重さ：この時季としての段の札に出すかの線（2026-12-24、言葉の層 shared/words/usualTemp.ts から移した。移すだけで、言う・言わないは変わらない）。
// 向き（高い側・低い側）は状態の答え（answer.step の符号）。ここが決めるのは大きさだけ。
import type { UsualTempClaim } from "../claims/usualTemp";
import { type OnDay, readState, type Stated } from "../stated";
import { type Weighed, weighed } from "../weighed";
import { WEIGHT_LINES } from "./lines";

type UsualTempOk = Extract<UsualTempClaim, { kind: "ok" }>;
/** 段の名前（言葉と見せ方が読むのはこれだけ）。 */
export interface UsualWeight {
  /** 段の大きさが札の線（usual.cardStep）以上：札に出す。 */
  card: boolean;
  /** 段の大きさが札の線の内側：何もない日の一言で言える。card の裏。 */
  inLine: boolean;
}
export type UsualTempWeighed = UsualTempOk & { weight: UsualWeight };

const abs = (x: number) => (x < 0 ? -x : x);
/** 主張の答えから、段の名前を決める。 */
export const usualWeightOf = (i: UsualTempOk): UsualWeight => {
  const card = abs(i.answer.step) >= WEIGHT_LINES["usual.cardStep"].value.step;
  return { card, inLine: !card };
};
/** Worker の札：状態 1 つを受け取り、その状態と段の名前を包んで返す。 */
export const usualTempWeighed = (s: Stated<OnDay<UsualTempOk>>): Weighed<OnDay<UsualTempWeighed>> => {
  const { day, of } = readState(s);
  return weighed({ day, of: { ...of, weight: usualWeightOf(of) } });
};
