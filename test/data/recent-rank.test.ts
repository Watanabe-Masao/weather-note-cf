// 最近 5 年のこの時季の中で何番目か（shared/claims/recentRank.ts、12/26）。
import { describe, expect, it } from "vitest";
import { rainRangeOf } from "../../shared/claims/rainRange";
import { recentRankOf, topOf } from "../../shared/claims/recentRank";
import { seasonSpreadOf } from "../../shared/claims/seasonSpread";
import { addDays } from "../../shared/dates";
import { RECENT_DAYS } from "../../shared/recentDays";

const at = (item: "rain" | "range" | "sun" | "dew", d: string) => RECENT_DAYS[0].v[item][Math.round((Date.parse(d) - Date.parse(RECENT_DAYS[0].from)) / 864e5)];

describe("最近 5 年のこの時季の中の順位", () => {
  it("RK1 暦のどの日でも、相手の日数は幅の表と同じ（雨の日・寒暖差・日照・湿り）。どの日よりも外なら 1 番目", () => {
    for (let d = "2027-03-01"; d < "2028-03-01"; d = addDays(d, 1)) {
      const rain = rainRangeOf({ station: "47893", date: d, v: 10 });
      if (rain.kind !== "ok") throw new Error(rain.why);
      expect(rain.rank!.n - 1, `${d} 雨`).toBe(rain.wet);
      for (const item of ["range", "sun", "dew"] as const) {
        const c = seasonSpreadOf({ station: "47893", date: d, item, v: 5 });
        if (c.kind !== "ok") throw new Error(c.why);
        expect(c.rank!.n - 1, `${d} ${item}`).toBe(c.days);
        if (c.place!.beyond) expect([c.rank!.high, c.rank!.low], `${d} ${item}`).toContain(1);
      }
    }
  });
  it("RK2 順位は、もっと大きい日の数 + 1。並びはこの日を入れて日付つき、相手の全部は図の元に", () => {
    const c = recentRankOf({ station: "47893", date: "2026-12-13", item: "rain", v: 32.5, half: 30, keep: (v) => v >= 1 })!;
    expect(c.days).toHaveLength(c.n - 1);
    for (const [d, v] of c.days) expect(at("rain", d)).toBe(v);
    expect(c.high).toBe(1 + c.days.filter(([, v]) => v > 32.5).length);
    expect(c.top.high[c.high - 1]).toEqual(["2026-12-13", 32.5]);
    expect(c.top.high.map(([, v]) => v)).toEqual([...c.days.map(([, v]) => v), 32.5].sort((a, b) => b - a).slice(0, 10));
  });
  it("RK3 窓は前後の日数ちょうどまで。年の境目をまたぐ", () => {
    const days = recentRankOf({ station: "47893", date: "2027-01-05", item: "range", v: 5, half: 15 })!.days.map(([d]) => d.slice(5));
    expect(days).toContain("12-21");
    expect(days).not.toContain("12-20");
    expect(days).toContain("01-20");
    expect(days).not.toContain("01-21");
  });
  it("RK5 10 番目に同じ値で並ぶ日は、この日も含めて全部並びに入る（日数で切らない）。11 番目からは入らない", () => {
    const past = [80, 75, 70, 65, 60, 55, 50, 45, 40, 32.5, 32.5, 30].map((v, i) => [`2025-12-${String(i + 1).padStart(2, "0")}`, v] as const);
    const me = ["2026-12-13", 32.5] as const;
    const top = topOf([...past, me]);
    expect(top.high).toHaveLength(12);
    expect(top.high.at(-1)).toEqual(me);
    expect(top.high.map(([, v]) => v)).not.toContain(30);
    expect(topOf([...past, me].map(([d, v]) => [d, -v] as const)).low.at(-1)).toEqual(["2026-12-13", -32.5]);
    // 実際の表で：寒暖差が 10 番目に並ぶ日も落ちない
    for (const d of ["2026-12-13", "2027-04-20", "2027-08-10"])
      for (let k = 10; k < 200; k += 2) {
        const v = k / 10;
        const c = recentRankOf({ station: "47893", date: d, item: "range", v, half: 15 })!;
        for (const side of ["high", "low"] as const) expect(c.top[side].some(([x]) => x === d), `${d} ${v} ${side} ${c[side]}`).toBe(c[side] <= 10);
      }
  });
  it("RK4 同じ値は同じ順位で、並びは日付の順。表の期間の中の日・ほかの地点・雨の日でない日・日照 0 時間の日には順位が無い", () => {
    expect(topOf([["2024-01-02", 3], ["2023-01-02", 3], ["2022-01-02", 5]])).toEqual({ high: [["2022-01-02", 5], ["2023-01-02", 3], ["2024-01-02", 3]], low: [["2023-01-02", 3], ["2024-01-02", 3], ["2022-01-02", 5]] });
    expect(recentRankOf({ station: "47893", date: "2026-10-31", item: "rain", v: 5, half: 30 })).toBeNull();
    expect(recentRankOf({ station: "47662", date: "2026-12-13", item: "rain", v: 5, half: 30 })).toBeNull();
    expect(rainRangeOf({ station: "47893", date: "2026-12-13", v: 0.5 })).toMatchObject({ rank: null });
    expect(seasonSpreadOf({ station: "47893", date: "2026-12-13", item: "sun", v: 0 })).toMatchObject({ rank: null });
  });
});
