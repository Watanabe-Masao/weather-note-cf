// 言葉の成立条件の三値（言葉の成立条件の共通仕様 第 3 版 5 章、WS-05）。
// 言葉の層は計算し直さない：条件の関数は主張の値の種類と印を読んで三値を返し、ここはそれをまとめるだけ。
// 依存の向き：shared/wpe・shared/claims・shared/x1 はここを読まない（test/words/direction.test.ts）。

/** 成立＝要る事実が保証として確かめられた／不成立＝反する事実が確かめられた／不明＝資料が足りない。 */
export type Verdict = "satisfied" | "violated" | "unknown";

/** 条件を全部並べたまとめ：1 つでも不成立 → 不成立、それ以外で 1 つでも不明 → 不明、全部成立 → 成立。空は成立（条件の無い言葉）。 */
export function allOf(vs: readonly Verdict[]): Verdict {
  if (vs.includes("violated")) return "violated";
  if (vs.includes("unknown")) return "unknown";
  return "satisfied";
}
