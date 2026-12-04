// 手前の平均: for each hour, the mean over the days just before a day (not the day itself) — the
// target's own recent weeks, and the comparison day's. Days from today on are left out (only what
// was measured), so a forecast comparison day averages fewer days and says how many.

import { addDays } from "../shared/dates";
import { fromClaim, intervalShape } from "../shared/wpe/censored";
import { run } from "../shared/wpe/op";
import { hourMean, hourMedian } from "../shared/wpe/ops/hour";
import { REF_SAME_HOUR, SAME_HOUR_WINDOWS } from "../shared/wpe/reference";
import { censorOf, varOf } from "../shared/wpe/vars";
import type { DetailMetricId, HourPoint } from "./dayDetail";

/** How far back: a week, two weeks, a month. Tapping the legend steps through them. The definition is the WPE
 *  reference ref.sameHourBefore (shared/wpe/reference.ts, V15-2-03): windows, the per-hour minimum, mean or median. */
export const AVERAGE_WINDOWS = SAME_HOUR_WINDOWS;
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

/** Mean or median for a metric, as the reference defines it (視程 is the median: its values stop at 20 km). */
export const byHourFor = (metric: DetailMetricId) => ((REF_SAME_HOUR.items[metric] ?? REF_SAME_HOUR.items["*"]).agg === "median" ? medianByHour : meanByHour);

/**
 * The hour-by-hour mean of the days given. An hour is left empty unless at least half the days
 * (and at least 2) have a value there, so a few days do not stand for the whole span.
 */
export function meanByHour(days: HourPoint[][], expected: number, metric: DetailMetricId): HourPoint[] {
  return byHour(days, expected, hourMean, metric);
}

/**
 * The hour-by-hour median, for 視程 (2026-11-22 渡辺さん承認): its values stop at 20 km and a few hazy
 * days pull a mean down. Missing values are left out, as for the mean, and each hour keeps how many
 * days it was made from (`n`). A median of 20 still means "20 km or more" (the cap is not undone).
 */
export function medianByHour(days: HourPoint[][], expected: number, metric: DetailMetricId): HourPoint[] {
  return byHour(days, expected, hourMedian, metric);
}

/**
 * 計算は WPE の演算（shared/wpe/ops/hour.ts、Phase 1）：時刻ごとに「その時刻の、何日分かの値」の系列を作って走らせる。
 * 系列は変数の登録（hour.<metric>）を持つ。打ち切りのある変数（視程の 20km）は、上限の値に bound を付けて渡す（ER-03）。
 * 足りなければ（日数の半分・少なくとも2日に無い）値は空。n はその時刻に値のあった日の数。
 * 答えが確定しない（「15以上」のように下の端だけ）ときは、下の端を v に、atLeast を付けて返す（グラフは下の端に点を置く）。
 */
function byHour(days: HourPoint[][], expected: number, op: typeof hourMean | typeof hourMedian, metric: DetailMetricId): HourPoint[] {
  const def = varOf(`hour.${metric}`);
  if (!def) throw new Error(`hour.${metric} が変数の登録に無い`);
  // 打ち切りは取得元の仕様（視程計の 20km、R2-01）。手前の平均は取得元をまたぐので、変数を出すどれかの取得元の物。
  const cut = censorOf(def.id);
  const cap = cut?.bound === "atLeast" ? cut.at : undefined;
  return Array.from({ length: 24 }, (_, i) => {
    const points = days.map((d, k) => {
      // 測った値だけ（REF_SAME_HOUR の決まり）：予報の時間と、予報から借りた値は、日数を数える前に外す（12/4 監査 A3）。
      // 資料不足（DS-10）の値も外す。要る日数（expected）は変えない（外部レビュー第8回 R8-05）。
      const p = d[i];
      if (p?.insufficient && p.v != null && !p.forecast && !p.lent) return { t: String(k), val: { none: "insufficient" as const } };
      const v = p && !p.forecast && !p.lent ? p.v : null;
      if (v == null || !Number.isFinite(v)) return { t: String(k), val: { none: "absent" as const } };
      return { t: String(k), val: { v, unit: def.unit, q: "normal" as const, src: "", ...(cap != null && v >= cap ? { bound: "atLeast" as const } : {}) } };
    });
    const out = run(op, { var: def.id, key: metric, unit: def.unit, grain: "1h", points }, { expected });
    const n = points.filter((p) => "v" in p.val).length;
    if (!("finding" in out)) return { hour: i + 1, v: null, forecast: false, n };
    const c = fromClaim(out.finding.claim);
    if (c.v != null) return { hour: i + 1, v: c.v, forecast: false, n };
    // 下の端だけ分かる（「以上」）：下の端を出し、atLeast を付ける。物理的な範囲の上の端（湿度の 100）があっても同じ。
    // 上の端だけ・分からないは空。
    const shape = intervalShape(c);
    const range = varOf(def.id)?.range;
    const lowOnly = c.lo && (!c.hi || (range?.max != null && c.hi.v === range.max));
    return lowOnly && (shape === "atLeast" || shape === "range") ? { hour: i + 1, v: c.lo!.v, forecast: false, n, atLeast: true } : { hour: i + 1, v: null, forecast: false, n };
  });
}
