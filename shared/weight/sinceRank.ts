// 重さ：1978 年からの順位の札に出すかの線（12/28 渡辺さん「3つとも作る」）。
// どちらの側の何番目かは状態の答え。ここが決めるのは、札に出すほど上かだけ。
import type { SinceRankSay } from "../claims/sinceRankCard";
import { type OnDay, readState, type Stated } from "../stated";
import { type Weighed, weighed } from "../weighed";
import { WEIGHT_LINES } from "./lines";

/** 段の名前（言葉が読むのはこれだけ）。 */
export interface SinceRankWeight {
  /** 順位が線（sinceRank.top）まで。 */
  near: boolean;
}
export type SinceRankWeighed = SinceRankSay & { weight: SinceRankWeight };
export const sinceRankWeightOf = (i: SinceRankSay): SinceRankWeight => ({ near: i.rank <= WEIGHT_LINES["sinceRank.top"].value.rank });
/** Worker の札：状態 1 つを受け取り、その状態と段の名前を包んで返す。 */
export const sinceRankWeighed = (s: Stated<OnDay<SinceRankSay>>): Weighed<OnDay<SinceRankWeighed>> => {
  const { day, of } = readState(s);
  return weighed({ day, of: { ...of, weight: sinceRankWeightOf(of) } });
};
