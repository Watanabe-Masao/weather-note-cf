// 暦の決まり 段 2（12/10 渡辺さん「記録は暦で」、決定 a、設計審査 L-01・L-03）：年の概要の前年差に、相手の無い日（2/29）を足す。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { sameDatePairs } from "../../shared/prevYear";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../../src/data/store";
import { pairsOf, pairsWithOnlyOf, statsOf } from "../../src/ui/MonthReview";

const span = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
/** 決まった値の店：雨 1mm・日照 5 時間・平均 10℃。2/29 だけ雨 20mm・日照 0・平均 16℃。missing の日は値なし、bad の日は日照が資料不足。 */
const storeOf = (missing: string[] = [], bad: string[] = []) => {
  const row = (d: string) => {
    if (missing.includes(d)) return null;
    const leap = d.endsWith("-02-29");
    return { date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: bad.includes(d) ? { sun: "insufficient" } : {}, temp: leap ? 16 : 10, max: leap ? 20 : 14, min: leap ? 12 : 6, rain: leap ? 20 : 1, sun: leap ? 0 : 5 } as unknown as WeatherRow;
  };
  return { getDay: (_s: string, d: string) => ({ row: row(d), kind: "fixed", state: "ready", fetchedAt: Date.parse("2026-12-01T00:00:00Z") }), getHours: () => ({ state: "empty", rows: [] }) } as unknown as WeatherStore;
};

describe("年の概要の前年差：相手の無い日（2/29）を足す（審査 L-03 の契約）", () => {
  it("組がそろい、2/29 に値：合計は足す、平均は日数で割り直す。前年の列の値（statsOf の前年の日々）と差が合う", () => {
    const days = span("2024-01-01", "2024-12-31");
    const p = sameDatePairs(days);
    expect([p.a.length, p.onlyA, p.onlyB.length, p.prevDays.length]).toEqual([365, ["2024-02-29"], 0, 365]);
    const store = storeOf();
    const pr = pairsWithOnlyOf(store, "47893", p.a, p.b, p.onlyA, p.onlyB);
    expect(pr.rain?.a).toBeCloseTo(365 + 20, 9);
    expect(pr.rain?.b).toBeCloseTo(365, 9);
    expect(pr.temp?.a).toBeCloseTo((365 * 10 + 16) / 366, 9);
    expect(pr.rainDays?.a).toBe(366);
    expect(pr.rain?.only?.a).toEqual([{ date: "2024-02-29", used: true, v: 20 }]); // v：演算が使った 2/29 の値（画面の内訳はこれを言う。1d）
    expect(pr.rain?.only?.matched).toEqual({ a: 365, b: 365 });
    // 前年の列と今の列（statsOf）から引いた差と、表の差が同じ（審査 L-01：列と差が食い違わない）
    const [a, b] = [statsOf(store, "47893", days), statsOf(store, "47893", p.prevDays)];
    expect((a.rain ?? 0) - (b.rain ?? 0)).toBeCloseTo(pr.rain!.d, 9);
  });
  it("前年がうるう年（2025 を見る）：前年の 2/29 は前年の側に足す。前年の列は 366 日", () => {
    const p = sameDatePairs(span("2025-01-01", "2025-12-31"));
    expect([p.onlyA.length, p.onlyB, p.prevDays.length]).toEqual([0, ["2024-02-29"], 366]);
    const pr = pairsWithOnlyOf(storeOf(), "47893", p.a, p.b, p.onlyA, p.onlyB);
    expect(pr.rain?.b).toBeCloseTo(365 + 20, 9);
    expect(pr.rain?.d).toBeCloseTo(-20, 9);
  });
  it("2/29 に値が無い：組だけの差（今までと同じ）で、used: false", () => {
    const p = sameDatePairs(span("2024-01-01", "2024-12-31"));
    const store = storeOf(["2024-02-29"]);
    const pr = pairsWithOnlyOf(store, "47893", p.a, p.b, p.onlyA, p.onlyB);
    const old = pairsOf(store, "47893", p.a, p.b);
    expect(pr.rain?.d).toBeCloseTo(old.rain!.d, 9);
    expect(pr.rain?.only?.a).toEqual([{ date: "2024-02-29", used: false, why: "absent" }]); // why：値が無い（資料不足と分ける、K4-05）
  });
  it("組が欠け（10% まで）、2/29 に値：組の数はそのまま（364）、2/29 は足す。項目ごと（日照だけ欠け）", () => {
    const p = sameDatePairs(span("2024-01-01", "2024-12-31"));
    const pr = pairsWithOnlyOf(storeOf([], ["2023-03-02"]), "47893", p.a, p.b, p.onlyA, p.onlyB);
    expect([pr.sun?.pairs, pr.sun?.expected]).toEqual([364, 365]);
    expect([pr.rain?.pairs, pr.rain?.expected]).toEqual([365, 365]);
    expect(pr.sun?.a).toBeCloseTo(364 * 5 + 0, 9);
  });
  it("組が 10% を超えて欠ける：差を出さず、2/29 も足さない", () => {
    const p = sameDatePairs(span("2024-01-01", "2024-03-31"));
    const missing = span("2023-01-01", "2023-01-20");
    const pr = pairsWithOnlyOf(storeOf(missing), "47893", p.a, p.b, p.onlyA, p.onlyB);
    expect(pr.rain).toBeNull();
  });
  it("2/29 の無い期間（うるう年でも 2/28 まで）は、今までの組の差と同じ", () => {
    const p = sameDatePairs(span("2024-01-01", "2024-02-28"));
    expect(p.leap).toBe(false);
    const store = storeOf();
    expect(pairsWithOnlyOf(store, "47893", p.a, p.b, p.onlyA, p.onlyB)).toEqual(pairsOf(store, "47893", p.a, p.b));
  });
});
