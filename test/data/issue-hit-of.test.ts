// 当たったかの札（SplitHeader の HitTile）と結論の文は、同じ線・同じ言葉（shared/insights/issue.ts hitOf）。差 1℃ 未満は「ほぼ予報どおり」。
import { describe, expect, it } from "vitest";
import { hitOf } from "../../shared/insights/issue";

describe("予報と実績の差の言い分け（hitOf）", () => {
  it("差が線（1℃）未満なら、ほぼ予報どおり。向きは言わない", () => {
    expect(hitOf(20.9, 20)).toEqual({ near: true });
    expect(hitOf(19.1, 20)).toEqual({ near: true });
  });
  it("線以上なら、差の大きさ（小数 1 桁）と向き。実績が低ければ「低かった」", () => {
    expect(hitOf(20.3, 27)).toEqual({ near: false, abs: "6.7", dir: "低かった" });
    expect(hitOf(21, 20)).toEqual({ near: false, abs: "1.0", dir: "高かった" });
  });
  it("実績が幅のとき：両端が同じ答えなら言う（差も幅で）。分かれたら言い切らない", () => {
    expect(hitOf({ lo: 12.4, hi: 12.9 }, 14)).toEqual({ near: false, abs: "1.1〜1.6", dir: "低かった" });
    expect(hitOf({ lo: 2.8, hi: 3.1 }, 3)).toEqual({ near: true });
    expect(hitOf({ lo: 15.2, hi: 15.9 }, 14)).toEqual({ near: false, abs: "1.2〜1.9", dir: "高かった" });
    // 13.4 なら「ほぼ予報どおり」、12.9 なら「低かった」：どちらとも言えない。
    expect(hitOf({ lo: 12.9, hi: 13.4 }, 14)).toEqual({ near: null });
    expect(hitOf({ lo: 12.4, hi: 12.4 }, 14)).toEqual({ near: false, abs: "1.6", dir: "低かった" });
  });
});
