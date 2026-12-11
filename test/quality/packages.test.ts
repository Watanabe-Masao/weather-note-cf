import { describe, expect, it } from "vitest";
import { signedDiff } from "../../src/design/format";
import { hourDiff, pairDiff } from "../../src/hourCompareRead";
import { boardDiffCell } from "../../src/compareBoardRead";
import { diffSentence, summaryCells } from "../../src/ui/chartDiff";
import { checkMissingPair, COMMON } from "../support/packages/common";
import { checkDiff, DIFF } from "../support/packages/diff";
import { checkSentence, SENTENCE } from "../support/packages/sentence";

// 試験の層（docs/test-quality.md）：層 1 共通・層 2 型ごとのパッケージを、登録した関数に当てる。
// 失敗は関数ごとに別の試験として出る（何を壊しても落ちる大きな試験にしない）。

/** 型「差」と共通 C-a を当てる関数。none は欠けのときの「出さない」の形 */
const DIFF_TARGETS: { name: string; f: (a: unknown, b: unknown) => unknown; none: unknown }[] = [
  { name: "signedDiff（format.ts）", f: (a, b) => signedDiff(a, b, 1), none: "" },
  { name: "hourDiff（時刻ごとの読み取り、気温）", f: (a, b) => hourDiff("temp", "℃", a as number, b as number), none: "" },
  { name: "pairDiff（読み取りの対象と比較の差）", f: (a, b) => pairDiff(true, "temp", "℃", a as number, b as number), none: "" },
  { name: "boardDiffCell（比べる表の差の欄）", f: (a, b) => boardDiffCell(a as number, b as number, "℃", () => true).text, none: "—" },
  { name: "summaryCells（比べのまとめの行、上限なし）", f: (a, b) => summaryCells("max", a as number, b as number, 1).diff, none: "" },
];

describe("層 2 型「差」", () => {
  for (const t of DIFF_TARGETS) it(`${t.name}：${DIFF.checks.length} つの確かめ`, () => expect(checkDiff((a, b) => t.f(a, b)).join("\n")).toBe(""));
});

/** 型「値から文」を当てる関数（気温・桁 1・相手は「前年」にそろえる） */
const SENTENCE_TARGETS: { name: string; say: (a: number | null, b: number | null, future: boolean) => string | null }[] = [
  { name: "diffSentence（差の 1 文、グラフの読み取り）", say: (a, b, future) => diffSentence("最高気温", "℃", a, b, 1, "前年", future) },
];

describe("層 2 型「値から文」", () => {
  // 文は長いので、expect の比べ（途中で「…」に切られる）ではなく、外れた所をそのまま知らせる（壊して確かめるとき、誤答が見えるように）。
  for (const t of SENTENCE_TARGETS)
    it(`${t.name}：${SENTENCE.checks.length} つの確かめ`, () => {
      const errors = checkSentence(t.say);
      if (errors.length) throw new Error(errors.join("\n"));
    });
});

describe("層 1 共通 C-a（欠けを 0 として扱わない）", () => {
  for (const t of DIFF_TARGETS) it(`${t.name}`, () => expect(checkMissingPair(t.f, t.none).join("\n")).toBe(""));
});

// 確かめの確かめ：わざと誤った実装を、パッケージが落とすこと（docs/test-quality.md「試験の層」の工夫 1）
describe("確かめの確かめ（わざと誤った実装を落とす）", () => {
  const fmt = (d: number) => (d === 0 ? "±0.0" : d > 0 ? `+${d.toFixed(1)}` : `−${(-d).toFixed(1)}`);
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const good = (a: number, b: number) => fmt(r1(r1(a) - r1(b)));
  it("正しい実装は、差の型を通る", () => expect(checkDiff(good)).toEqual([]));
  it("引いてから丸める実装を、D-2 で落とす", () => expect(checkDiff((a, b) => fmt(r1(a - b))).join()).toMatch(/D-2/));
  it("符号を見ない実装を、D-1 で落とす", () => expect(checkDiff((a, b) => fmt(Math.abs(r1(r1(a) - r1(b))))).join()).toMatch(/D-1/));
  it("0 を空にする実装を、D-3 で落とす", () => expect(checkDiff((a, b) => (r1(a) === r1(b) ? "" : good(a, b))).join()).toMatch(/D-3/));
  it("欠けを 0 にする実装を、C-a で落とす", () => {
    const zero = (a: unknown, b: unknown) => good(Number(a ?? 0) || 0, Number(b ?? 0) || 0);
    expect(checkMissingPair(zero, "").join()).toMatch(/C-a/);
  });
  const say = (a: number | null, b: number | null, future: boolean) => {
    if (a == null || b == null) return `${b == null ? "前年の" : "この日の"}最高気温を確認できず、差は出せません`;
    const d = r1(r1(a) - r1(b));
    return d === 0 ? `最高気温はどちらも ${r1(a).toFixed(1)}℃` : `最高気温は前年より ${Math.abs(d).toFixed(1)}℃ ${d > 0 ? "高い" : "低い"}${future ? "見込み" : ""}`;
  };
  it("正しい実装は、値から文の型を通る", () => expect(checkSentence(say)).toEqual([]));
  it("向きを逆にする実装を、S-1 で落とす", () => expect(checkSentence((a, b, f) => say(b, a, f)?.replace("前年より", "前年より") ?? null).join()).toMatch(/S-1/));
  it("「見込み」を付け忘れる実装を、S-5 で落とす", () => expect(checkSentence((a, b) => say(a, b, false)).join()).toMatch(/S-5/));
  it("欠けを 0 として文にする実装を、S-6 で落とす", () => expect(checkSentence((a, b, f) => say(a ?? 0, b ?? 0, f)).join()).toMatch(/S-6/));
  it("欠けを「出さない」の形にしない実装を、C-a で落とす", () => {
    const keep = (a: unknown, b: unknown) => (a == null || b == null ? "—" : good(a as number, b as number));
    expect(checkMissingPair(keep, "").join()).toMatch(/C-a/);
  });
});

describe("パッケージの「確かめること」と「確かめられないこと」が書いてある", () => {
  for (const p of [COMMON, DIFF, SENTENCE]) it(p.name, () => {
    expect(p.checks.length).toBeGreaterThan(0);
    expect(p.cannot.length).toBeGreaterThan(0);
  });
});
