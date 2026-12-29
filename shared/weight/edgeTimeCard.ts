// 重さ：いつもと違う時間に出た日の札に出すかの線（12/29 渡辺さん「2℃以上違う日だけ出す」）。
// 時間帯の外で出たかは状態の答え。ここが決めるのは、札に出すほど違うかだけ。
import type { EdgeTimeSay } from "../claims/edgeTimeCard";
import { type OnDay, readState, type Stated } from "../stated";
import { type Weighed, weighed } from "../weighed";
import { WEIGHT_LINES } from "./lines";

/** 段の名前（言葉が読むのはこれだけ）。 */
export interface EdgeTimeWeight {
  /** 時間帯の中の値との差が線（edgeTime.gap）以上。 */
  card: boolean;
}
export type EdgeTimeWeighed = EdgeTimeSay & { weight: EdgeTimeWeight };
export const edgeTimeWeightOf = (i: EdgeTimeSay): EdgeTimeWeight => ({ card: i.gap >= WEIGHT_LINES["edgeTime.gap"].value.gap });
/** Worker の札：状態 1 つを受け取り、その状態と段の名前を包んで返す。 */
export const edgeTimeWeighed = (s: Stated<OnDay<EdgeTimeSay>>): Weighed<OnDay<EdgeTimeWeighed>> => {
  const { day, of } = readState(s);
  return weighed({ day, of: { ...of, weight: edgeTimeWeightOf(of) } });
};
