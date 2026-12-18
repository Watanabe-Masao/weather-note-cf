// 月・年の概要の平均と合計を集計の公開入口へ（WPE M6 Phase 7 P5a：移すだけ）。
// 移す前（#889 の main）の statsOf の式をここに写して、乱数の月で、移した後の statsOf と同じ結果かを確かめる。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { run } from "../../shared/wpe/op";
import { standingStats } from "../../shared/wpe/ops/standing";
import { aggregateOf } from "../../shared/wpe/publicPeriod";
import { seriesOfDayRows } from "../../shared/wpe/series";
import type { WeatherStore } from "../../src/data/store";
import { statsOf } from "../../src/ui/MonthReview";

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sum = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) : null);
const KEYS = ["temp", "max", "min", "rain", "sun"] as const;
/** 移す前の statsOf の平均と合計（P5a-0 の 2 日の線を含む）。 */
const before = (rows: (WeatherRow | null)[]) => {
  const vals = (k: string) => rows.map((r) => (r?.quality?.[k] === "insufficient" ? null : (r?.[k] as number | null | undefined) ?? null)).filter((v): v is number => v != null);
  const pm = (xs: number[]) => (xs.length >= 2 ? mean(xs) : null);
  return { temp: pm(vals("temp")), max: pm(vals("max")), min: pm(vals("min")), rain: sum(vals("rain")), sun: sum(vals("sun")) };
};

describe("月・年の概要の平均と合計（集計の入口、P5a）", () => {
  it("移すだけ：移す前の式と、乱数の 2000 か月（種 20261209。1〜31 日、行の無い日・値の無い日・資料不足・部分・確定前、気象庁の表と直近の速報の混ざり）で同じ結果", () => {
    const r = rng(20261209);
    for (let k = 0; k < 2000; k++) {
      const n = 1 + Math.floor(r() * 31);
      const days = Array.from({ length: n }, (_, i) => `2026-10-${String(i + 1).padStart(2, "0")}`);
      const rows: Record<string, WeatherRow | null> = {};
      const kinds: Record<string, string> = {};
      for (const d of days) {
        kinds[d] = r() < 0.2 ? "variable" : "fixed";
        if (r() < 0.06) {
          rows[d] = null;
          continue;
        }
        const q: Record<string, string> = {};
        const o: Record<string, number | null> = {};
        for (const f of KEYS) {
          const u = r();
          o[f] = u < 0.05 ? null : f === "rain" ? Math.round(r() * 100) / 2 : f === "sun" ? Math.round(r() * 100) / 10 : Math.round((r() * 35 - 5) * 10) / 10;
          if (u > 0.95) q[f] = "insufficient";
          else if (u > 0.93) q[f] = "partial";
        }
        rows[d] = { date: d, n: +d.slice(8), type: "actual", provider: r() < 0.15 ? "JMA-recent" : "JMA", raw: {}, quality: q, ...o } as unknown as WeatherRow;
      }
      const store = { getDay: (_s: string, d: string) => ({ row: rows[d] ?? null, kind: kinds[d], fetchedAt: Date.parse("2026-11-05T00:00:00Z") }), getHours: () => ({ state: "empty", rows: [] }) } as unknown as WeatherStore;
      const s = statsOf(store, "47893", days);
      const want = before(days.map((d) => rows[d] ?? null));
      for (const f of KEYS) {
        const [a, b] = [s[f], want[f]];
        if (a == null || b == null) expect([k, f, a]).toEqual([k, f, b]);
        else expect(Math.abs(a - b), `${k} ${f}`).toBeLessThan(1e-9);
      }
    }
  });
});

describe("立ち位置（standing.stats@2）と月の集計（agg.mean@1）の丸めの違い（集計の契約 2-8、並べて境目を書く：P5a の前に固定）", () => {
  it("立ち位置は表示の桁（0.1℃）に丸めてから統計（DS-11）、月の集計は丸めない。同じ日の値でも平均が少し違う", () => {
    const days = ["2026-10-01", "2026-10-02", "2026-10-03"];
    const vals = [10.04, 10.04, 10.06];
    const aggDays = days.map((d, i) => ({ date: d, row: { date: d, n: i + 1, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: vals[i] } as unknown as WeatherRow, fixed: true, fetchedAt: Date.parse("2026-11-05T00:00:00Z") }));
    const month = aggregateOf("period.tempMean", "47893", aggDays, { from: days[0], to: "2026-10-04" });
    const monthMean = month.result && "finding" in month.result ? (month.result.finding.claim.v as number) : null;
    const { series } = seriesOfDayRows("day.temp", aggDays.map((d) => ({ date: d.date, row: d.row, fixed: true, fetchedAt: "2026-11-05T09:00" })), { from: days[0], to: "2026-10-04" });
    const st = run(standingStats, series, {} as never) as { finding?: { claim: { mean: number } } };
    expect(monthMean).toBeCloseTo((10.04 + 10.04 + 10.06) / 3, 9);
    expect(st.finding?.claim.mean).toBeCloseTo((10.0 + 10.0 + 10.1) / 3, 9);
    expect(Math.abs((monthMean ?? 0) - (st.finding?.claim.mean ?? 0))).toBeGreaterThan(0.01);
  });
});
