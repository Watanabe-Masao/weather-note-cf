// 1978 年からの順位の札の中身（12/28 渡辺さん「3つとも作る」、見本は「昨日の 26.7℃ は…1978 年からいちばん高い」）：昨日の最高・最低・雨の量が、1978 年からの前後 7 日の中で何番目か。
// 数え方は sameSeason.ts のまま。何番目までを札に出すかは重さの線（shared/weight/sinceRank.ts）が決め、ここでは引かない。
// 決まり：
//   - 話すのは締まった昨日。比べた月日は、いつも日付で言う（「この時季」は前後 15 日だけの呼び名：12/26 渡辺さん）。
//   - 最高・最低は、高い側と低い側のうち、順位が上の側を言う。同じなら高い側。雨は、雨の日（1 mm 以上）の中の多い側だけ。
//   - 図は年ごとのいちばん高い（低い・多い）値。順位は日で数えるので、1 つの年に何日もあると、上にある点の数は順位より少ない。だから、上の年の数を一緒に返す。
//     今年は、昨日より前の日のいちばん高い値を点にする（今年の前の日が上にあるときに、図と順位が食い違って見えないように）。
import { foldLeapDayYearsBack } from "../calendar";
import { addDays } from "../dates";
import type { Day, PastDay, StationId } from "../facts";
import type { PlotPoint } from "../plotted";
import { meets, TH } from "../weatherThresholds";
import { r1 } from "../wpe/ops/standing";
import { SAME_SEASON_HALF, type SameSeasonItem, sameSeasonOf } from "./sameSeason";

export interface SinceRankSay {
  item: SameSeasonItem;
  side: "high" | "low";
  v: number;
  rank: number;
  /** いちばんか、それより下か。 */
  place: "top" | "below";
  /** 同じ値の日がほかにあるか。 */
  tie: "alone" | "tied";
  /** 比べた月日の始まりと終わり。 */
  from: string;
  to: string;
  /** もっと高い（低い・多い）日があった年の数（今年も数える）。 */
  years: number;
  /** 雨で、比べた月日に雨の日が無く、点の無い年の数。ほかは 0。 */
  dry: number;
  gap: "none" | "dry";
  /** 相手の日のうち、値の無い日の数。 */
  missing: number;
  /** 根拠の行に添える印：無し・値の無い日がある・昨日が速報・両方。 */
  note: "none" | "missing" | "quick" | "both";
}
export interface SinceRankCard {
  say: SinceRankSay;
  points: PlotPoint[];
}

export function sinceRankCardOf(today: Day, station: StationId, past: readonly PastDay[], item: SameSeasonItem): SinceRankCard | null {
  const date = addDays(today, -1);
  const byDate = new Map(past.map((d) => [d.date, d]));
  const yesterday = byDate.get(date);
  if (!yesterday) return null;
  const c = sameSeasonOf({ station, date, item, v: yesterday[item], past: (d) => byDate.get(d)?.[item] });
  if (c.kind !== "ok") return null;
  const side = item === "rain" || c.high.rank <= c.low.rank ? "high" : "low";
  const { rank, years } = c[side];
  const beats = (a: number, b: number) => (side === "high" ? a > b : a < b);
  const [from, to] = [addDays(date, -SAME_SEASON_HALF), addDays(date, SAME_SEASON_HALF)];
  const thisYear = +date.slice(0, 4);
  const points: PlotPoint[] = c.byYear.flatMap(([y, high, low]) => {
    const v = side === "high" ? high : low;
    return v === null ? [] : [{ date: foldLeapDayYearsBack(date, thisYear - y), v, how: "observed" as const }];
  });
  // 今年の、昨日より前の日（雨は雨の日だけ。sameSeason.ts と同じ数え方）
  const before = past.filter((d) => d.date >= from && d.date < date).flatMap((d) => {
    const v = d[item];
    return v === null || (item === "rain" && !meets(TH.rainDay, r1(v))) ? [] : [{ date: d.date, v: r1(v) }];
  });
  const best = before.reduce<{ date: string; v: number } | null>((a, b) => (a === null || beats(b.v, a.v) ? b : a), null);
  const above = best !== null && beats(best.v, c.v);
  const dry = c.byYear.filter(([, high]) => high === null).length;
  const quick = yesterday.from === "quick";
  return {
    say: {
      item,
      side,
      v: c.v,
      rank,
      place: rank === 1 ? "top" : "below",
      tie: c.same ? "tied" : "alone",
      from,
      to,
      years: years + (above ? 1 : 0),
      dry,
      gap: dry ? "dry" : "none",
      missing: c.missing,
      note: c.missing ? (quick ? "both" : "missing") : quick ? "quick" : "none",
    },
    points: [...points, ...(best === null ? [] : [{ ...best, how: "observed" as const }]), { date, v: c.v, how: "observed" }],
  };
}
