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
});
