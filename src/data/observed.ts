// 今日の最高・最低は観測を優先する（2026-11-24 渡辺さん「観測を優先します」）。
//
// 今日の行は予報（気象庁の値が重なった行、src/data/official.ts）。でも、ここまでの観測（アメダス）が
// 予報の最高より高く（最低より低く）なったら、それはもう起きた事実：日の最高（最低）はその観測の値にする。
// 替えるかどうかは状態の側（shared/claims/observedSoFar.ts）が決め、ここは決まった値を行に重ねるだけ。
// 予報の値を足したり平均したりはしない（混ぜない）：どちらか一方をそのまま使い、使った方を出どころに残す。
//   - observed：観測に替えた項目と、その時刻（ⓘ の出典と札に使う、src/sourceTag.ts）
//   - jmaSources：替えた項目は気象庁の出どころから外す（気象庁の値ではなくなったので）
// 雨と日照はたまる量なので、ここまでの観測とこのあとの予報の和にする（2026-12-25 渡辺さん、shared/daySplit.ts）。日の予報は出した時点の
// 1 日分で、もう降った分と合わない。分けた 2 つは split に残し、画面は「◯時まで」と「このあと」を分けて言う。
// 日の記録には保存しない（getDay が今日に重ねるだけ）。過ぎた日は観測の行そのものなので要らない。
import { observedWins } from "../../shared/claims/observedSoFar";
import { splitHours, type SplitItem, splitTotal } from "../../shared/daySplit";
import type { WeatherRow } from "../../shared/types";
import type { JmaSources } from "./official";

const SUMS: readonly SplitItem[] = ["rain", "sun"];

/** 今日の予報の行に、予報に届いた観測（同じ値も含む）と、雨・日照の「ここまで＋このあと」を重ねる。替えるものが無ければ同じ行。 */
export function overlayObserved(row: WeatherRow | null, hours: WeatherRow[], latest: WeatherRow | null = null): WeatherRow | null {
  if (!row || row.type !== "forecast" || !hours.length) return row;
  const { seen, take } = observedWins(row, hours, latest);
  const sums = SUMS.flatMap((k) => {
    const s = splitHours(hours, k, latest);
    return s ? [[k, s] as const] : [];
  });
  if (!take.max && !take.min && !sums.length) return row;
  const out: WeatherRow = { ...row, raw: { ...row.raw }, quality: { ...row.quality }, origin: { ...((row.origin as object) ?? {}) } };
  const origin = out.origin as Record<string, string>;
  const sources = row.jmaSources && typeof row.jmaSources === "object" ? { ...(row.jmaSources as JmaSources) } : null;
  for (const field of ["max", "min"] as const) {
    const o = take[field];
    if (!o) continue;
    out[field] = o.v;
    out.raw[field] = String(o.v);
    out.quality[field] = "normal";
    origin[field] = "observed";
    if (sources) delete sources[field];
  }
  if (sources) out.jmaSources = sources;
  for (const [k, s] of sums) {
    out[k] = splitTotal(s, k);
    out.raw[k] = String(out[k]);
    out.quality[k] = "normal";
    origin[k] = "observed+forecast";
  }
  if (sums.length) out.split = Object.fromEntries(sums);
  if (!take.max && !take.min) return out;
  out.observed = { ...take, ...(seen.upTo != null ? { upTo: seen.upTo } : {}), ...(seen.upToAt ? { upToAt: seen.upToAt } : {}) };
  return out;
}
