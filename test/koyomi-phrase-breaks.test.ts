// 候と節気の話の本文を文節の切れ目でだけ折る変換（phraseBreaks.ts、12/22 渡辺さん「B. BudouX を組み立てのときだけ使う」）。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BREAK, breakLine, breakSource, PHRASE_FILES } from "../phraseBreaks";
import { KOU_NOTES } from "../src/koyomi/kouNotes";
import { SEKKI_LIGHT } from "../src/koyomi/sekkiLight";
import { SEKKI_NOTES, SEKKI_SHORT } from "../src/koyomi/sekkiNotes";
import { JOIN } from "../src/ui/phrase/join";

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
    const files = ["fuyu", "kan", "haru", "natsu", "aki"].map((f) => `src/koyomi/kouNotes/${f}.ts`).concat(["src/koyomi/kouNotes.ts", "src/koyomi/sekkiNotes.ts", "src/koyomi/koyomiAsk.ts"]);
    for (const f of files) {
      expect(PHRASE_FILES.test(`/x/${f}`)).toBe(true);
      const src = readFileSync(f, "utf8");
      const out = breakSource(src);
      expect(out.replaceAll("\\u200B", "")).toBe(src);
      expect(out).not.toBe(src);
    }
    expect(PHRASE_FILES.test("/x/src/koyomi/kou.ts")).toBe(false);
  });
  // 画面に出る本文の側から数える（変換の書き方からではなく）。keep-all は、切れ目の漏れた文を変換の前より悪くするので、1 行も漏らさない。
  it("暦の本文で画面に出る行は、共有の一文・差し込み・節気の一言・昼の光の一瞬も含めて、どれも切れ目が入る", () => {
    const files = ["kouNotes/fuyu", "kouNotes/kan", "kouNotes/haru", "kouNotes/natsu", "kouNotes/aki", "kouNotes/sources", "kouNotes", "sekkiNotes", "sekkiLight"].map((f) => `src/koyomi/${f}.ts`);
    const built = files.map((f) => (PHRASE_FILES.test(`/x/${f}`) ? breakSource(readFileSync(f, "utf8")) : readFileSync(f, "utf8"))).join("\n");
    const shown = [
      ...Object.values(KOU_NOTES).flatMap((n) => [n.turn ?? "", n.origin.text, ...n.parts.map((p) => p.text)]),
      ...Object.values(SEKKI_NOTES).flatMap((ps) => ps.map((p) => p.text)),
      ...Object.values(SEKKI_SHORT),
      ...Object.values(SEKKI_LIGHT).flatMap((l) => [...l.scene, ...l.find, l.turn]),
    ].flatMap((t) => t.split("\n")).filter((t) => t && !/^［.*］$/.test(t));
    expect(shown.length).toBeGreaterThan(700);
    const missed = shown.filter((t) => !breakLine(t).includes(BREAK) || !built.includes(breakLine(t).replaceAll(BREAK, "\\u200B")) || built.includes(t));
    expect(missed).toEqual([]);
  });
  it("語の途中（はためく・さなぎ など）と、かっこの中には切れ目を入れない。読点・句点のあとには必ず入れる", () => {
    for (const w of JOIN) expect(breakLine(`風を受けて${w}、その音。`)).toContain(w);
    expect(cut("春いちばんに飛ぶ紋白蝶は、冬を越したさなぎから生まれた蝶です。").some((c) => c.includes("さなぎ"))).toBe(true);
    expect(cut("中国の暦では、ここは「水始氷」、水が凍り始める候でした。")).toContain("「水始氷」、");
    expect(cut("井戸の水が枯れ始めるころ、という見方もあります。").some((c) => c.endsWith("ころ、"))).toBe(true); // BudouX だけでは「ころ、という」が 1 つになる
  });
});
