// 狭い欄で折ってよい所（shared/words/phraseBreaks.ts）：言葉は 1 字も変えず、決めた 1 か所にだけ幅の無い印を入れる。
import { describe, expect, it } from "vitest";
import { phraseBreak } from "../../shared/words/phraseBreaks";

describe("空と明るさの言葉の折ってよい所", () => {
  it.each(["日差しの｜明るさ", "とても｜明るい", "少し｜まぶしい", "夕方の｜空", "小雨の｜空", "強い雨の｜空", "日の出前後の｜空", "晴れ間の｜にわか雨", "暗い｜曇り空", "白い｜曇り空", "淡い｜青空", "雲の多い｜青空", "灰色の｜空", "薄明の｜青"])("%s", (cut) => {
    expect(phraseBreak(cut.replace("｜", ""))).toBe(cut.replace("｜", "\u200b"));
  });
  it("載っていない言葉は、そのまま 1 語（薄暗い・青空を割らない。#151）", () => {
    for (const word of ["薄暗い", "まぶしい", "青空", "雨の夜", "—"]) expect(phraseBreak(word)).toBe(word);
  });
});
