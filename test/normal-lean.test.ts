// 月・年の概要の「平年と比べると…」の1行（shared/normals.ts の normalLean、2026-11-30）。
// 上の1文は前年同曜日との比べ。前年より多くても、平年よりずっと少ない月がある（実機の 2026年11月：雨 67mm、前年 +18、平年 −64）。
import { describe, expect, it } from "vitest";
import { normalLean } from "../shared/normals";

const MONTH = { temp: 0.5, rain: (n: number) => Math.max(5, n * 0.15), sun: 0.1 };
describe("平年と比べた1行", () => {
  it("実機の 2026年11月：気温はほぼ同じ、雨は少なめ、日差しは同じくらい", () => {
    expect(normalLean({ temp: 14.0, rain: 67, sun: 179 }, { temp: 14.2, rain: 131.3, sun: 170 }, MONTH)).toEqual(["気温はほぼ同じ", "雨は少なめ", "日差しは同じくらい"]);
  });
  it("高め・多め。平年値の無い項目は言わない（気象庁の階級の言葉「平年並」は使わない）", () => {
    const out = normalLean({ temp: 21.6, rain: 252, sun: 184 }, { temp: 19.9, rain: 217, sun: null }, MONTH);
    expect(out).toEqual(["気温は高め", "雨は多め"]);
    expect(out.join("")).not.toContain("平年並");
  });
});
