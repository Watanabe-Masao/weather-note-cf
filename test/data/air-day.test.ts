// 空気質の 1 日の値の正本（shared/airDay.ts、WPE M6 Phase 7 P1a：移すだけ）。
// 移す前の 4 つの式をここに写して、乱数で作った並び（欠け・NaN・Infinity・同点を混ぜる）で、移した後と同じ結果かを確かめる。
import { describe, expect, it } from "vitest";
import { airDayStats } from "../../shared/airDay";
import type { AirHour, MeasuredHour } from "../../shared/airQuality";
import { DAY_MIN_HOURS, dayValue } from "../../shared/airUsual";
import { dayStats } from "../../src/airBreakdown";
import { airDay, measuredMean } from "../../src/airSummary";

const finite = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
/** 移す前（#880 の main）の式。 */
const before = {
  airDay(hours: AirHour[]) {
    const pm = hours.filter((x) => finite(x.pm2_5));
    const dust = hours.filter((x) => finite(x.dust));
    const top = dust.reduce<AirHour | null>((a, x) => (a == null || x.dust! > a.dust! ? x : a), null);
    return { pmMean: pm.length ? pm.reduce((a, x) => a + x.pm2_5!, 0) / pm.length : null, pmHours: pm.length, dustMax: top ? { h: top.h, v: top.dust! } : null, dustHours: dust.length };
  },
  dayStats(values: (number | null)[]) {
    const v = values.filter(finite);
    return { n: v.length, mean: v.length ? v.reduce((a, x) => a + x, 0) / v.length : null, max: v.length ? Math.max(...v) : null };
  },
  measuredMean(hours: MeasuredHour[]) {
    const v = hours.map((x) => x.pm2_5).filter(finite);
    return v.length ? { mean: v.reduce((a, x) => a + x, 0) / v.length, n: v.length } : null;
  },
  dayValue(values: (number | null | undefined)[], how: "mean" | "max") {
    const v = values.filter((x): x is number => x != null && Number.isFinite(x));
    if (v.length < DAY_MIN_HOURS) return null;
    return how === "mean" ? v.reduce((a, b) => a + b, 0) / v.length : Math.max(...v);
  },
};

/** 種を固定した乱数（mulberry32）。 */
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const series = (r: () => number) => {
  const len = Math.floor(r() * 26); // 0〜25 時間
  return Array.from({ length: len }, () => {
    const u = r();
    // 欠け・NaN・Infinity・同点になりやすい整数・小数
    return u < 0.15 ? null : u < 0.18 ? Number.NaN : u < 0.2 ? Number.POSITIVE_INFINITY : u < 0.5 ? Math.floor(r() * 5) * 10 : Math.round(r() * 80 * 1000) / 1000;
  });
};

describe("空気質の 1 日の値（airDayStats）", () => {
  it("時間の数・平均・最大と、最大の位置（同点は並びの先）。要る時間に足りなければ平均・最大は無い（数は返す）", () => {
    expect(airDayStats([3, null, 5, 5, Number.NaN])).toEqual({ n: 3, mean: 13 / 3, max: 5, maxAt: 2 });
    expect(airDayStats([])).toEqual({ n: 0, mean: null, max: null, maxAt: -1 });
    expect(airDayStats([1, 2, 3], 4)).toEqual({ n: 3, mean: null, max: null, maxAt: -1 });
  });

  it("移すだけ：移す前の 4 つの式と、乱数の並び 2000 通りで同じ結果（種 20261209）", () => {
    const r = rng(20261209);
    let compared = 0;
    for (let k = 0; k < 2000; k++) {
      const pm = series(r);
      const dust = pm.map(() => series(r)[0] ?? null);
      const hours: AirHour[] = pm.map((v, i) => ({ h: (i * 7) % 24, pm2_5: v, pm10: null, dust: dust[i], aod: null }));
      const measured = pm.map((v, i) => ({ hour: i + 1, pm2_5: v }) as MeasuredHour);
      expect(airDay(hours)).toEqual(before.airDay(hours));
      expect(dayStats(pm)).toEqual(before.dayStats(pm));
      expect(measuredMean(measured)).toEqual(before.measuredMean(measured));
      expect(dayValue(pm, "mean")).toEqual(before.dayValue(pm, "mean"));
      expect(dayValue(pm, "max")).toEqual(before.dayValue(pm, "max"));
      compared += 5;
    }
    expect(compared).toBe(10000);
  });
});
