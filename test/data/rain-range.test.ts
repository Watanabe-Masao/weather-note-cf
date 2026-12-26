// 雨の、前後 30 日の幅（shared/claims/rainRange.ts・shared/rainRange.ts、12/26 道B 順2）。
// 12/14 の表：305 日のうち雨の日 37 日、量は 25% 2.0・75% 17.0・90% 25.4・最大 111.5mm（5 年の値から別に数えて照らした）。
import { describe, expect, it } from "vitest";
import { rainRangeOf } from "../../shared/claims/rainRange";
import { RAIN_RANGE } from "../../shared/rainRange";

const of = (v: number | null, date = "2026-12-14", station = "47893") => rainRangeOf({ station, date, v });
const step = (v: number) => {
  const c = of(v);
  return c.kind === "ok" ? c.amount?.step : c.why;
};

describe("雨の、最近 5 年の前後 30 日の中の位置", () => {
  it("RR1 雨の日の割合と、雨の日の中の量を分けて返す", () => {
    expect(of(8)).toEqual({ kind: "ok", station: "47893", date: "2026-12-14", v: 8, from: "2021-11-01", to: "2026-10-31", days: 305, wet: 37, every: 8, amount: { step: "middle", middle: [2, 17], most: 25.4, over: false }, rank: expect.objectContaining({ n: 38 }) });
    expect(of(112)).toMatchObject({ amount: { step: "most", over: true } });
    expect(of(111.5), "同じ量の日があれば、どの日より多いとは言わない").toMatchObject({ amount: { over: false } });
  });
  it("RR2 1mm に届かない日は、割合だけ。量の位置は言わない", () => {
    for (const v of [0, 0.5, 0.9]) expect(of(v)).toMatchObject({ kind: "ok", every: 8, amount: null });
    expect(of(1)).toMatchObject({ amount: { step: "less" } });
  });
  it("RR3 境目ちょうどは内側（真ん中の側）に入れる", () => {
    expect([1.5, 2, 17, 17.5, 25, 25.4, 25.5].map(step)).toEqual(["less", "middle", "middle", "more", "more", "more", "most"]);
  });
  it("RR4 言えないとき：表の期間の中の日・値なし・表の無い地点", () => {
    expect(of(8, "2026-10-31")).toEqual({ kind: "none", why: "inTable" });
    expect(of(8, "2026-11-01").kind).toBe("ok");
    expect(of(null)).toEqual({ kind: "none", why: "noValue" });
    expect(of(8, "2026-12-14", "47662")).toEqual({ kind: "none", why: "station" });
  });
  it("RR5 雨の日の多い時季は「○日に1日」と言わない（日数のまま）。うるう日も引ける", () => {
    expect(of(8, "2027-06-15")).toMatchObject({ days: 305, wet: 134, every: null });
    expect(of(8, "2028-02-29")).toMatchObject({ days: 301, wet: 80 });
  });
  it("RR6 表：366 日そろい、点は小さい順、雨の日は 30 日以上、隣の日との日数の差は小さい", () => {
    for (const { p } of RAIN_RANGE) {
      expect(p).toHaveLength(366);
      p.forEach((b, i) => {
        const [days, wet, ...q] = b;
        expect(days).toBeGreaterThanOrEqual(301);
        expect(wet).toBeGreaterThanOrEqual(30);
        expect(wet).toBeLessThan(days);
        expect(q).toEqual([...q].sort((x, y) => x - y));
        expect(q[0]).toBeGreaterThanOrEqual(1);
        expect(Math.abs(wet - p[(i + 1) % 366]![1])).toBeLessThanOrEqual(6);
      });
    }
  });
});
