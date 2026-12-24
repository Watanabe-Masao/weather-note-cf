// 空気質の 1 日の値の正本（shared/airDay.ts、WPE M6 Phase 7 P1a・P1b：移すだけ）。
// 移す前の 4 つの式をここに写して、乱数で作った並び（欠け・NaN・Infinity・同点を混ぜる）で、移した後と同じ結果かを確かめる。
import { describe, expect, it } from "vitest";
import { AIR_DAY_HOURS, airDayStats } from "../../shared/airDay";
import { addDays } from "../../shared/dates";
import { type AirDayRow, airDaysOf } from "../../worker/src/airForecast";
import type { AirHour, MeasuredHour } from "../../shared/airQuality";
import { DAY_MIN_HOURS, dayValue } from "../../shared/airUsual";
import { dayStats } from "../../src/airBreakdown";
import { airDay, measuredMean } from "../../src/airSummary";
import { measuredLabel } from "../support/airText";

const finite = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
/** 移す前（#880 の main）の式。黄砂の同点だけは P1c-2 で決めた形（早い時刻）に合わせた。 */
const before = {
  airDay(hours: AirHour[]) {
    const pm = hours.filter((x) => finite(x.pm2_5));
    const dust = hours.filter((x) => finite(x.dust));
    // 同点は早い時刻（P1c-2 で決めた形に合わせた。移す前は並びの先）
    const top = dust.reduce<AirHour | null>((a, x) => (a == null || x.dust! > a.dust! || (x.dust === a.dust && x.h < a.h) ? x : a), null);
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

describe("Worker の比較の空気の日ごとのまとめ（airDaysOf、P1b：関数に出して同じ正本を呼ぶ。移すだけ）", () => {
  type R = AirDayRow;
  /** 移す前（readAirDays の中）の式。 */
  const beforeDays = (past: R[], fc: R[], meas: Map<string, number[]>, from: string, to: string, today: string) => {
    const byDay = (rows: R[]) => {
      const out = new Map<string, R[]>();
      for (const r of rows) if (r.pm2_5 != null || r.dust != null) out.set(r.d, [...(out.get(r.d) ?? []), r]);
      return out;
    };
    const p = byDay(past);
    const f = byDay(fc);
    const days = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      let kind: "past" | "forecast" | "none" = "none";
      let rows: R[] = [];
      if (d < today && p.get(d)?.length) [kind, rows] = ["past", p.get(d)!];
      else if (f.get(d)?.length) [kind, rows] = ["forecast", f.get(d)!];
      const pm = rows.map((r) => r.pm2_5).filter((v): v is number => v != null);
      const dust = rows.filter((r) => r.dust != null);
      // 同点は早い時刻（P1c-2 で決めた形に合わせた）
      const top = dust.reduce<R | null>((a, r) => (a == null || r.dust! > a.dust! || (r.dust === a.dust && r.h < a.h) ? r : a), null);
      const mv = meas.get(d) ?? [];
      days.push({ date: d, kind, pmMean: pm.length ? pm.reduce((a, v) => a + v, 0) / pm.length : null, pmHours: pm.length, dustMax: top ? top.dust : null, dustMaxH: top ? top.h : null, dustHours: dust.length, measuredMean: mv.length ? mv.reduce((a, v) => a + v, 0) / mv.length : null, measuredHours: mv.length });
    }
    return days;
  };

  it("過ぎた日は終わった日の値、今日と先の日・終わった日の値がまだ無い日は予測、どちらも無ければ none（今の動きを固定）", () => {
    const row = (d: string, h: number, pm: number | null, dust: number | null = null): R => ({ d, h, pm2_5: pm, dust });
    const days = airDaysOf([row("2026-12-07", 1, 10, 5)], [row("2026-12-07", 1, 99), row("2026-12-08", 3, 20, 7), row("2026-12-09", 2, 30)], new Map([["2026-12-07", [8, 12]]]), "2026-12-06", "2026-12-09", "2026-12-09");
    expect(days.map((x) => [x.date, x.kind, x.pmMean, x.dustMaxH, x.measuredMean])).toEqual([
      ["2026-12-06", "none", null, null, null],
      ["2026-12-07", "past", 10, 1, 10],
      ["2026-12-08", "forecast", 20, 3, null],
      ["2026-12-09", "forecast", 30, null, null],
    ]);
  });

  it("移すだけ：移す前の式と、乱数の行 500 通りで同じ結果（種 20261209。D1 の値は数か null だけ：NaN・Infinity は SQLite・JSON から来ない）", () => {
    const r = rng(20261209);
    const val = () => (r() < 0.2 ? null : r() < 0.4 ? Math.floor(r() * 4) * 10 : Math.round(r() * 60 * 10) / 10);
    const ds = ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"];
    for (let k = 0; k < 500; k++) {
      const rows = () => Array.from({ length: Math.floor(r() * 40) }, () => ({ d: ds[Math.floor(r() * ds.length)], h: Math.floor(r() * 24), pm2_5: val(), dust: val() }));
      const meas = new Map(ds.filter(() => r() < 0.5).map((d) => [d, Array.from({ length: Math.floor(r() * 24) }, () => Math.round(r() * 50))]));
      const [past, fc] = [rows(), rows()];
      expect(airDaysOf(past, fc, meas, ds[0], ds[4], "2026-12-08")).toEqual(beforeDays(past, fc, meas, ds[0], ds[4], "2026-12-08"));
    }
  });
});

describe("空気質の 1 日の値の要る時間と、実測のラベル（P1c-2、集計の契約 Q5）", () => {
  it("用途ごとの要る時間：実測は終わった日で 20 時間、CAMS は 24 時間、ふだんの物差しは 20 時間", () => {
    expect(AIR_DAY_HOURS).toEqual({ measuredDone: 20, cams: 24, usual: 20 });
    expect(DAY_MIN_HOURS).toBe(AIR_DAY_HOURS.usual);
  });
  it("実測の PM2.5：終わった日で 20 時間以上なら日平均（24 時間に満たなければ時間の数を添える）。今日と 20 時間に満たない日は N 時間の平均", () => {
    expect(measuredLabel({ n: 24 }, true)).toBe("実測 PM2.5 日平均");
    expect(measuredLabel({ n: 21 }, true)).toBe("実測 PM2.5 日平均（21時間）");
    expect(measuredLabel({ n: 19 }, true)).toBe("実測 PM2.5 19時間の平均");
    expect(measuredLabel({ n: 21 }, false)).toBe("実測 PM2.5 21時間の平均");
    expect(measuredLabel(null, true)).toBe("実測 PM2.5 日平均");
  });
  it("最大の同点：時刻を渡せば早い時刻、渡さなければ並びの先", () => {
    expect(airDayStats([5, 7, 7], 0, [3, 9, 1]).maxAt).toBe(2);
    expect(airDayStats([5, 7, 7]).maxAt).toBe(1);
  });
});
