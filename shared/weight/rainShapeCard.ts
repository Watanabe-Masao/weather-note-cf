// 重さ：雨の降り方の札に出すかの線（12/29 渡辺さん「この形と条件で作る」）。
// いつ強まったかは状態の答え。ここが決めるのは、札に出すほどの量かだけ。
import type { RainShapeSay } from "../claims/rainShapeCard";
import { type OnDay, readState, type Stated } from "../stated";
import { type Weighed, weighed } from "../weighed";
import { WEIGHT_LINES } from "./lines";

/** 段の名前（言葉が読むのはこれだけ）。 */
export interface RainShapeWeight {
  /** 昨日の雨の量が線（rainShape.card）以上。 */
  card: boolean;
}
export type RainShapeWeighed = RainShapeSay & { weight: RainShapeWeight };
export const rainShapeWeightOf = (i: RainShapeSay): RainShapeWeight => ({ card: i.total >= WEIGHT_LINES["rainShape.card"].value.mm });
/** Worker の札：状態 1 つを受け取り、その状態と段の名前を包んで返す。 */
export const rainShapeWeighed = (s: Stated<OnDay<RainShapeSay>>): Weighed<OnDay<RainShapeWeighed>> => {
  const { day, of } = readState(s);
  return weighed({ day, of: { ...of, weight: rainShapeWeightOf(of) } });
};
