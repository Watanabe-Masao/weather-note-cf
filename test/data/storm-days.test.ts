// 強風・暴風の日（shared/storm.ts の stormDayOf・stormDays）：品質を見た 3 値（12/13 段1 の完了審査 R1-01・R1-02、板 A の表）。
// 強風の線：最大風速 15 m/s 以上 か 最大瞬間風速 25 m/s 以上。暴風：20 m/s か 30 m/s（shared/storm.ts の STORM）。
import { describe, expect, it } from "vitest";
import { stormDayOf, stormDays } from "../../shared/storm";
import { insufficient, row } from "../support/weather";

const d = (o: Record<string, number | null>) => row({ date: "2026-11-02", n: 2, type: "actual", provider: "JMA", ...o });

describe("強風の日の 3 値（板 A の表）", () => {
  it("最大風速 成立・瞬間 不明 → 成立", () => expect(stormDayOf(d({ windMax: 16, gust: null }))).toBe("strong"));
  it("最大風速 不明・瞬間 成立 → 成立", () => expect(stormDayOf(d({ windMax: null, gust: 26 }))).toBe("strong"));
  it("両方 不成立 → 強風の日ではない", () => expect(stormDayOf(d({ windMax: 5, gust: 10 }))).toBe("none"));
  it("最大風速 不成立・瞬間 不明 → 判定できない", () => expect(stormDayOf(d({ windMax: 5, gust: null }))).toBeNull());
  it("両方 不明 → 判定できない。行が無い日も判定できない", () => {
    expect(stormDayOf(d({ windMax: null, gust: null }))).toBeNull();
    expect(stormDayOf(null)).toBeNull();
  });
  it("暴風：どちらかが暴風の線なら暴風", () => expect(stormDayOf(d({ windMax: 21, gust: 10 }))).toBe("storm"));
});

describe("強風の日：資料不足の値では成立させない（R1-01）", () => {
  it("資料不足の最大風速 16 m/s・瞬間 10 m/s → 判定できない（強風の日に数えない）", () => {
    expect(stormDayOf(insufficient(d({ windMax: 16, gust: 10 }), "windMax"))).toBeNull();
  });
  it("資料不足の最大風速でも、もう一方（瞬間 26 m/s）が有効に成立すれば成立", () => {
    expect(stormDayOf(insufficient(d({ windMax: 16, gust: 26 }), "windMax"))).toBe("strong");
  });
});

describe("強風の日数", () => {
  it("1 日成立・1 日判定できない・ほかは不成立 → 1 日、下限（whole でない）", () => {
    expect(stormDays([d({ windMax: 16, gust: 20 }), d({ windMax: 5, gust: null }), d({ windMax: 3, gust: 8 })])).toEqual({ n: 1, whole: false });
  });
  it("全部判定できれば確定", () => {
    expect(stormDays([d({ windMax: 16, gust: 20 }), d({ windMax: 3, gust: 8 })])).toEqual({ n: 1, whole: true });
  });
});
