// 組でそろえた日数の差の「数えた日」（publicPeriod.ts countedOf、agg.count@2 と同じ線 meetsLine）：12/21 外部レビュー 3.3 の反証。
// 冬日の線の境目、片側が欠けた組、予報の行は数えた日に入らない。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { type AggDay, aggregateOf, pairDiffOf } from "../../shared/wpe/publicPeriod";

const da = Array.from({ length: 20 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`);
const db = da.map((d) => addDays(d, -364));
const fr = (ds: string[]) => ({ from: ds[0]!, to: addDays(ds[ds.length - 1]!, 1) });
const NOW = { now: "2026-12-25T00:00:00+09:00" };
const day = (d: string, min: number | null, type = "actual"): AggDay => ({ date: d, row: { date: d, n: +d.slice(8), type, provider: "JMA", raw: {}, quality: {}, min } as unknown as WeatherRow, fixed: true, fetchedAt: Date.parse(`${addDays(d, 3)}T00:00:00+09:00`) });
const pair = (a: AggDay[], b: AggDay[]) => {
  const r = pairDiffOf("period.winterDays", "47893", { a, b }, { a: fr(da), b: fr(db) }, NOW);
  if (!r.result || !("d" in r.result)) throw new Error("組が足りない");
  return r.result;
};

describe("冬日の組の数えた日", () => {
  it("-0.1℃ は数え、0.0℃ は数えない", () => {
    const r = pair(da.map((d, i) => day(d, [-0.1, 0, 0.1, -3][i] ?? 5)), db.map((d) => day(d, 5)));
    expect([r.a, r.counted?.a]).toEqual([2, ["2026-12-01", "2026-12-04"]]);
  });
  it("片側が欠けた組は両側の数えた日から外れる", () => {
    const r = pair(da.map((d) => day(d, -1)), db.map((d, i) => day(d, i === 0 ? null : -1)));
    expect([r.pairs, r.counted?.a.includes("2026-12-01"), r.counted?.b.length]).toEqual([19, false, 19]);
  });
});

describe("日ごとの成立（aggregateOf の states）", () => {
  it("予報の行の日は不明（数えた日に入らない）", () => {
    const r = aggregateOf("period.winterDays", "47893", da.map((d, i) => day(d, -1, i === 19 ? "forecast" : "actual")), fr(da), NOW);
    expect(r.states?.map((x) => x.state)).toEqual([...Array(19).fill(true), null]);
    expect(r.states?.[19]?.why).toBe("予報の行");
  });
});
