// この先 3 日の最高を、比べ方の相手の日と比べた状態（段3 の 2 つ目、12/17 渡辺さん 案 A。文は shared/words/ahead.ts）。
// 向きは表に出す桁どうしの差（数と単位の正本 N9）で決め、高い・同じ・低いの日の数を数える。
// 比べられない日（相手の日が無い・記録や予報が無い・取れない・資料不足・0 時の締めの前の速報）は数えない（L2・DS-10・S2）。
// 観測を丸めずに比べる最高気温の続き（dayFlow.ts）とは別の問い：ここは、表に並ぶ数どうしの見え方と合わせる。
import { isInsufficient } from "../availability";
import type { ChosenCompare, Day, DayPair } from "../facts";
import { roundJma } from "../numbers";
import { type OnDay, type Stated, stated } from "../stated";
import type { WeatherRow } from "../types";
import { closingPending } from "./day";

/** 比べ方の相手。日付を選んだときは、今日から何日前・何日後か。 */
export type AheadVersus = { kind: Exclude<ChosenCompare["mode"], "custom"> } | { kind: "before" | "after"; days: number };
/** 比べた結果。all は比べられた日が全部同じ向き、ほかは出た向きの組ごとの日の数。 */
export type AheadResult =
  | { kind: "none" }
  | { kind: "all"; way: "higher" | "same" | "lower"; days: "one" | "several" }
  | { kind: "higher.lower"; higher: number; lower: number }
  | { kind: "higher.same"; higher: number; same: number }
  | { kind: "same.lower"; same: number; lower: number }
  | { kind: "every"; higher: number; same: number; lower: number };
export interface AheadState {
  versus: AheadVersus;
  /** 明日から何日を見たか。 */
  days: number;
  /** そのうち比べられた日の数。 */
  compared: number;
  /** 見た日の全部を比べられたか。 */
  reach: "whole" | "part";
  result: AheadResult;
}

/** 表に出す気温の桁（src/design/format.ts の ℃ と同じ。test/ahead-answer.test.ts が照らす）。 */
const SHOWN_DIGITS = 1;
const DAY_MS = 86_400_000;

/** 比べに使える最高（表に出す桁）。値が無い・資料不足・締めの前の下限なら null。 */
function shownMax(row: WeatherRow | null): number | null {
  if (!row || typeof row.max !== "number" || !Number.isFinite(row.max)) return null;
  return isInsufficient(row, "max") || closingPending(row, "max") ? null : roundJma(row.max, SHOWN_DIGITS);
}
function wayOf({ row, partnerRow }: DayPair): "higher" | "same" | "lower" | null {
  const [a, b] = [shownMax(row), shownMax(partnerRow)];
  if (a == null || b == null) return null;
  const d = roundJma(a - b, SHOWN_DIGITS);
  return d > 0 ? "higher" : d < 0 ? "lower" : "same";
}
function resultOf(higher: number, same: number, lower: number): AheadResult {
  const k = higher + same + lower;
  if (!k) return { kind: "none" };
  const way = higher === k ? "higher" : same === k ? "same" : lower === k ? "lower" : null;
  if (way) return { kind: "all", way, days: k > 1 ? "several" : "one" };
  if (!same) return { kind: "higher.lower", higher, lower };
  if (!lower) return { kind: "higher.same", higher, same };
  return higher ? { kind: "every", higher, same, lower } : { kind: "same.lower", same, lower };
}
function versusOf(today: Day, { mode, partnerOfToday }: ChosenCompare): AheadVersus {
  if (mode !== "custom") return { kind: mode };
  const n = partnerOfToday ? Math.round((Date.parse(partnerOfToday) - Date.parse(today)) / DAY_MS) : 0;
  return n < 0 ? { kind: "before", days: -n } : { kind: "after", days: n };
}

/** この先の日の最高を、相手の日と比べた状態。pairs は明日から順の、その日と相手の日の行。 */
export function aheadState(today: Day, chosen: ChosenCompare, pairs: readonly DayPair[]): Stated<OnDay<AheadState>> {
  const ways = pairs.map(wayOf);
  const count = (w: "higher" | "same" | "lower") => ways.filter((x) => x === w).length;
  const [higher, same, lower] = [count("higher"), count("same"), count("lower")];
  const compared = higher + same + lower;
  return stated({ day: today, of: { versus: versusOf(today, chosen), days: pairs.length, compared, reach: compared < pairs.length ? "part" : "whole", result: resultOf(higher, same, lower) } });
}
