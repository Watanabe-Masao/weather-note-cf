// 主張：その日の雨は、最近 5 年の前後 30 日の中でどのあたりか（道B 季節の物差し 順2、12/26）。画面にはつながない（毎日の記事の材料が使う）。
// 雨は降らない日の方が多く、全部の日を混ぜると真ん中がどの時季も 0mm になるので、2 つに分ける：
//   - 雨の日（TH.rainDay、1mm 以上）がどれくらいあるか（wet ÷ days）。どの日にも言える。
//   - 雨の日の中での量の位置。その日が雨の日のときだけ。1mm に届かない日は位置を言わない（amount が null）。
// 相手：最近 5 年の同じ月日の前後 30 日（shared/rainRange.ts。冬は雨の日が少なく、気温と同じ前後 15 日では 5 年で 18 日ほどしか集まらない）。
// 決まり：
//   - 最高・最低気温の段（shared/usual.ts）の言葉は使わない。降ること自体がいつものことだと読めてしまうため。
//   - 境目ちょうどの量は内側（真ん中の側）に入れる。
//   - 表の期間の中の日は、自分や後の日が表に混ざっているので言わない。
//   - 季節としては 5 回分しか無い。まれさ・異常・大雨の危なさの判定ではない。
import { RAIN_RANGE, type RainBand } from "../rainRange";
import { meets, TH } from "../weatherThresholds";
import { r1 } from "../wpe/ops/standing";
import { type RecentRank, recentRankOf } from "./recentRank";
import { shareStateOf } from "./share";

/** 同じ月日の前後の日数（shared/rainRange.ts の作り方と同じ）。 */
export const RAIN_RANGE_HALF = 30;

/** 雨の日の中の位置：少ない方の 4 分の 1・真ん中の半分・多い方の 4 分の 1・そのうち多い方の 1 割。 */
export type RainStep = "less" | "middle" | "more" | "most";
export type RainRangeClaim =
  | {
      kind: "ok";
      station: string;
      date: string;
      v: number;
      /** 表の期間。 */
      from: string;
      to: string;
      /** この時季の日数と、そのうちの雨の日。 */
      days: number;
      wet: number;
      /** 「およそ k 日に 1 日」の k。割合が大きい時季（SHARE_LINE より上）は null で、日数のまま言う。 */
      every: number | null;
      /** 雨の日の中の量の位置。1mm に届かない日は null。over は、表のどの日より多いか。 */
      amount: { step: RainStep; middle: readonly [number, number]; most: number; over: boolean } | null;
      /** 雨の日の中で何番目か（多い方だけを言う。少ない方は 1mm ちょうどの日が多く、順位に意味が無い）。1mm に届かない日は null。 */
      rank: RecentRank | null;
    }
  | { kind: "none"; why: "station" | "noValue" | "inTable" };

const slotOf = (date: string): number => (Date.UTC(2024, +date.slice(5, 7) - 1, +date.slice(8, 10)) - Date.UTC(2024, 0, 1)) / 86_400_000;
const stepOf = (v: number, [, , q25, , q75, q90]: RainBand): RainStep => (v > q90 ? "most" : v > q75 ? "more" : v < q25 ? "less" : "middle");

/** v はその日の降水量（mm。観測が終わった日の値）。 */
export function rainRangeOf(x: { station: string; date: string; v: number | null }): RainRangeClaim {
  const t = RAIN_RANGE.find((r) => r.station === x.station);
  if (!t) return { kind: "none", why: "station" };
  if (x.v == null || !Number.isFinite(x.v)) return { kind: "none", why: "noValue" };
  if (x.date <= t.to) return { kind: "none", why: "inTable" };
  const v = r1(x.v);
  const band = t.p[slotOf(x.date)]!;
  const [days, wet, q25, , q75, q90, max] = band;
  // 「○日に1日」と言ってよいかと、その数は、割合の正本（./share.ts）が決める
  const share = shareStateOf({ meaning: "period.rainDays", where: x.station, from: t.from, to: t.to, count: { n: wet, unknownDays: 0, expected: days, used: days }, provisional: [] }).now;
  return {
    kind: "ok",
    station: x.station,
    date: x.date,
    v,
    from: t.from,
    to: t.to,
    days,
    wet,
    every: share.rate === "rare" ? share.every!.k : null,
    amount: meets(TH.rainDay, v) ? { step: stepOf(v, band), middle: [q25, q75], most: q90, over: v > max } : null,
    rank: meets(TH.rainDay, v) ? recentRankOf({ station: x.station, date: x.date, item: "rain", v, half: RAIN_RANGE_HALF, keep: (r) => meets(TH.rainDay, r) }) : null,
  };
}
