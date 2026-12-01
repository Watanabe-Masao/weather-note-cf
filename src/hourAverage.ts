// 手前の平均: for each hour, the mean over the days just before a day (not the day itself) — the
// target's own recent weeks, and the comparison day's. Days from today on are left out (only what
// was measured), so a forecast comparison day averages fewer days and says how many.

import { addDays } from "../shared/dates";
import { run } from "../shared/wpe/op";
import { hourMean, hourMedian } from "../shared/wpe/ops/hour";
import type { HourPoint } from "./dayDetail";

/** How far back: a week, two weeks, a month. Tapping the legend steps through them. */
export const AVERAGE_WINDOWS = [7, 14, 30] as const;
export type AverageWindow = (typeof AVERAGE_WINDOWS)[number];
export const WINDOW_LABEL: Record<AverageWindow, string> = { 7: "1週", 14: "2週", 30: "1か月" };

export const nextWindow = (w: AverageWindow): AverageWindow => AVERAGE_WINDOWS[(AVERAGE_WINDOWS.indexOf(w) + 1) % AVERAGE_WINDOWS.length];

/** The `count` days before `day`, nearest first, only those before `today` and from `first` on. */
export function daysBefore(day: string, count: number, today: string, first = "1977-01-01"): string[] {
  const out: string[] = [];
  for (let i = 1; i <= count; i++) {
    const d = addDays(day, -i);
    if (d < today && d >= first) out.push(d);
  }
  return out;
}

/**
 * The hour-by-hour mean of the days given. An hour is left empty unless at least half the days
 * (and at least 2) have a value there, so a few days do not stand for the whole span.
 */
export function meanByHour(days: HourPoint[][], expected: number): HourPoint[] {
  return byHour(days, expected, hourMean);
}

/**
 * The hour-by-hour median, for 視程 (2026-11-22 渡辺さん承認): its values stop at 20 km and a few hazy
 * days pull a mean down. Missing values are left out, as for the mean, and each hour keeps how many
 * days it was made from (`n`). A median of 20 still means "20 km or more" (the cap is not undone).
 */
export function medianByHour(days: HourPoint[][], expected: number): HourPoint[] {
  return byHour(days, expected, hourMedian);
}

/**
 * 計算は WPE の演算（shared/wpe/ops/hour.ts、Phase 1）：時刻ごとに「その時刻の、何日分かの値」の系列を作って走らせる。
 * 足りなければ（日数の半分・少なくとも2日に無い）値は空。n はその時刻に値のあった日の数。
 */
function byHour(days: HourPoint[][], expected: number, op: typeof hourMean | typeof hourMedian): HourPoint[] {
  return Array.from({ length: 24 }, (_, i) => {
    const points = days.map((d, k) => {
      const v = d[i]?.v;
      return { t: String(k), val: v != null && Number.isFinite(v) ? { v, unit: "", q: "normal" as const, src: "" } : { none: "absent" as const } };
    });
    const out = run(op, { key: "hour", unit: "", grain: "1h", points }, { expected });
    const n = points.filter((p) => "v" in p.val).length;
    return { hour: i + 1, v: "finding" in out ? (out.finding.claim.v as number) : null, forecast: false, n };
  });
}
