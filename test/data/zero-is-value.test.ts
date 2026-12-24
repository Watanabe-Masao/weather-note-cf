// 共通の穴「0 そのものが正しい値として扱われるか」の個別（比べの所）：雨 0 mm・日照 0 時間は値。
// 欠け（— や理由の印）にせず、差にも文にも入る。期待値は固定の答え。
// 気象庁の「--」（現象なし）は取り込みで 0 になる（test/jma-table-cells.test.ts）。ここではその先の比べを見る。
import { describe, expect, it } from "vitest";
import { cellNeedsWhy } from "../../src/compareBoardRead";
import { boardDiffCell } from "../support/signedText";
import { formatValue } from "../../src/design/format";
import { diffSentence } from "../support/dayDiffText";
import { summaryCells } from "../support/diffText";

describe("0 は値（比べの所）", () => {
  it("比べる表：0.0 mm は値として出し、理由の印を付けない", () => {
    const text = formatValue(0, "mm");
    expect(`${text} ${cellNeedsWhy("ready", text, "rain", false, "actual")}`).toBe("0.0 false");
  });
  it("比べる表の差：0 mm と 2.5 mm は −2.5、0 と 0 は ±0.0", () => {
    expect([boardDiffCell(0, 2.5, "mm", () => true).text, boardDiffCell(0, 0, "mm", () => true).text].join(" ")).toBe("−2.5 ±0.0");
  });
  it("比べのまとめ：雨 0.0 と 2.5、差 −2.5", () => {
    expect(summaryCells("rain", 0, 2.5, 1)).toEqual({ a: "0.0", b: "2.5", diff: "−2.5" });
  });
  it("差の 1 文：0 mm は「確認できず」にしない", () => {
    expect(diffSentence("降水量", "mm", 0, 2.5, 1, "前年", false)).toBe("降水量は前年より 2.5mm 少ない");
    expect(diffSentence("日照時間", "h", 0, 0, 1, "前年", false)).toBe("日照時間はどちらも 0.0h");
  });
});
