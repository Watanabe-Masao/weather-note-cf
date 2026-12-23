// 重さ：季節の中の最高気温の札に出すかの段（2026-12-24、言葉の層 shared/words/seasonTemp.ts から移した。移すだけで、言う・言わないは変わらない）。
// 向き（平年より高い側か低い側か）は状態の答え（step の符号）。ここが決めるのは大きさだけ：段が線以上か・代表日が線以上離れるか。
// 主張（shared/claims/seasonTemp.ts）はこの線で断らない（STP-08）。
import type { SeasonTempClaim } from "../claims/seasonTemp";
import { type OnDay, readState, type Stated } from "../stated";
import { type Weighed, weighed } from "../weighed";
import { WEIGHT_LINES } from "./lines";

type SeasonTempOk = Extract<SeasonTempClaim, { kind: "ok" }>;
/** 段の名前（言葉と見せ方が読むのはこれだけ）。 */
export interface SeasonWeight {
  /** 平年との差の段の大きさが線（season.step）以上。 */
  far: boolean;
  /** 交点の代表日（picked）が今日から線（season.days）日以上離れる。交点が無ければ false。 */
  distant: boolean;
}
export type SeasonTempWeighed = SeasonTempOk & { weight: SeasonWeight };

const abs = (x: number) => (x < 0 ? -x : x);
/** 主張の答えから、段の名前を決める。 */
export const seasonWeightOf = (i: SeasonTempOk): SeasonWeight => ({
  far: abs(i.step) >= WEIGHT_LINES["season.step"].value.step,
  distant: i.picked != null && abs(i.picked.repDays) >= WEIGHT_LINES["season.days"].value.days,
});
/** Worker の札：状態 1 つを受け取り、その状態と段の名前を包んで返す。 */
export const seasonTempWeighed = (s: Stated<OnDay<SeasonTempOk>>): Weighed<OnDay<SeasonTempWeighed>> => {
  const { day, of } = readState(s);
  return weighed({ day, of: { ...of, weight: seasonWeightOf(of) } });
};
