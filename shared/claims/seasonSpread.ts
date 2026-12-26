// 主張：その日の寒暖差・日照・空気の湿りは、最近 5 年のこの時季の中でどのあたりか（道B 季節の物差し 順2、12/26 渡辺さん「案の形で3つとも作る」）。
// 画面にはつながない（毎日の記事の材料が使う）。
// 相手：最近 5 年の同じ月日の前後 15 日（shared/seasonSpread.ts）。雨は雨の日が少ないので別の型（./rainRange.ts）。
// 決まり：
//   - 最高・最低気温の段（shared/usual.ts）の言葉は使わない。必ず「最近5年のこの時季の中では」と付ける。
//   - 湿りは、湿度でなく露点の一日の平均で言う（湿度は気温が上がるだけで下がる）。
//   - 日照が 0 時間の日は、位置でなく「0 時間の日がどれくらいあるか」で言う（梅雨のころは 4 日に 1 日が 0 時間で、位置では珍しさが伝わらない）。
//   - 境目ちょうどの値は内側（真ん中の側）に入れる。
//   - 表の期間の中の日は、自分や後の日が表に混ざっているので言わない。
//   - 季節としては 5 回分しか無い。まれさ・異常の判定ではなく、わけ（雲・雨）も言わない。
import { SEASON_SPREAD, type SpreadItem } from "../seasonSpread";
import { r1 } from "../wpe/ops/standing";
import { type RecentRank, recentRankOf } from "./recentRank";
import { shareStateOf } from "./share";

/** 同じ月日の前後の日数（shared/seasonSpread.ts の作り方と同じ）。 */
export const SPREAD_HALF = 15;

/** 位置：下の 1 割・下の 4 分の 1・真ん中の半分・上の 4 分の 1・上の 1 割。 */
export type SpreadStep = "lowest" | "low" | "middle" | "high" | "highest";
export type SeasonSpreadClaim =
  | {
      kind: "ok";
      station: string;
      date: string;
      item: SpreadItem;
      v: number;
      /** 表の期間と、この時季の日数。 */
      from: string;
      to: string;
      days: number;
      /** 位置。日照が 0 時間の日は null（zero で言う）。 */
      place: { step: SpreadStep; middle: readonly [number, number]; /** 8 割の日が入る幅（両端の 1 割ずつを除く）。 */ eight: readonly [number, number]; /** 表のいちばん小さい値と大きい値。 */ ends: readonly [number, number]; /** 表のどの日より小さい（大きい）か。 */ beyond: boolean } | null;
      /** 日照が 0 時間の日だけ：この時季の 0 時間の日数と、「およそ k 日に 1 日」の k（言えなければ null）。 */
      zero: { n: number; every: number | null } | null;
      /** 何番目か。日照が 0 時間の日は null（同じ 0 の日が並ぶので、順位では言わない）。 */
      rank: RecentRank | null;
    }
  | { kind: "none"; why: "station" | "noValue" | "inTable" };

const slotOf = (date: string): number => (Date.UTC(2024, +date.slice(5, 7) - 1, +date.slice(8, 10)) - Date.UTC(2024, 0, 1)) / 86_400_000;

/** 露点の一日の平均（℃）。24 時間そろわなければ null。0.1℃ の刻みの整数で足す（小数の誤差で、ちょうど半分の丸めが変わらないように）。 */
export function dewMeanOf(dew: readonly (number | null | undefined)[]): number | null {
  const v = dew.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return dew.length === 24 && v.length === 24 ? r1(v.reduce((a, b) => a + r1(b * 10), 0) / 240) : null;
}

/** v：寒暖差（claims/dayRange.ts の dayRangeOf）・日照時間・露点の一日の平均（dewMeanOf）。観測が終わった日の値だけを渡す。 */
export function seasonSpreadOf(x: { station: string; date: string; item: SpreadItem; v: number | null }): SeasonSpreadClaim {
  const t = SEASON_SPREAD.find((s) => s.station === x.station);
  if (!t) return { kind: "none", why: "station" };
  if (x.v == null || !Number.isFinite(x.v)) return { kind: "none", why: "noValue" };
  if (x.date <= t.to) return { kind: "none", why: "inTable" };
  const v = r1(x.v);
  const [days, zeros, min, q10, q25, q75, q90, max] = t.p[x.item][slotOf(x.date)]!;
  const head = { kind: "ok" as const, station: x.station, date: x.date, item: x.item, v, from: t.from, to: t.to, days };
  if (x.item === "sun" && v === 0) {
    const share = shareStateOf({ meaning: "sun.zero", where: x.station, from: t.from, to: t.to, count: { n: zeros, unknownDays: 0, expected: days, used: days }, provisional: [] }).now;
    return { ...head, place: null, zero: { n: zeros, every: share.rate === "rare" ? share.every!.k : null }, rank: null };
  }
  const step: SpreadStep = v < q10 ? "lowest" : v < q25 ? "low" : v > q90 ? "highest" : v > q75 ? "high" : "middle";
  return { ...head, place: { step, middle: [q25, q75], eight: [q10, q90], ends: [min, max], beyond: v < min || v > max }, zero: null, rank: recentRankOf({ station: x.station, date: x.date, item: x.item, v, half: SPREAD_HALF }) };
}
