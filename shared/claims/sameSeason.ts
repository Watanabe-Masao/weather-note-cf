// 主張：その日の最高・最低は、1978 年からの同じ時季で何番目か（道B 季節の物差し 順1、12/26）。画面にはつながない（毎日の記事の材料が使う）。
// 相手：1978 年からの各年の、同じ月日の前後 SAME_SEASON_HALF 日と、その年のその日より前の SAME_SEASON_HALF 日。後の日は読まない。
// 決まり（何が壊れるか、から）：
//   - 「この時季としては高め」（shared/usual.ts、最近 5 年の幅）とは別の物差し。言うときは必ず「1978年からの」を付け、「ふつう」の段と混ぜない。
//   - 「12月として観測史上○位」（scripts/lookback-records.mjs、1886 年からの同じ月）とも別。
//   - 日の順位だけでは、1 つの年に続いたのか何年もあったのかが分からないので、もっと高い（低い）日のあった年の数を一緒に返す。
//   - 値の無い日（欠測・資料不足）は数えずに日数を返す（順位は、その日数だけ下がるかもしれない）。表に行そのものが無ければ、何番目とも言わない。
//   - 近ごろの年は昔より暖かいので、高い側の順位は出やすい。まれさ・異常の判定ではない。
import { foldLeapDayYearsBack } from "../calendar";
import { addDays } from "../dates";
import { ranksOf, r1 } from "../wpe/ops/standing";

export const SAME_SEASON_HALF = 7;
/** 日ごとの記録の表の始まり（worker/src/dailyHistory.ts HISTORY_FIRST_MONTH。1977 年は観測所の移転の年なので使わない）。 */
export const SAME_SEASON_FROM = 1978;
/** 何番目と言う線（これより下は言わない）。 */
export const SAME_SEASON_TOP = 10;
/** 1978 年からの表がある地点。 */
export const SAME_SEASON_STATIONS: readonly string[] = ["47893"];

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
      item: "max" | "min";
      v: number;
      /** 数えた日（この日を含む）と、値の無い日。 */
      n: number;
      missing: number;
      /** 相手にしたこれまでの年の数。 */
      years: number;
      high: SameSeasonSide;
      low: SameSeasonSide;
      /** この日のほかに、同じ値の日の数。 */
      same: number;
    }
  | { kind: "none"; why: "station" | "noValue" | "history" };

/** past：その日より前の日の値（日付 → 値。欠測・資料不足は null、表に行が無い日は undefined）。 */
export function sameSeasonOf(x: { station: string; date: string; item: "max" | "min"; v: number | null; past: (date: string) => number | null | undefined }): SameSeasonClaim {
  if (!SAME_SEASON_STATIONS.includes(x.station)) return { kind: "none", why: "station" };
  if (x.v == null || !Number.isFinite(x.v)) return { kind: "none", why: "noValue" };
  const v = r1(x.v);
  const thisYear = +x.date.slice(0, 4);
  const others: number[] = [];
  let missing = 0;
  let years = 0;
  const over = { high: 0, low: 0 };
  for (let y = SAME_SEASON_FROM; y <= thisYear; y++) {
    const mid = foldLeapDayYearsBack(x.date, thisYear - y);
    if (addDays(mid, -SAME_SEASON_HALF) < `${SAME_SEASON_FROM}-01-01`) continue; // 窓が表の始まりより前にかかる年は使わない
    const got: number[] = [];
    for (let i = -SAME_SEASON_HALF; i <= SAME_SEASON_HALF; i++) {
      const d = addDays(mid, i);
      if (d >= x.date) break;
      const p = x.past(d);
      if (p === undefined) return { kind: "none", why: "history" };
      if (p === null) missing++;
      else got.push(r1(p));
    }
    others.push(...got);
    if (y === thisYear) continue;
    years++;
    if (got.some((p) => p > v)) over.high++;
    if (got.some((p) => p < v)) over.low++;
  }
  const r = ranksOf(others, v);
  return { kind: "ok", station: x.station, date: x.date, item: x.item, v, n: others.length + 1, missing, years, high: { rank: r.high, years: over.high }, low: { rank: r.low, years: over.low }, same: r.same };
}
