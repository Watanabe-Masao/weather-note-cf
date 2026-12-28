// 季節の始まりの札の中身（12/28 渡辺さん「3つとも作る」、見本は「昨日は、今季はじめての冬日」）：昨日の値が、季節の線のどれかの「はじめて」などに当たるか。
// 数え方は seasonFirst.ts のまま（ここで新しい線は引かない）。ここが決めるのは、当たる物が 2 つ以上ある日にどれを言うかと、図の点だけ。
// 決まり：
//   - 話すのは昨日。今日の値はまだ動く（最低はこのあと下がりうる）ので、締まった日だけを使う。昨日の値が無ければ札は無い。
//   - 言う順は、はじめて → はじめて 3 日続いた → 14 日以上ぶり。同じ種類の中は、極端な線を先に（冬日 → 最高 10℃ 未満 → 最低 5℃ 未満、猛暑日 → 最低 25℃ 以上 → 真夏日 → 夏日）。
//   - 寒い側（冬日など）と暖かい側（夏日など）は別の札にする（画面の色が札の名前で決まるように）。
//   - 図は「はじめて」の日だけ：1978 年からの、年ごとのはじめての日。起きなかった年と、値の無い日があって分からない年は点にせず、数を返す。
import { addDays } from "../dates";
import type { Day, PastDay, StationId } from "../facts";
import type { PlotPoint } from "../plotted";
import { AGO_MIN, FIRST_LINES, FIRST_RUN, type FirstLineClaim, type FirstLineId, firstDaysOf, seasonFirstOf } from "./seasonFirst";

const TELL_ORDER: readonly FirstLineId[] = ["winterDay", "max10", "min5", "hotDay", "min25", "midsummerDay", "summerDay"];

export interface SeasonFirstSay {
  line: FirstLineId;
  what: "first" | "run" | "ago";
  /** 続いた日数（run）・何日ぶりか（ago）。first は 0。 */
  days: number;
  /** ago のときの、前に当てはまった日。 */
  last: string | null;
  /** first のときの、図に点を置かない年：無い・起きなかった年だけ・値の無い日があって分からない年だけ・両方と、それぞれの数。 */
  gap: "none" | "never" | "unknown" | "both";
  never: number;
  unknown: number;
  /** 昨日の値が速報か。 */
  quick: boolean;
}
export interface SeasonFirstCard {
  say: SeasonFirstSay;
  /** 年ごとのはじめての日（古い順）と、最後に昨日。はじめてでない日は空。 */
  points: PlotPoint[];
}

const isAgo = (l: FirstLineClaim) => l.ago !== null && l.ago.days >= AGO_MIN;

export function seasonFirstCardOf(today: Day, station: StationId, past: readonly PastDay[], side: "cold" | "warm"): SeasonFirstCard | null {
  const date = addDays(today, -1);
  const byDate = new Map(past.map((d) => [d.date, d]));
  const yesterday = byDate.get(date);
  if (!yesterday) return null;
  const at = (d: string, item: "max" | "min") => byDate.get(d)?.[item];
  const c = seasonFirstOf({ station, date, past: at });
  if (c.kind !== "ok") return null;
  const lines = TELL_ORDER.map((id) => c.lines.find((l) => l.id === id)!).filter((l) => l.side === side);
  const first = lines.find((l) => l.first);
  const run = lines.find((l) => l.firstRun);
  const told = first ?? run ?? lines.find(isAgo);
  if (!told) return null;
  const quick = yesterday.from === "quick";
  const base = { line: told.id,  last: null, gap: "none" as const, never: 0, unknown: 0, quick };
  if (told === first) {
    const { days, never, unknown } = firstDaysOf(told.id, date, at);
    const { item } = FIRST_LINES.find((l) => l.id === told.id)!;
    return { say: { ...base, what: "first", days: 0, gap: never && unknown ? "both" : never ? "never" : unknown ? "unknown" : "none", never, unknown }, points: [...days, date].map((d) => ({ date: d, v: at(d, item)!, how: "observed" })) };
  }
  if (told === run) return { say: { ...base, what: "run", days: FIRST_RUN }, points: [] };
  return { say: { ...base, what: "ago", days: told.ago!.days, last: told.ago!.last }, points: [] };
}
