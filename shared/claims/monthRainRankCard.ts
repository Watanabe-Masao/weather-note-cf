// 「今月の雨」の札に添える 1 行の中身（12/28 渡辺さん「3つとも作る」）：月の初めから昨日までの雨の日の数が、1978 年からの同じ月・同じ日数の中で、多い方か少ない方の何番目か。
// 数え方と、順位を言ってよい線（10 日目から・3 番目まで・同じ数の年が 2 つまで）は monthDays.ts のまま。ここでは引かない。
// 1 日は言わない：昨日が前の月の終わりの日になり、「今月の雨」の札の話ではなくなる。
import { addDays } from "../dates";
import type { Day, PastDay, StationId } from "../facts";
import { monthDaysOf } from "./monthDays";

export interface MonthRainRankSay {
  side: "high" | "low";
  rank: number;
  /** いちばんか、それより下か。 */
  place: "top" | "below";
  /** 同じ日数の年がほかにあるか。 */
  tie: "alone" | "tied";
  same: number;
  /** 比べた年の数（今年を含む）。 */
  years: number;
  /** 値の無い日があって比べなかった年の数。 */
  left: number;
  whole: "all" | "part";
  /** 数えた最後の日（昨日）。 */
  to: string;
}

export function monthRainRankOf(today: Day, station: StationId, past: readonly PastDay[]): MonthRainRankSay | null {
  const date = addDays(today, -1);
  if (date.slice(0, 7) !== today.slice(0, 7)) return null;
  const byDate = new Map(past.map((d) => [d.date, d]));
  const c = monthDaysOf({ station, date, past: (d, item) => byDate.get(d)?.[item] });
  const line = c.kind === "ok" ? c.lines.find((l) => l.id === "rainDay") : undefined;
  if (!line?.rank || !line.say) return null;
  const { same, years, left } = line.rank;
  const rank = line.rank[line.say];
  return { side: line.say, rank, place: rank === 1 ? "top" : "below", tie: same ? "tied" : "alone", same, years, left, whole: left ? "part" : "all", to: date };
}
