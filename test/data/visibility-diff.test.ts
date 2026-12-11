import { describe, expect, it } from "vitest";
import { visibilityDiff } from "../../src/dayDetail";
import { hourDiff } from "../../src/hourCompareRead";
import { signedDiff } from "../../src/design/format";
import { diffSentence, summaryCells, tableCells } from "../../src/ui/chartDiff";

// 視程の上限（20 km以上）がからむ差（段1 比べ、外の審査 R-01、12/12）。
// 答えは決まり（12/4 のレビュー・渡辺さん）から手で書いた固定の答え。実装から作らない：
// - 上限の値は「それ以上」の下の端。どちらも上限なら差は不明
// - 片方だけ上限なら、下の端どうしの差を表の桁で切り捨て（20 と 12.04 → 7.96 → 7.9。丸めて 8.0 にしない）
// - 切り捨てて 0 以下（20 と 19.97）なら、向きだけ言って大きさは不明
// - 上限かは丸める前の値で見る（19.97 は上限でない）
// 時刻ごとの読み取り（visibilityDiff・hourDiff）・値の表（tableCells）・まとめ（summaryCells）・差の 1 文（diffSentence）が同じ答えを言うこと。

const table = (a: number | null, b: number | null) => tableCells(a, b, 1, (x, y, d) => signedDiff(x, y, d), 20, { unit: "km" }).diff;
const summary = (a: number | null, b: number | null) => summaryCells("visibilityMin", a, b, 1).diff;

const CASES: { a: number | null; b: number | null; diff: string; sentence: string | null }[] = [
  { a: 20, b: 12.04, diff: "+7.9以上", sentence: "視程は、前年より少なくとも7.9 km長い" },
  { a: 12.04, b: 20, diff: "−7.9以下", sentence: "視程は、前年より少なくとも7.9 km短い" },
  { a: 20, b: 19.97, diff: "長い（差は不明）", sentence: "視程は前年より長い（差は分かりません）" },
  { a: 19.97, b: 20, diff: "短い（差は不明）", sentence: "視程は前年より短い（差は分かりません）" },
  { a: 20, b: 20, diff: "不明", sentence: "視程は両日とも20 km以上。差は分かりません" },
  { a: 25, b: 12, diff: "+8.0以上", sentence: "視程は、前年より少なくとも8.0 km長い" }, // 20 を超える入力も 20 以上として扱う
  { a: 12, b: 9.5, diff: "+2.5", sentence: "視程は前年より 2.5km 長い" }, // どちらも上限の下：ふつうの差
  { a: 20, b: null, diff: "", sentence: "前年の視程を確認できず、差は出せません" }, // 片方の欠け
];

describe("視程の上限がからむ差：どの経路も同じ答え", () => {
  for (const c of CASES) {
    it(`${c.a} と ${c.b} → ${c.diff || "（出さない）"}`, () => {
      expect(visibilityDiff(c.a, c.b)).toBe(c.diff);
      expect(hourDiff("visibility", "km", c.a, c.b)).toBe(c.diff);
      if (c.a != null && c.b != null) {
        expect(table(c.a, c.b)).toBe(c.diff);
        expect(summary(c.a, c.b)).toBe(c.diff);
      }
      expect(diffSentence("視程", "km", c.a, c.b, 1, "前年", false, 20)).toBe(c.sentence);
    });
  }

  it("切り捨てであって四捨五入ではない（7.96 → 7.9、7.04 → 7.0）", () => {
    expect(visibilityDiff(20, 12.04)).toBe("+7.9以上");
    expect(visibilityDiff(20, 12.96)).toBe("+7.0以上");
  });

  it("上限かは丸める前の値で見る（19.97 は表示では 20.0 でも上限ではない）", () => {
    expect(visibilityDiff(19.97, 12)).toBe("+8.0"); // ふつうの表示の差（それぞれ丸めてから引く）
  });
});
