// AI に渡す直前の確かめ（12/15 意味の鍵の再審査 修正 5・T35、渡辺さん 12/15 09:51「29/30 で合計だけが同じ別の 29 組を渡すと落ちる」）。
// 渡す数は組の数と両側の和だけなので、別の 29 組でも見た目は同じ。src/monthWire.ts samePairOf が、使った A の日まで主張と照らす。
// 答えは手で書いた：11 月の 30 日のうち、主張の組は 11/8 を除いた 29 組。別の組は 11/9 を除いた 29 組（和は同じ 30mm と 20mm）。
import { describe, expect, it } from "vitest";
import { monthRainClaims } from "../../shared/claims/period";
import { planFor } from "../../shared/claims/plan";
import { sameWeekdayBack } from "../../shared/prevYear";
import type { PairDiff } from "../../shared/wpe/publicPeriod";
import { reviewWireOf, samePairOf } from "../../src/monthWire";
import type { MonthStats } from "../../src/ui/MonthReview";

const nov = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const without = (d: string): PairDiff => {
  const a = nov.filter((x) => x !== d);
  return { a: 30, b: 20, d: 10, pairs: 29, expected: 30, used: { a, b: a.map(sameWeekdayBack), provisional: [] } };
};
const plan = planFor("sameWeekday", nov);
const S = { rain: 30, q: {} };
const claim = monthRainClaims({ place: "47893", grain: "month", plan, a: S, b: { rain: 20, q: {} }, pair: without("2026-11-08") })[2]!;
const stats = { rows: [{}], observed: [{}], q: {}, temp: 15, rain: 30, sun: null, rainDays: 3, whole: { frost: false } } as unknown as MonthStats;
const wire = (rain: PairDiff, rainDiff: typeof claim | null = claim) => reviewWireOf({ month: "2026-11", sel: nov, a: stats, b: { ...stats, q: {} } as MonthStats, pr: { rain } as never, recent: undefined, standouts: [], rainDiff })?.rain?.pair;

describe("雨の組の確かめ（AI に渡す直前）", () => {
  it("主張と同じ組（11/8 を除いた 29 組）なら、組の値を渡す", () => expect(wire(without("2026-11-08"))).toEqual({ a: 30, b: 20, days: 29, of: 30 }));
  it("合計と組の数が同じ別の 29 組（11/9 を除いた）は渡さない", () => {
    expect(samePairOf(without("2026-11-09"), claim)).toBe(false);
    expect(wire(without("2026-11-09"))).toBe(undefined);
  });
  it("主張が無いときも渡さない（確かめられない組は渡さない）", () => expect(wire(without("2026-11-08"), null)).toBe(undefined));
  it("組の数・両側の和のどれかが違っても渡さない", () => {
    const p = without("2026-11-08");
    expect([samePairOf({ ...p, pairs: 28 }, claim), samePairOf({ ...p, expected: 31 }, claim), samePairOf({ ...p, a: 31 }, claim), samePairOf({ ...p, b: 19 }, claim)]).toEqual([false, false, false, false]);
  });
});
