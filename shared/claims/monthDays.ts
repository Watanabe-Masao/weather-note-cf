// 主張：月の初めからこの日までに、線に当てはまる日が何日あったか。1978 年からの同じ月・同じ日数の中で、多い方・少ない方から何番目か（12/26、記事から出た型の候補）。
// 毎日の記事の材料と、「今月の雨」の札に添える 1 行（monthRainRankCard.ts、12/28。雨の日だけ）が使う。月の終わりの日を渡せば、その月全部の日数になる。
// 決まり（何が壊れるか、から）：
//   - 比べるのは、月の初めから同じ日数だけ。後の日は読まない。
//   - 月の初めは日数が少なく、同じ数の年がたくさん並ぶ。年どうしの順位を言ってよい（say）のは、MONTH_DAYS_MIN 日目から、MONTH_DAYS_TOP 番目までで、
//     同じ数の年が MONTH_DAYS_SAME つ以下のときだけ（2008 年からの記録で、雨の日は 6 日に 1 日ほど、最低 5℃ 未満は 8 日に 1 日ほど当てはまる）。
//   - この月に値の無い日があれば、日数も順位も言わない。値の無い日や足りない日（2/29）のある年は比べず、left に年の数を返す。
//   - 多い・少ないのわけも、まれさ・異常も言わない。
import { addDays } from "../dates";
import { meets, TH, type Threshold } from "../weatherThresholds";
import { ranksOf, r1 } from "../wpe/ops/standing";
import { type RecentMean, recentMeanOf, SAME_SEASON_FROM, SAME_SEASON_STATIONS } from "./sameSeason";
import { FIRST_LINES } from "./seasonFirst";

/** 数える線：雨の日（1mm 以上）と、季節の始まりと同じ気温の線。 */
export const MONTH_LINES = [{ id: "rainDay", item: "rain", th: TH.rainDay }, ...FIRST_LINES] as const;
export type MonthLineId = (typeof MONTH_LINES)[number]["id"];
export const MONTH_DAYS_MIN = 10;
export const MONTH_DAYS_TOP = 3;
export const MONTH_DAYS_SAME = 2;

export interface MonthDaysLine {
  id: MonthLineId;
  /** 当てはまった日（日付の順）。値の無い日があれば null。 */
  days: readonly string[] | null;
  /** これまでの年と比べた順位。years はこの年を含む年の数、same は同じ数のほかの年、left は比べなかった年。days が null なら null。 */
  rank: { high: number; low: number; same: number; years: number; left: number } | null;
  /** 年どうしの順位を言ってよい側。無ければ null。 */
  say: "high" | "low" | null;
  /** 近い 10 年の、同じ期間の日数の平均。年どうしで言わない日と、欠けた年のあるときは null。 */
  recent: RecentMean | null;
}
export type MonthDaysClaim = { kind: "ok"; station: string; date: string; /** 月の初めからの日数（この日を含む）。 */ of: number; lines: readonly MonthDaysLine[] } | { kind: "none"; why: "station" | "history" };

/** その年の、月の初めから of 日の値（日付の順）。値の無い日や、その月に無い日（2/29）があれば null。表に行が無ければ noRow を呼ぶ。 */
function monthValues(year: number, month: string, of: number, past: (d: string) => number | null | undefined, noRow: () => void): [string, number][] | null {
  const out: [string, number][] = [];
  let known = true;
  for (let i = 0; i < of; i++) {
    const d = addDays(`${year}-${month}-01`, i);
    if (d.slice(5, 7) !== month) return null;
    const v = past(d);
    if (v === undefined) noRow();
    if (v == null) known = false;
    else out.push([d, r1(v)]);
  }
  return known ? out : null;
}
/** これまでの年の数（others、比べられない年は undefined）と比べた順位と、年どうしで言ってよい側。 */
function rankAmong(all: readonly (number | undefined)[], n: number, of: number, last: number) {
  const others = all.filter((v) => v !== undefined);
  const { high, low, same } = ranksOf(others, n);
  const can = of >= MONTH_DAYS_MIN && others.length > 0 && same <= MONTH_DAYS_SAME;
  const say: "high" | "low" | null = can && high <= MONTH_DAYS_TOP ? "high" : can && low <= MONTH_DAYS_TOP ? "low" : null;
  return { rank: { high, low, same, years: others.length + 1, left: all.length - others.length }, say, recent: say && recentMeanOf(all, last) };
}

