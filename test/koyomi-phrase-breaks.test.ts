// 候と節気の話の本文を文節の切れ目でだけ折る変換（phraseBreaks.ts、12/22 渡辺さん「B. BudouX を組み立てのときだけ使う」）。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BREAK, breakLine, breakSource, PHRASE_FILES } from "../phraseBreaks";

const cut = (s: string) => breakLine(s).split(BREAK);

describe("本文の文節の切れ目", () => {
  it("文節で区切る。候の名前やかっこの中は割らない", () => {
    expect(cut("中国の暦では、ここは「鶡鳥不鳴」、鳥が鳴かなくなる候でした。")).toEqual(["中国の", "暦では、", "ここは", "「鶡鳥不鳴」、", "鳥が", "鳴かなくなる", "候でした。"]);
    for (const p of cut("夏枯草（うつぼぐさ）という小さな草が、芽を出すころ。")) expect(p.includes("（") === p.includes("）")).toBe(true);
  });
  it("切れ目を消すと、もとの文に戻る（字を足さない・消さない）。短い行は区切らない", () => {
    const s = "枯れ草や羽毛をくわえた雀が、屋根の下を何度も行き来しています。";
    expect(breakLine(s).replaceAll(BREAK, "")).toBe(s);
    expect(breakLine("［歌］")).toBe("［歌］");
  });
  it("ソースでは text と turn の文字列だけを区切り、行（\\n）を保つ。名前・題・出典は触らない", () => {
    const src = 'head: "花びらで散る、山茶花の話です、長い題",\n text: "山茶花が、咲き始めるころ。\\n葉の濃い緑の中で、薄紅の花がいくつか開いています。",';
    const out = breakSource(src);
    expect(out.startsWith('head: "花びらで散る、山茶花の話です、長い題"')).toBe(true);
    expect(out).toContain("\\u200B");
    expect(out.split("\\n")).toHaveLength(2);
  });
  it("区切る対象は候と節気の話のファイル。どのファイルも変換のあとに字が変わらない", () => {
    const files = ["fuyu", "kan", "haru", "natsu", "aki"].map((f) => `src/koyomi/kouNotes/${f}.ts`).concat(["src/koyomi/kouNotes.ts", "src/koyomi/sekkiNotes.ts"]);
    for (const f of files) {
      expect(PHRASE_FILES.test(`/x/${f}`)).toBe(true);
      const src = readFileSync(f, "utf8");
      const out = breakSource(src);
      expect(out.replaceAll("\\u200B", "")).toBe(src);
      expect(out).not.toBe(src);
    }
    expect(PHRASE_FILES.test("/x/src/koyomi/kouNotes/sources.ts")).toBe(false);
  });
});
