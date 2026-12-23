// わざと壊す一覧（breaks.json）が古くなったら落とす。見る物と見ない物は breaksList.ts の頭に書いた。
// 比べなどの台帳の同じ見張りは test/quality/ledger-finds.test.ts。
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type Break, staleBreaks, titlesIn } from "./breaksList";

const breaks = (JSON.parse(readFileSync("test/wpe/breaks.json", "utf8")) as { breaks: Break[] }).breaks;

describe("わざと壊す一覧は、今のコードと今の試験に当たる", () => {
  it("一覧を読めている（空なら、読み方が壊れている）", () => {
    expect(breaks.length).toBeGreaterThan(0);
  });
  it("壊す所が 1 か所に決まり、走らせる試験と、落ちるはずの試験の名前が今もある", () => {
    const bad = staleBreaks(breaks, (p) => (existsSync(p) ? readFileSync(p, "utf8") : null));
    // 守りが別の所へ移っていたら、行の書き換えで済ませず、移った先を壊す形に直す（docs/thread-rules.md「道を移したら、守りも移す」）。
    // 直したら npm run wpe-breaks -- <id> で、壊すと落ちることを確かめる。
    if (bad.length) throw new Error(`test/wpe/breaks.json が古い（${bad.length} 件）。守りが移った先を壊す形に直し、npm run wpe-breaks -- <id> で確かめる：\n${bad.join("\n")}`);
  });
});

describe("見張りが働く（偽の一覧で）", () => {
  const files: Record<string, string> = {
    "a.ts": "const x = 1;\nconst y = 1;",
    "a.test.ts": 'describe("組", () => { it("欠けを数えない", () => {}); it.each([1])(`${1} 日の印`, () => {}); });',
  };
  const ok: Break = { id: "Z1", kind: "", file: "a.ts", from: "x = 1", to: "x = 2", tests: ["a.test.ts"], expect: "欠けを" };
  const stale = (...o: Partial<Break>[]) => staleBreaks(o.map((x) => ({ ...ok, ...x })), (p) => files[p] ?? null);

  it("当たる物は何も言わない", () => {
    expect(stale({}, { id: "Z2", expect: "日の印" })).toEqual([]);
  });
  it("壊す所が 0 か所・2 か所・空の文字なら見つける", () => {
    expect(stale({ from: "z = 1" })).toEqual(["Z1：壊す所の文字が 0 か所（1 か所のはず。a.ts）"]);
    expect(stale({ from: " = 1" })).toEqual(["Z1：壊す所の文字が 2 か所（1 か所のはず。a.ts）"]);
    expect(stale({ from: "" })).toHaveLength(1);
  });
  it("ファイル・試験が無い、何も壊さない、同じ id を見つける", () => {
    expect(stale({ file: "gone.ts" })).toEqual(["Z1：壊すファイルが無い（gone.ts）"]);
    expect(stale({ tests: ["a.test.ts", "gone.test.ts"] })).toEqual(["Z1：走らせる試験のファイルが無い（gone.test.ts）"]);
    expect(stale({ to: ok.from })).toEqual(["Z1：壊す前と後が同じ（何も壊さない）"]);
    expect(stale({}, {})).toEqual(["Z1：同じ id が 2 つある"]);
  });
  it("落ちるはずの試験の名前が変わった・空なら見つける", () => {
    expect(stale({ expect: "前の名前" })).toEqual(["Z1：落ちるはずの試験の名前「前の名前」が、走らせる試験に無い"]);
    expect(stale({ expect: "" })).toEqual(["Z1：落ちるはずの試験の名前（expect）が空"]);
  });
  it("試験の名前は、it・it.fails・it.each・describe の文字から読む（コメントや本文の文字は読まない）", () => {
    expect(titlesIn("b.test.ts", 'it.fails("甲", () => { expect("乙").toBe(1); }); // it("丙")')).toEqual(["甲"]);
  });
  it("名前を表から組み立てる試験は、表の文字も名前の材料として読む（表の行の名前が変われば見つかる）", () => {
    const src = 'const X = [{ name: "弱まる雨" }]; // 強まる雨\nfor (const x of X) it(`例：${x.name}`, () => {});';
    expect(titlesIn("c.test.ts", src)).toEqual(["例：…", "弱まる雨"]);
  });
});
