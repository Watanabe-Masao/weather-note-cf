// 季節の歩み（shared/seasonWalk.ts）：季節の区切り・2/29 の枠・箱と組の数え方。
import { describe, expect, it } from "vitest";
import { dateIn, pairGap, runningGap, type SeasonDay, seasonGrid, seasonOf, yearStats } from "../../shared/seasonWalk";

// 物差しは「ふつう」の形（shared/usual.ts）：中心 n、ふつう ±2・やや ±3.5・高め低め ±5（試験のための数）。
const S = (n: number) => ({ key: "max" as const, date: "2024-12-01", mid: n, usual: [n - 2, n + 2] as const, slight: [n - 3.5, n + 3.5] as const, high: [n - 5, n + 5] as const, period: "試験" });
const d = (md: string, v: number | null, n = 10, ins?: boolean): SeasonDay => ({ md, v, s: S(n), ins });

describe("季節の区切り（気象庁）", () => {
  it("12〜2月は冬で、始まりの年は 12 月の年", () => {
    expect(seasonOf("2026-12-11")).toEqual({ name: "冬", startYear: 2026, startMonth: 12 });
    expect(seasonOf("2027-02-28")).toEqual({ name: "冬", startYear: 2026, startMonth: 12 });
    expect(seasonOf("2026-03-01").name).toBe("春");
    expect(seasonOf("2026-08-31").name).toBe("夏");
    expect(seasonOf("2026-11-30").name).toBe("秋");
  });
  it("冬の並びは 2/29 の枠を入れて 91 日。無い年の 2/29 は null", () => {
    const g = seasonGrid(12);
    expect(g.length).toBe(91);
    expect(g).toContain("02-29");
    expect(dateIn(2026, 12, "02-29")).toBeNull();
    expect(dateIn(2027, 12, "02-29")).toBe("2028-02-29");
    expect(dateIn(2026, 12, "12-01")).toBe("2026-12-01");
    expect(dateIn(2026, 12, "01-15")).toBe("2027-01-15");
    expect(seasonGrid(3).length).toBe(92);
  });
});

describe("年ごとの数（箱）と 2 つの年の差（組）", () => {
  it("値のある日だけで数え、資料不足は外す。段はふつうの物差し（中心からの差を数える）", () => {
    const s = yearStats([d("12-01", 11), d("12-02", 13), d("12-03", null), d("12-04", 7), d("12-05", 30, 10, true)]);
    expect(s.days).toBe(3);
    expect(s.normal).toBe(1); // +1
    expect(s.high).toBe(1); // +3
    expect(s.low).toBe(1); // −3
    expect(s.gap).toBeCloseTo((1 + 3 - 3) / 3);
  });
  it("差は両方に値のある同じ月日だけ", () => {
    const a = [d("12-01", 12), d("12-02", 14), d("12-03", 9)];
    const b = [d("12-01", 10), d("12-02", null), d("12-03", 10)];
    expect(pairGap(a, b)).toEqual({ gap: (2 - 1) / 2, days: 2 });
    expect(pairGap(a, [d("12-01", null)])).toEqual({ gap: null, days: 0 });
  });
  it("値が 1 日も無ければ平均は null（0 と言わない）", () => {
    expect(yearStats([d("12-01", null)])).toEqual({ gap: null, normal: 0, high: 0, low: 0, days: 0 });
  });
  it("通算のずれは 3 日そろうまで出さない", () => {
    expect(runningGap([d("12-01", 11), d("12-02", 13), d("12-03", 12), d("12-04", null)])).toEqual([null, null, 2, 2]);
  });
});
