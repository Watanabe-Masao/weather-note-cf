// 数と単位の扱いの正本 第2段 F（前半）：表示の丸めを formatNumber に置き換えた所の書き方（2026-12-07）。
import { describe, expect, it } from "vitest";
import { jmaNearText } from "../../src/ui/jmaTemps";

describe("jmaNearText：気象庁の予報の気温を formatNumber（小数1桁）で書く", () => {
  it("10 進でちょうど半分は正の向き、負のゼロは出さない", () => {
    expect(jmaNearText([{ hour: 15, v: 0.35 }], 15)).toBe("0.4"); // 前は "0.3"（2 進では 0.3499…）
    expect(jmaNearText([{ hour: 15, v: -2.45 }], 15)).toBe("-2.4"); // 前は "-2.5"
    expect(jmaNearText([{ hour: 15, v: -0.04 }], 14)).toBe("0.0（15時）"); // 前は "-0.0（15時）"
  });
});
