// 比べのまとめ（CompareSummary）で、日の呼び方・日の出の差・主な風向・時間から出す極値の添え書き・上限つきの差の分け方・
// 並べる行を決める所（段1 比べ、rd-1a）。部品は受け取って描くだけ。12/11 に部品の中から移しただけで、決め方は変えていない。
import { addDays } from "../shared/dates";
import { type WindDirId, windDirName } from "../shared/ids/windDir";

/** 今日・昨日・明日の呼び方（それ以外は無し） */
export function relativeDay(date: string, today: string): "今日" | "昨日" | "明日" | null {
  if (date === today) return "今日";
  if (date === addDays(today, -1)) return "昨日";
  if (date === addDays(today, 1)) return "明日";
  return null;
}

/** 日の出の差（分）："+7分" / "−3分" / "±0"。表に出す丸めた時刻どうしの差。片方が無ければ空 */
export function sunMinutes(a: number | null, b: number | null): string {
  if (a == null || b == null) return "";
  const d = Math.round(a) - Math.round(b);
  return d === 0 ? "±0" : d > 0 ? `+${d}分` : `−${-d}分`;
}

/** 主な風向の言葉：風の記録が無ければ無し。風があって最頻の向きが決まらなければ「定まらない」 */
export function windDirWord(w: { n: number; calm: number; mode: WindDirId | null } | null): string | null {
  return w && (w.n || w.calm) ? (w.mode != null ? windDirName(w.mode) : "定まらない") : null;
}

/** 時間から出す極値の添え書き（chartMetrics の extremeNote の結果）を、行に並べる形へ */
export type ExtremeNote = { kind: "partial" | "waiting"; text: string } | null | undefined;
export function extremeNoteParts(na: ExtremeNote, nb: ExtremeNote): { partial: { a: string; b: string } | null; waiting: string[] } {
  const waiting = [...new Set([na, nb].flatMap((n) => (n?.kind === "waiting" ? [n.text] : [])))];
  const partial = na?.kind === "partial" || nb?.kind === "partial" ? { a: na?.kind === "partial" ? na.text : "", b: nb?.kind === "partial" ? nb.text : "" } : null;
  return { partial, waiting };
}

/** 上限つきの差（「−18.3以下」）を、数と「以上・以下」に分ける（言葉は変えない。小さく同じ行に、12/10 渡辺さん A） */
export function splitBound(d: string): { head: string; bound: "以上" | "以下" | null } {
  const m = /^(.*?)(以上|以下)$/.exec(d);
  return m ? { head: m[1], bound: m[2] as "以上" | "以下" } : { head: d, bound: null };
}

/** 選んだ項目の 1 行に使う行：その項目の主な行（平均などの小さな行を除く）。無ければ全部 */
export function chosenRows<R extends { metric: string; minor?: boolean }>(rows: R[], metric: string | undefined): R[] {
  const chosen = rows.filter((r) => r.metric === (metric ?? "temp") && !r.minor);
  return chosen.length ? chosen : rows;
}

/** 比べる日が別の年か（日付に年を添える） */
export const otherYear = (target: string, other: string | null): boolean => !!other && other.slice(0, 4) !== target.slice(0, 4);
