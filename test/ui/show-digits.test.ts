import { describe, expect, it } from "vitest";
import { SHOW_DIGITS, showAs } from "../../src/design/format";

// 気象の値でない量の表示の桁（12/7 渡辺さん・レビュー）：今の画面の桁をそのまま名前で持つ。
describe("showAs（量と用途ごとの表示の桁）", () => {
  it("今の画面の桁のまま", () => {
    expect(SHOW_DIGITS).toEqual({ 天体の角度: 0, 月の角直径: 2, 月齢: 1, 等級: 1, 月までの距離: 1, 学習のα: 2, RPS: 3, 対数損失: 2, 段階のずれ: 1 });
    expect(showAs("天体の角度", 34.5)).toBe("35");
    expect(showAs("月の角直径", 0.5181)).toBe("0.52");
    expect(showAs("月齢", 14.96)).toBe("15.0");
    expect(showAs("等級", -12.74)).toBe("-12.7");
    expect(showAs("月までの距離", 384400 / 10000)).toBe("38.4");
    expect(showAs("RPS", 0.12345)).toBe("0.123");
    expect(showAs("対数損失", 1.234)).toBe("1.23");
  });

  it("負の半分は気象庁の決まり（正の向き）、負のゼロは 0、有限でなければ「—」", () => {
    expect(showAs("段階のずれ", -0.35)).toBe("-0.3");
    expect(showAs("段階のずれ", -0.04)).toBe("0.0");
    expect(showAs("天体の角度", -2.5)).toBe("-2");
    expect(showAs("RPS", Number.NaN)).toBe("—");
  });
});