/** past：その日までの日の値（欠測・資料不足は null、表に行が無い日は undefined）。date より後の日は読まない。 */
export function monthDaysOf(x: { station: string; date: string; past: (date: string, item: "max" | "min" | "rain") => number | null | undefined }): MonthDaysClaim {
  if (!SAME_SEASON_STATIONS.includes(x.station)) return { kind: "none", why: "station" };
  const of = +x.date.slice(8);
  const month = x.date.slice(5, 7);
  const thisYear = +x.date.slice(0, 4);
  let hole = false;
  const lines = MONTH_LINES.map(({ id, item, th }): MonthDaysLine => {
    /** その年の、月の初めから of 日の中の当てはまった日。 */
    const hits = (year: number) => monthValues(year, month, of, (d) => x.past(d, item), () => (hole = true))?.flatMap(([d, v]) => (meets(th as Threshold, v) ? [d] : [])) ?? null;
    const days = hits(thisYear);
    if (!days) return { id, days, rank: null, say: null, recent: null };
    const all = Array.from({ length: thisYear - SAME_SEASON_FROM }, (_, i) => hits(SAME_SEASON_FROM + i)?.length);
    return { id, days, ...rankAmong(all, days.length, of, thisYear - 1) };
  });
  return hole ? { kind: "none", why: "history" } : { kind: "ok", station: x.station, date: x.date, of, lines };
}

export type MonthDryRunClaim =
  | { kind: "ok"; station: string; date: string; of: number; /** 1mm 以上の雨の無い日の、いちばん長い続き（日数。毎日雨なら 0）と、その期間（同じ長さなら全部）。 */ n: number; runs: readonly { from: string; to: string }[]; rank: { high: number; low: number; same: number; years: number; left: number }; /** 年どうしで言ってよい側（high＝長い方）。 */ say: "high" | "low" | null; /** 近い 10 年の、いちばん長い続きの平均。 */ recent: RecentMean | null }
  | { kind: "none"; why: "station" | "history" | "noValue" };

/**
 * 月の初めからこの日までの中で、1mm 以上の雨の無い日がいちばん長く続いた日数と、1978 年からの同じ月・同じ日数の中の順位（12/27、記事から出た型の候補「雨の日のあいだ」）。
 * 期間は月の初めからに固定する（雨の日から雨の日まで、のように都合のよい期間を選ぶと、どの年とも同じに比べられない）。前の月から続く分は数えない。
 * 言ってよい線は monthDaysOf と同じ（2008 年からの記録で、6 日に 1 日ほど当てはまる）。
 */
export function monthDryRunOf(x: { station: string; date: string; past: (date: string) => number | null | undefined }): MonthDryRunClaim {
  if (!SAME_SEASON_STATIONS.includes(x.station)) return { kind: "none", why: "station" };
  const of = +x.date.slice(8);
  const month = x.date.slice(5, 7);
  const thisYear = +x.date.slice(0, 4);
  let hole = false;
  const runsOf = (year: number): { n: number; runs: { from: string; to: string }[] } | null => {
    const values = monthValues(year, month, of, x.past, () => (hole = true));
    if (!values) return null;
    const runs: { n: number; from: string; to: string }[] = [];
    let open = false;
    for (const [d, v] of values) {
      const dry = !meets(TH.rainDay, v);
      const last = runs.at(-1);
      if (dry && open && last) Object.assign(last, { n: last.n + 1, to: d });
      else if (dry) runs.push({ n: 1, from: d, to: d });
      open = dry;
    }
    const n = Math.max(0, ...runs.map((r) => r.n));
    return { n, runs: runs.filter((r) => r.n === n).map(({ from, to }) => ({ from, to })) };
  };
  const mine = runsOf(thisYear);
  const all = Array.from({ length: thisYear - SAME_SEASON_FROM }, (_, i) => runsOf(SAME_SEASON_FROM + i)?.n);
  if (hole) return { kind: "none", why: "history" };
  if (!mine) return { kind: "none", why: "noValue" };
  return { kind: "ok", station: x.station, date: x.date, of, ...mine, ...rankAmong(all, mine.n, of, thisYear - 1) };
}
