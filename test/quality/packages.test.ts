import { describe, expect, it } from "vitest";
import { signedDiff } from "../../src/design/format";
import { hourDiff, pairDiff } from "../../src/hourCompareRead";
import { boardDiffCell } from "../../src/compareBoardRead";
import { summaryCells } from "../../src/ui/chartDiff";
import { checkMissingPair, COMMON } from "../support/packages/common";
import { checkDiff, DIFF } from "../support/packages/diff";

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
  it("欠けを「出さない」の形にしない実装を、C-a で落とす", () => {
    const keep = (a: unknown, b: unknown) => (a == null || b == null ? "—" : good(a as number, b as number));
    expect(checkMissingPair(keep, "").join()).toMatch(/C-a/);
  });
});

describe("パッケージの「確かめること」と「確かめられないこと」が書いてある", () => {
  for (const p of [COMMON, DIFF]) it(p.name, () => {
    expect(p.checks.length).toBeGreaterThan(0);
    expect(p.cannot.length).toBeGreaterThan(0);
  });
});
