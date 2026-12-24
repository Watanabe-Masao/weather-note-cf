// 差の 1 文と、今日ここまでの添え書きの入口：状態（shared/claims/dayDiff.ts）を作り、言葉（shared/words/dayDiff.ts）で書く。
// 比べるのグラフ（src/ui/Chart.tsx）・表（CompareBoard.tsx）・まとめ（CompareSummary.tsx）、日ごとの札（DaySummaryCard.tsx）と棒（DayBars.tsx）が
// ここを通る。
import { dayDiff, dayScope, type DayScope, isSoFarItem, type SoFarItem, versusDate, versusMode } from "../shared/claims/dayDiff";
import type { CompareMode } from "../shared/facts";
import type { Said } from "../shared/said";
import { boardSoFar, dayDiffSaid, LEAD_NAME, type LeadItem, restSaid, scopedName, soFarNote, versusSaid } from "../shared/words/dayDiff";

export { dayScope, type DayScope, isSoFarItem, type SoFarItem };

const leadItem = (key: string): LeadItem | null => (Object.hasOwn(LEAD_NAME, key) ? (key as LeadItem) : null);

/** 差の 1 文の相手の呼び方。日付を選んだときは null（日付で呼ぶ：partnerDay）。 */
export function partnerNoun(mode: CompareMode, day: string, today: string): Said | null {
  const v = versusMode(mode, day, today);
  return v && versusSaid(v);
}
export const partnerDay = (date: string, day: string): Said => versusSaid(versusDate(date, day));

export interface DiffSentenceInput {
  /** 項目（グラフの線の key）。 */
  key: string;
  unit: string;
  digits: number;
  a: number | null;
  b: number | null;
  scope: DayScope;
  who: Said;
  cap?: number;
  apart?: boolean;
  insufficient?: boolean;
}
/** 差の 1 文。言わないとき（値が両日とも無い・差の言葉を持たない項目）は null。 */
export function diffSentence({ key, unit, digits, a, b, scope, who, ...opts }: DiffSentenceInput): Said | null {
  const item = leadItem(key);
  const d = dayDiff(a, b, unit, digits, scope, opts);
  return item && d && dayDiffSaid(d, LEAD_NAME[item], who);
}

/** グラフの読み取りの行の名前：今日ここまでの値なら範囲を付けて。ほかは null（表の名前のまま）。 */
export const soFarName = (scope: DayScope, item: SoFarItem): Said | null => (scope.target === "soFar" ? scopedName(scope, LEAD_NAME[item]) : null);
/** 添え書きだけ（主語は置く所が言う）。 */
export const restNote = (scope: DayScope): Said | null => (scope.target === "soFar" && scope.rest ? restSaid(scope.rest) : null);
export { soFarValueSaid } from "../shared/words/dayDiff";
/** 主語つきの添え書き。 */
export const soFarNoteOf = (scope: DayScope, item: SoFarItem): Said | null => soFarNote(scope, LEAD_NAME[item]);
/** 比べる表の下の 1 行。今日ここまでの値の項目が無ければ null。 */
export function boardNote(items: readonly { item: SoFarItem; scope: DayScope }[]): Said | null {
  const [first, second] = items.filter((x) => x.scope.target === "soFar").map(({ item, scope }) => ({ name: LEAD_NAME[item], scope }));
  return first ? boardSoFar(first, second ?? null) : null;
}
