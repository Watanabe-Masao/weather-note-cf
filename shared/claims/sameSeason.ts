// 主張：その日の最高・最低・雨の量は、1978 年からの前後 7 日で何番目か（道B 季節の物差し 順1、12/26）。毎日の記事の材料と、今日のページの札（sinceRankCard.ts、12/28）が使う。
// 相手：1978 年からの各年の、同じ月日の前後 SAME_SEASON_HALF 日と、その年のその日より前の SAME_SEASON_HALF 日。後の日は読まない。
// 決まり（何が壊れるか、から）：
//   - 「この時季としては高め」（shared/usual.ts、最近 5 年の幅）とは別の物差し。言うときは必ず「1978年からの」を付け、「ふつう」の段と混ぜない。
//   - 「12月として観測史上○位」（scripts/lookback-records.mjs、1886 年からの同じ月）とも別。
//   - 日の順位だけでは、1 つの年に続いたのか何年もあったのかが分からないので、もっと高い（低い）日のあった年の数を一緒に返す。
//   - 値の無い日（欠測・資料不足）は数えずに日数を返す（順位は、その日数だけ下がるかもしれない）。表に行そのものが無ければ、何番目とも言わない。
//   - 雨（12/26 に広げた）は、雨の日（TH.rainDay、1mm 以上）の中の多い方だけ。降らない日を混ぜると、弱い雨でも上の方に見える。
//   - 日照は広げない：1987 年に測る器械、2023 年に置き場所が変わり（research/station-history）、昔の年と順位で比べられるかを確かめていない。
//   - 近ごろの年は昔より暖かいので、高い側の順位は出やすい。まれさ・異常の判定ではない。
import { foldLeapDayYearsBack } from "../calendar";
import { addDays } from "../dates";
import { meets, TH } from "../weatherThresholds";
import { ranksOf, r1 } from "../wpe/ops/standing";
import { type DayValue, RANK_TOP, type RankList, topOf } from "./recentRank";

export const SAME_SEASON_HALF = 7;
/** 日ごとの記録の表の始まり（worker/src/dailyHistory.ts HISTORY_FIRST_MONTH。1977 年は観測所の移転の年なので使わない）。 */
export const SAME_SEASON_FROM = 1978;
/** 何番目と言う線（これより下は言わない）。 */
export const SAME_SEASON_TOP = RANK_TOP;
/** 1978 年からの表がある地点。 */
export const SAME_SEASON_STATIONS: readonly string[] = ["47893"];

/** 近い年の平均に使う年の数（この年の前の 10 年）。「1978 年から」の順位だけでは、近い年と比べてどうかが分からないため、記事に添える（12/31 渡辺さん）。 */
export const RECENT_YEARS = 10;
export interface RecentMean {
  from: number;
  to: number;
  mean: number;
}
/** 年の順に並べた値の、終わりの 10 年の平均。1 年でも欠ければ null（ある年だけの平均にしない）。last はその終わりの年。 */
export function recentMeanOf(all: readonly (number | undefined)[], last: number): RecentMean | null {
  const near = all.slice(-RECENT_YEARS).filter((v) => v !== undefined);
  return near.length < RECENT_YEARS ? null : { from: last - RECENT_YEARS + 1, to: last, mean: r1(near.reduce((a, v) => a + v, 0) / RECENT_YEARS) };
}

export type SameSeasonItem = "max" | "min" | "rain";
export interface SameSeasonSide {
  rank: number;
  /** これまでの年のうち、もっと高い（低い）日のあった年の数。 */
  years: number;
}
export type SameSeasonClaim =
  | {
      kind: "ok";
      station: string;
      date: string;
      item: SameSeasonItem;
      v: number;
      /** 数えた日（この日を含む。雨は雨の日だけ）と、値の無い日。 */
      n: number;
      missing: number;
      /** 相手にしたこれまでの年の数。 */
      years: number;
      high: SameSeasonSide;
      low: SameSeasonSide;
      /** この日のほかに、同じ値の日の数。 */
      same: number;
      /** 上位・下位の日付つきの並び（表の元。この日を含む）。 */
      top: RankList["top"];
      /** 図の元：これまでの年ごとの、この時季でいちばん大きい値と小さい値（雨は、雨の日の無い年は null）。 */
      byYear: readonly (readonly [year: number, high: number | null, low: number | null])[];
      /** 近い 10 年の、前後 7 日の気温の平均（年ごとの平均の平均。値の無い日が 1 日でもあれば null）。雨は出さない（雨の日だけの量の平均は、その時季の様子にならない）。 */
      recent: RecentMean | null;
    }
  | { kind: "none"; why: "station" | "noValue" | "history" | "dry" };

/** past：その日より前の日の値（日付 → 値。欠測・資料不足は null、表に行が無い日は undefined）。 */
export function sameSeasonOf(x: { station: string; date: string; item: SameSeasonItem; v: number | null; past: (date: string) => number | null | undefined }): SameSeasonClaim {
  if (!SAME_SEASON_STATIONS.includes(x.station)) return { kind: "none", why: "station" };
  if (x.v == null || !Number.isFinite(x.v)) return { kind: "none", why: "noValue" };
  const v = r1(x.v);
  const counts = (p: number) => x.item !== "rain" || meets(TH.rainDay, p);
  if (!counts(v)) return { kind: "none", why: "dry" };
  const thisYear = +x.date.slice(0, 4);
  const others: DayValue[] = [];
  const byYear: [number, number | null, number | null][] = [];
  const means: (number | undefined)[] = [];
  let missing = 0;
  let years = 0;
  const over = { high: 0, low: 0 };
  for (let y = SAME_SEASON_FROM; y <= thisYear; y++) {
    const mid = foldLeapDayYearsBack(x.date, thisYear - y);
    if (addDays(mid, -SAME_SEASON_HALF) < `${SAME_SEASON_FROM}-01-01`) continue; // 窓が表の始まりより前にかかる年は使わない
    const got: DayValue[] = [];
    for (let i = -SAME_SEASON_HALF; i <= SAME_SEASON_HALF; i++) {
      const d = addDays(mid, i);
      if (d >= x.date) break;
      const p = x.past(d);
      if (p === undefined) return { kind: "none", why: "history" };
      if (p === null) missing++;
      else if (counts(r1(p))) got.push([d, r1(p)]);
    }
    others.push(...got);
    if (y === thisYear) continue;
    years++;
    const vs = got.map(([, p]) => p);
    means.push(vs.length === 2 * SAME_SEASON_HALF + 1 ? vs.reduce((a, p) => a + p, 0) / vs.length : undefined); // 値の無い日が 1 日でもある年は、残りの日だけの平均になるので使わない（月の初めからの日数と同じ）
    byYear.push([y, vs.length ? Math.max(...vs) : null, vs.length ? Math.min(...vs) : null]);
    if (vs.some((p) => p > v)) over.high++;
    if (vs.some((p) => p < v)) over.low++;
  }
  const r = ranksOf(others.map(([, p]) => p), v);
  return { kind: "ok", station: x.station, date: x.date, item: x.item, v, n: others.length + 1, missing, years, high: { rank: r.high, years: over.high }, low: { rank: r.low, years: over.low }, same: r.same, top: topOf([...others, [x.date, v]]), byYear, recent: x.item === "rain" ? null : recentMeanOf(means, thisYear - 1) };
}
