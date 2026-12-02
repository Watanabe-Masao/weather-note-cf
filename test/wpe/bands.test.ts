// 時間の区切りで系列を切る（WPE Phase 2・V15-2-02、shared/wpe/bands.ts）。
// 区切りの正本は shared/timeBands.ts。1時間の値の入れ方は hoursOf と同じ（n 時の値は n:00 で入れ、from < n×60 ≤ to）。
import { describe, expect, it } from "vitest";
import { hoursOf, SUN_DAY } from "../../shared/timeBands";
import { bandMismatch, bandOf, bandSeries, calendarDays, recentDays } from "../../shared/wpe/bands";
import { run } from "../../shared/wpe/op";
import { seriesFeatures } from "../../shared/wpe/ops/features";
import { runWetCool } from "../../shared/wpe/recipes";
import type { Series, Val } from "../../shared/wpe/types";

const KOCHI = "47893";
const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);
/** その日の 1〜24 時の系列（値は時刻の数）。 */
const day = (date: string, varId = "hour.rain", key = "rain", unit = "mm", f: (n: number) => number | null = (n) => n): Series => {
  const t0 = Date.parse(`${date}T00:00:00Z`);
  return {
    var: varId,
    key,
    unit,
    grain: "1h",
    where: KOCHI,
    origin: "obs",
    frame: { from: `${date}T00:00`, to: iso(t0 + 24 * H) },
    points: Array.from({ length: 24 }, (_, i) => {
      const v = f(i + 1);
      return { t: iso(t0 + (i + 1) * H), val: (v === null ? { none: "absent" } : { v, unit, q: "normal", src: "JMA" }) as Val };
    }),
  };
};
const hoursIn = (s: Series) => s.points.map((p) => (p.t.endsWith("T00:00") ? 24 : +p.t.slice(11, 13)));

describe("1日の中の区切りで切る（時刻基準）", () => {
  it("午前は 1〜12 時の値、午後は 13〜24 時の値（24時は次の日の 0:00）。合わせると一日がちょうど1回ずつ", () => {
    const s = day("2026-12-02");
    const am = bandSeries(s, "clock.half", "am", "2026-12-02", KOCHI)!;
    const pm = bandSeries(s, "clock.half", "pm", "2026-12-02", KOCHI)!;
    expect(hoursIn(am)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(hoursIn(pm)).toEqual(Array.from({ length: 12 }, (_, i) => i + 13));
    expect(am.frame).toEqual({ from: "2026-12-02T00:00", to: "2026-12-02T12:00" });
    expect(pm.frame).toEqual({ from: "2026-12-02T12:00", to: "2026-12-03T00:00" });
    expect(am.band).toMatchObject({ set: "clock.half", id: "am", basis: "clock", snapped: false, fromMin: 0, toMin: 720 });
  });

  it("気象庁の最高の範囲（9〜18時）は 10〜18 時の値、3時間ごとは timeBands の hoursOf と同じ時刻", () => {
    const s = day("2026-12-02");
    expect(hoursIn(bandSeries(s, "jma.max", "max", "2026-12-02", KOCHI)!)).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18]);
    for (const id of ["0-3", "3-6", "21-24"]) {
      const b = bandOf("clock.3h", id, "2026-12-02", KOCHI);
      expect(hoursIn(bandSeries(s, "clock.3h", id, "2026-12-02", KOCHI)!)).toEqual(hoursOf(b));
    }
  });

  it("切った系列で特徴量を出すと、結果に区切りの名前が残り、合計は区切りの中だけ", () => {
    const pm = bandSeries(day("2026-12-02"), "clock.half", "pm", "2026-12-02", KOCHI)!;
    const o = run(seriesFeatures, pm);
    if (!("finding" in o)) throw new Error("足りない");
    expect(o.finding.subject).toMatchObject({ band: "clock.half:pm" });
    expect(o.finding.claim.total).toBe(Array.from({ length: 12 }, (_, i) => i + 13).reduce((a, b) => a + b, 0));
    expect(o.finding.claim.frameFrom).toBe("2026-12-02T12:00");
  });
});

