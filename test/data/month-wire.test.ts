// 月の概要の試し（AI）に渡す数（src/monthWire.ts の reviewWireOf）。12/13 段1 の完了審査 U-01・Y9：組み立てを関数に出し、
// 固定の入力で確かめる（下限・使った日数・前年の組・同じ値の目立った日・資料不足だけの値を渡さない）。入力は本物の statsOf・pairsOf を
// 偽物の保存の層に通して作る（画面と同じ計算から：Y9）。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { sameWeekdayBack } from "../../shared/prevYear";
import { monthRainClaims } from "../../shared/claims/period";
import { planFor } from "../../shared/claims/plan";
import { reviewWireOf } from "../../src/monthWire";
import { standoutsOf } from "../../src/monthReport";
import { pairsOf, statsOf } from "../../src/ui/MonthReview";
import { fakeStore } from "../support/store";

const S = "47893";
const days = Array.from({ length: 10 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const daysB = days.map((d) => sameWeekdayBack(d));
const row = (d: string, o: Partial<WeatherRow> = {}) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 20, min: 10, rain: 0, sun: 6, ...o }) as WeatherRow;
const wire = (rowsA: (WeatherRow | null)[], rowsB: (WeatherRow | null)[]) => {
  const store = fakeStore({ days: Object.fromEntries([...days.map((d, i) => [d, rowsA[i]]), ...daysB.map((d, i) => [d, rowsB[i]])]), other: "ready", kind: "fixed", fetchedAt: Date.parse("2026-12-05T00:00:00Z") });
  const a = statsOf(store, S, days);
  const b = statsOf(store, S, daysB);
  const pr = pairsOf(store, S, days, daysB);
  // 雨の組は、タイルの雨の差の主張と照らしてから渡す（src/monthWire.ts samePairOf）。画面と同じく、同じ計画と組から主張を作る。
  const rainDiff = monthRainClaims({ place: S, grain: "month", plan: planFor("sameWeekday", days), a, b, pair: pr.rain, short: pr.short?.rain })[2];
  return reviewWireOf({ month: "2026-11", sel: days, a, b, pr, recent: undefined, standouts: standoutsOf(a.rows, days), rainDiff });
};
const full = days.map((d, i) => row(d, { rain: i === 2 ? 12 : 0, max: 20 + i / 10 }));
const prev = daysB.map((d) => row(d, { rain: 0, max: 19 }));

describe("AI に渡す数：そろったとき", () => {
  it("雨の量・雨の日・前年同曜日の組・目立った日", () => {
    const w = wire(full, prev)!;
    expect(w.rain).toEqual({ v: 12, days: 1, prevDays: 0, pair: { a: 12, b: 0, days: 10, of: 10 } });
    expect(w.days).toBe(10);
    expect(w.hottest).toEqual({ date: "2026-11-10", v: 20.9 });
  });
});

describe("AI に渡す数：欠け・資料不足（下限・使った日数）", () => {
  const gap = full.map((r, i) => (i === 5 ? null : r));
  it("雨の量と雨の日は下限の印つき、前年の組は欠けた組を外した数", () => {
    const w = wire(gap, prev)!;
    // 前年の側はそろっているので、前年の雨の日（0 日）は渡す
    expect(w.rain).toEqual({ v: 12, lower: true, days: 1, daysLower: true, prevDays: 0, pair: { a: 12, b: 0, days: 9, of: 10 } });
  });
  it("雨の量の下限の印（lower）だけを見る", () => {
    expect(wire(gap, prev)!.rain?.lower).toBe(true);
  });
  it("平均には使った日数と予定の日数", () => {
    const w = wire(gap, prev)!;
    expect([w.temp?.used, w.temp?.of]).toEqual([9, 10]);
  });
  it("欠けがあれば目立った日を渡さない。同じ値の日が 2 つでも渡さない", () => {
    expect(wire(gap, prev)!.hottest).toBeUndefined();
    const tie = full.map((r, i) => (i === 8 ? { ...r, max: 20.9 } : r));
    expect(wire(tie, prev)!.hottest).toBeUndefined();
  });
  it("資料不足の雨だけの月は、雨の合計が無いので渡さない（下限 0 の枝は month-wire-clauses の「1 日欠け・ほかは雨 0」。12/13 再審査 B-R2-01）", () => {
    const ins = days.map((d) => ({ ...row(d, { rain: 5 }), quality: { rain: "insufficient" } }) as WeatherRow);
    expect(wire(ins, prev)!.rain).toBeUndefined();
  });
  it("前年同曜日の側が欠ければ、前年の雨の日を渡さない（相手の側を空のままにしない）", () => {
    const prevGap = prev.map((r, i) => (i === 3 ? null : r));
    expect(wire(full, prevGap)!.rain?.prevDays).toBeUndefined();
  });
});
