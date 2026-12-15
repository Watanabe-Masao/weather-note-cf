// 前年との寄りの言葉（12/9 渡辺さん、統計の相談 R-01）：判定はタイルに見せている差で。途中の期間は期間を主語に。
import { describe, expect, it } from "vitest";
import { leanWords, soFar } from "../../src/ui/MonthReview";
import { NO_USED } from "../support/pairs";

const p = (a: number, b: number) => ({ a, b, d: a - b, pairs: 30, expected: 30, used: NO_USED });

describe("寄りの言葉", () => {
  it("気温：見せる差（両側を 0.1 に丸めた差）で判定する。丸める前 0.26 でも、見せる差が +0.3 なら年は「暖かく」", () => {
    // 15.26 → 15.3、15.00 → 15.0：見せる差 +0.3（境目 0.3 以上）。丸める前の差 0.26 では「並み」になっていた。
    expect(leanWords({ temp: p(15.26, 15.0) }, "year")).toEqual(["前年より暖かく"]);
    // 15.24 → 15.2：見せる差 +0.2（境目未満）
    expect(leanWords({ temp: p(15.24, 15.0) }, "year")).toEqual(["気温は前年並み"]);
  });
  it("雨・日照も見せる桁（整数）で判定する", () => {
    expect(leanWords({ rain: p(104.6, 100) }, "month")).toEqual(["雨は同じくらい"]);
    expect(leanWords({ rain: p(120, 100) }, "month")).toEqual(["雨は多め"]);
    expect(leanWords({ sun: p(110.4, 100) }, "month")).toEqual(["日差しは同じくらい"]);
    expect(leanWords({ sun: p(111, 100) }, "month")).toEqual(["日差しは多め"]);
    expect(leanWords({ sun: p(10, 0.4) }, "month")).toEqual([]);
  });
  it("途中の期間の主語：「12/8 までは、」", () => {
    expect(soFar("2026-12-08")).toBe("12/8 までは、");
  });
});
