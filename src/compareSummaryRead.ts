// 比べのまとめ（CompareSummary）で、日の呼び方・時間から出す極値の添え書き・上限つきの差の分け方・
// 並べる行を決める所（段1 比べ、rd-1a）。部品は受け取って描くだけ。12/11 に部品の中から移しただけで、決め方は変えていない。
import { addDays } from "../shared/dates";

/** 今日・昨日・明日の呼び方（それ以外は無し） */
export function relativeDay(date: string, today: string): "今日" | "昨日" | "明日" | null {
  if (date === today) return "今日";
  if (date === addDays(today, -1)) return "昨日";
  if (date === addDays(today, 1)) return "明日";
  return null;
}

/** 時間から出す極値の添え書き（chartMetrics の extremeNote の結果）を、行に並べる形へ */
export type ExtremeNote = { kind: "partial" | "waiting"; text: string } | null | undefined;
export function extremeNoteParts(na: ExtremeNote, nb: ExtremeNote): { partial: { a: string; b: string } | null; waiting: string[] } {
  const waiting = [...new Set([na, nb].flatMap((n) => (n?.kind === "waiting" ? [n.text] : [])))];
  const partial = na?.kind === "partial" || nb?.kind === "partial" ? { a: na?.kind === "partial" ? na.text : "", b: nb?.kind === "partial" ? nb.text : "" } : null;
  return { partial, waiting };
}

/** 選んだ項目の 1 行に使う行：その項目の主な行（平均などの小さな行を除く）。無ければ全部 */
export function chosenRows<R extends { metric: string; minor?: boolean }>(rows: R[], metric: string | undefined): R[] {
  const chosen = rows.filter((r) => r.metric === (metric ?? "temp") && !r.minor);
  return chosen.length ? chosen : rows;
}

/** 比べる日が別の年か（日付に年を添える） */
export const otherYear = (target: string, other: string | null): boolean => !!other && other.slice(0, 4) !== target.slice(0, 4);
