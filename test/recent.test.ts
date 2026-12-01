// ここ5年（shared/recent.ts、ui-11・Q21〜Q23）：過去5年の同じ日々の加重平均と、5年の幅の言葉。
import { describe, expect, it } from "vitest";
import { recentLean, recentOf, recentPlace, yearsBack } from "../shared/recent";

describe("ここ5年", () => {
  it("k 年前の同じ月日。2/29 は、うるう年でなければ 2/28", () => {
    expect(yearsBack("2026-11-10", 1)).toBe("2025-11-10");
    expect(yearsBack("2024-02-29", 1)).toBe("2023-02-28");
    expect(yearsBack("2024-02-29", 4)).toBe("2020-02-29");
  });
  it("重みは去年 5・2年前 4・3年前 3・4年前 2・5年前 1", () => {
    const r = recentOf([10, 20, 30, 40, 50])!;
    expect(r.v).toBeCloseTo((5 * 10 + 4 * 20 + 3 * 30 + 2 * 40 + 1 * 50) / 15);
    expect([r.lo, r.hi]).toEqual([10, 50]);
  });
  it("そろわない年は外して割り直す。3年に満たなければ出さない", () => {
    const r = recentOf([10, null, 30, null, 50])!;
    expect(r.v).toBeCloseTo((5 * 10 + 3 * 30 + 1 * 50) / 9);
    expect(r.years.map((y) => y.k)).toEqual([1, 3, 5]);
    expect(recentOf([10, null, null, null, 50])).toBeNull();
  });
  it("言葉は5年の幅：端ちょうどは中、外は「どの年より」", () => {
    expect([recentPlace(10, { lo: 10, hi: 12 }), recentPlace(12.1, { lo: 10, hi: 12 }), recentPlace(9.9, { lo: 10, hi: 12 })]).toEqual(["in", "above", "below"]);
    const r = recentOf([15, 16, 17])!;
    const rain = recentOf([100, 120, 140])!;
    const id = (v: number) => v;
    expect(recentLean({ temp: 15.5, rain: 90, sun: null }, { temp: r, rain, sun: null }, { temp: id, rain: id, sun: id })).toEqual(["気温は5年の幅の中", "雨は5年のどの年より少ない"]);
  });
});
