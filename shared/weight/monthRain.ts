// 重さ：今月の雨の日の札に出すかの線（2026-12-24、言葉の層 shared/words/monthRainDays.ts から移した。移すだけで、言う・言わないは変わらない）。
// 向き（前年より少ない・多い）は状態の答え（now.way）。ここが決めるのは大きさだけ。
import type { MonthRainInput } from "../claims/monthRain";
import { type OnDay, readState, type Stated } from "../stated";
import { type Weighed, weighed } from "../weighed";
import { WEIGHT_LINES } from "./lines";

/** 段の名前（言葉と見せ方が読むのはこれだけ）。 */
export interface MonthRainWeight {
  /** 比べられた日の数が線（monthRain.pairs）以上。 */
  enough: boolean;
  /** 前年との日数の差の大きさが線（monthRain.diff）以上。 */
  far: boolean;
  /** 降った量の差が線（monthRain.amountDiff）以上で、多い方が少ない方の線（monthRain.amountTimes）倍以上。量を言えない日は false。 */
  amountFar: boolean;
}
export type MonthRainWeighed = MonthRainInput & { weight: MonthRainWeight };

const abs = (x: number) => (x < 0 ? -x : x);
const amountFarOf = ({ now: { amount: m } }: MonthRainInput): boolean => {
  if (!m) return false;
  const [hi, lo] = m.a.total > m.b.total ? [m.a.total, m.b.total] : [m.b.total, m.a.total];
  return abs(m.d) >= WEIGHT_LINES["monthRain.amountDiff"].value.mm && hi >= lo * WEIGHT_LINES["monthRain.amountTimes"].value.times;
};
/** 主張の答えから、段の名前を決める。 */
export const monthRainWeightOf = (i: MonthRainInput): MonthRainWeight => ({
  enough: i.pair.pairs >= WEIGHT_LINES["monthRain.pairs"].value.days,
  far: abs(i.pair.d) >= WEIGHT_LINES["monthRain.diff"].value.days,
  amountFar: amountFarOf(i),
});
/** Worker の札：状態 1 つを受け取り、その状態と段の名前を包んで返す。 */
export const monthRainWeighed = (s: Stated<OnDay<MonthRainInput>>): Weighed<OnDay<MonthRainWeighed>> => {
  const { day, of } = readState(s);
  return weighed({ day, of: { ...of, weight: monthRainWeightOf(of) } });
};