describe("太陽基準の区切りで切る", () => {
  it("朝（市民薄明〜南中高度の半分）：境目は1時間の境目と合わないので、入る時間の端に寄せ、そのことを残す", () => {
    const b = bandOf("sun.day", "morning", "2026-12-02", KOCHI);
    const cut = bandSeries(day("2026-12-02"), "sun.day", "morning", "2026-12-02", KOCHI)!;
    const hs = hoursOf(b);
    expect(hoursIn(cut)).toEqual(hs);
    expect(cut.band).toMatchObject({ basis: "sun", fromMin: b.from, toMin: b.to, snapped: true });
    expect(cut.frame).toEqual({ from: `2026-12-02T${String(hs[0] - 1).padStart(2, "0")}:00`, to: `2026-12-02T${String(hs[hs.length - 1]).padStart(2, "0")}:00` });
  });

  it("太陽の8区分は、すき間・重なりなく 1〜24 時を1回ずつ覆う（切った系列の値の数の和が 24）", () => {
    const s = day("2026-06-21");
    const ids = SUN_DAY.bands("2026-06-21", KOCHI).map((b) => b.id);
    const counts = ids.map((id) => bandSeries(s, "sun.day", id, "2026-06-21", KOCHI)?.points.length ?? 0);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(24);
  });

  it("1時間より短く、どの n:00 も入らない区切りは null（無理に1時間を入れない）", () => {
    // 明け方（天文薄明〜市民薄明）は1時間ほど。入る n:00 が無い日を探す
    const dates = Array.from({ length: 366 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
    const empty = dates.find((d) => !hoursOf(bandOf("sun.day", "predawn", d, KOCHI)).length);
    if (empty) expect(bandSeries(day(empty), "sun.day", "predawn", empty, KOCHI)).toBeNull();
    else expect(empty).toBeUndefined(); // そういう日が無いなら、それでよい（決まりの確かめは上の2つ）
  });
});

describe("日の範囲で切る（DS-11：この日を含む直近 N 日、暦の範囲）", () => {
  const daily: Series = {
    var: "day.max",
    key: "max",
    unit: "℃",
    grain: "1d",
    points: Array.from({ length: 40 }, (_, i) => ({ t: new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10), val: { v: i, unit: "℃", q: "normal", src: "JMA" } as Val })),
  };
  it("直近 7 日はこの日を含む7日。対象の期間は [始めの日, 次の日)", () => {
    const r = recentDays(daily, "2026-11-30", 7);
    expect(r.points.map((p) => p.t)).toEqual(["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30"]);
    expect(r.frame).toEqual({ from: "2026-11-24", to: "2026-12-01" });
  });
  it("暦の範囲（月）。逆の範囲・0 日・1時間の系列は断る", () => {
    expect(calendarDays(daily, "2026-12-01", "2026-12-31").points).toHaveLength(10);
    expect(() => calendarDays(daily, "2026-12-31", "2026-12-01")).toThrow(/逆/);
    expect(() => recentDays(daily, "2026-11-30", 0)).toThrow(/1 以上/);
    expect(() => recentDays(day("2026-12-02"), "2026-12-02", 7)).toThrow(/日の系列だけ/);
    expect(() => bandSeries(daily, "clock.half", "am", "2026-11-30", KOCHI)).toThrow(/1時間の系列だけ/);
  });
});

describe("基準を混ぜない（11/30 の決まり）", () => {
  it("時刻基準と太陽基準・違う区切り・切った物と切っていない物は、合わせられない", () => {
    const s = day("2026-12-02");
    const am = bandSeries(s, "clock.half", "am", "2026-12-02", KOCHI)!;
    const morning = bandSeries(s, "sun.day", "morning", "2026-12-02", KOCHI)!;
    const pm = bandSeries(s, "clock.half", "pm", "2026-12-02", KOCHI)!;
    expect(bandMismatch([am, am])).toBeNull();
    expect(bandMismatch([s, s])).toBeNull();
    expect(bandMismatch([am, morning])).toMatch(/時刻基準と太陽基準が混ざる/);
    expect(bandMismatch([am, pm])).toMatch(/区切りが違う/);
    expect(bandMismatch([am, s])).toMatch(/切った系列と切っていない系列/);
  });
  it("組み合わせ（recipe.wetCool）も、基準の混ざった材料を断る。同じ区切りなら通る", () => {
    const d = "2026-12-02";
    const rain = day(d);
    const temp = day(d, "hour.temp", "temp", "℃", () => 12);
    const hum = day(d, "hour.humidity", "humidity", "%", () => 70);
    const cut = (x: Series, set: string, id: string) => bandSeries(x, set, id, d, KOCHI)!;
    expect(() => runWetCool(cut(rain, "clock.half", "am"), cut(temp, "clock.half", "am"), cut(hum, "sun.day", "morning"))).toThrow(/対象の期間/);
    // 対象の期間が同じでも、区切りの基準が違えば断る（区切りの印だけを太陽基準にした物）
    const sunMark = { ...cut(hum, "clock.half", "am"), band: cut(hum, "sun.day", "morning").band };
    expect(() => runWetCool(cut(rain, "clock.half", "am"), cut(temp, "clock.half", "am"), sunMark)).toThrow(/時刻基準と太陽基準が混ざる/);
    expect(() => runWetCool(cut(rain, "clock.half", "am"), cut(temp, "clock.half", "am"), cut(hum, "clock.half", "am"))).not.toThrow();
  });
});
