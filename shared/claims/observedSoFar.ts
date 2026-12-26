// 状態：今日ここまでの観測の最高・最低と、予報の値に替えるか（2026-11-24 渡辺さん「観測を優先します」。行に重ねるのは src/data/observed.ts）。
// 観測が予報の最高以上（最低以下）になったら、それはもう起きた事実なので観測に替える。同じ値も観測の側（12/16、台帳 D23）。
import type { LiveExtremes } from "../liveExtremes";
import type { WeatherRow } from "../types";

/**
 * 観測に替えた項目：値と、その極値の時刻（n、1〜24）。upTo は気温を観測した最後の時刻（12/15 意味の鍵の再審査 K2-04・R05：
 * 極値の時刻と、どこまで観測したかは別。9 時に最高で 13 時まで観測なら、n は 9、upTo は 13）。
 */
export type Observed = Partial<Record<"max" | "min", Extreme>> & { upTo?: number; upToAt?: string };
/** at は気象庁のその時点の最高・最低が起きた時刻（"0:30"）。正時の値から取ったときは無い（n だけ）。 */
export type Extreme = { v: number; n: number; at?: string };

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

const CLOCK = /^(\d{2}):(\d{2})$/;
/** 画面の時刻（"00:30" → "0:30"）。 */
const shown = (at: string) => at.replace(/^0/, "");

/**
 * ここまでの観測の最高・最低：気象庁のその時点の値（latest.soFar）。無ければ正時の値（時間の行のうち予報でないもの）の極値。
 * 正時の値の方が外側にあれば（気象庁の値がまだ追いついていない）、正時の値を使う。latest の日が時間の行と違えば使わない。
 * 同じ時刻どうしの比べ（「14 時までの最高」と前の日の 14 時まで）はここを使わない：両側とも正時の値のまま。
 */
export function observedExtremes(hours: WeatherRow[], latest: Readonly<Record<string, unknown>> | null = null): Observed {
  const out: Observed = {};
  for (const r of hours) {
    if (r.type === "forecast") continue;
    const t = num(r.temp);
    if (t == null) continue;
    if (!out.max || t > out.max.v) out.max = { v: t, n: r.n };
    if (!out.min || t < out.min.v) out.min = { v: t, n: r.n };
    if (out.upTo == null || r.n > out.upTo) out.upTo = r.n;
  }
  const live = latest && out.upTo != null && hours.every((r) => r.date === latest.date) ? (latest.soFar as LiveExtremes | undefined) : undefined;
  if (!live) return out;
  for (const k of ["max", "min"] as const) {
    const x = live[k];
    const c = x && CLOCK.exec(x.at);
    if (!x || !c || num(x.v) == null) continue;
    if (k === "max" ? x.v < out.max!.v : x.v > out.min!.v) continue;
    out[k] = { v: x.v, n: Math.min(24, Math.max(1, Number(c[1]) + (c[2] === "00" ? 0 : 1))), at: shown(x.at) };
  }
  if ((out.max?.at || out.min?.at) && typeof latest!.observedAt === "string" && CLOCK.test(latest!.observedAt)) out.upToAt = shown(latest!.observedAt);
  return out;
}

/** ここまでの観測 seen と、そのうち予報に届いた（同じ値も含む）ので観測に替える項目 take。予報の値が無い項目も観測にする。 */
export function observedWins(row: WeatherRow, hours: WeatherRow[], latest: Readonly<Record<string, unknown>> | null = null): { seen: Observed; take: Observed } {
  const seen = observedExtremes(hours, latest);
  const max = num(row.max);
  const min = num(row.min);
  const take: Observed = {};
  if (seen.max && (max == null || seen.max.v >= max)) take.max = seen.max;
  if (seen.min && (min == null || seen.min.v <= min)) take.min = seen.min;
  return { seen, take };
}
