// 状態：今日ここまでの観測の最高・最低と、予報の値に替えるか（2026-11-24 渡辺さん「観測を優先します」。行に重ねるのは src/data/observed.ts）。
// 観測が予報の最高以上（最低以下）になったら、それはもう起きた事実なので観測に替える。同じ値も観測の側（12/16、台帳 D23）。
import type { WeatherRow } from "../types";

/**
 * 観測に替えた項目：値と、その極値の時刻（n、1〜24）。upTo は気温を観測した最後の時刻（12/15 意味の鍵の再審査 K2-04・R05：
 * 極値の時刻と、どこまで観測したかは別。9 時に最高で 13 時まで観測なら、n は 9、upTo は 13）。
 */
export type Observed = Partial<Record<"max" | "min", { v: number; n: number }>> & { upTo?: number };

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** ここまでの観測の最高・最低（時間の行のうち予報でないもの）。 */
export function observedExtremes(hours: WeatherRow[]): Observed {
  const out: Observed = {};
  for (const r of hours) {
    if (r.type === "forecast") continue;
    const t = num(r.temp);
    if (t == null) continue;
    if (!out.max || t > out.max.v) out.max = { v: t, n: r.n };
    if (!out.min || t < out.min.v) out.min = { v: t, n: r.n };
    if (out.upTo == null || r.n > out.upTo) out.upTo = r.n;
  }
  return out;
}

/** ここまでの観測 seen と、そのうち予報に届いた（同じ値も含む）ので観測に替える項目 take。予報の値が無い項目も観測にする。 */
export function observedWins(row: WeatherRow, hours: WeatherRow[]): { seen: Observed; take: Observed } {
  const seen = observedExtremes(hours);
  const max = num(row.max);
  const min = num(row.min);
  const take: Observed = {};
  if (seen.max && (max == null || seen.max.v >= max)) take.max = seen.max;
  if (seen.min && (min == null || seen.min.v <= min)) take.min = seen.min;
  return { seen, take };
}
