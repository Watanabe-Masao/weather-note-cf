// 素通りの型の見張り（scripts/silent-types.mjs）の、読み方と判定。1 つずつ足して型の検査を回す本番は CI の check が別に回す。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { allStates, judge, LEDGER, statesIn } from "../../scripts/silent-types.mjs";

type State = { id: string; name: string; add: string | null; end: number; def: string };
const read = (text: string): State[] => statesIn("a.ts", text);
const added = (text: string) => read(text).map((s) => (s.add ? text.slice(0, s.end) + s.add + text.slice(s.end) : null));

describe("状態の型を見つけて、状態を足す", () => {
  it.each([
    ["字だけの状態", 'export type A = "x" | "y";', 'export type A = "x" | "y" | "zz_new_A";'],
    ["1 つだけの状態", 'export type A = "x";', 'export type A = "x" | "zz_new_A";'],
    ["目印の欄を持つ状態", 'export type A =\n  // 字の | と ; は数えない\n  | { kind: "x"; v: "p" | "q" }\n  | { kind: "y" };', 'export type A =\n  // 字の | と ; は数えない\n  | { kind: "x"; v: "p" | "q" }\n  | { kind: "y" } | { kind: "zz_new_A" };'],
    ["共通の欄と組んだ状態", 'export type A = B & ({ kind: "x" } | { kind: "y" });', 'export type A = B & ({ kind: "x" } | { kind: "y" } | { kind: "zz_new_A" });'],
    ["型の引数を持つ状態", 'export type A<T> = { kind: "x"; v: T } | null;', 'export type A<T> = { kind: "x"; v: T } | null | { kind: "zz_new_A" };'],
  ])("%s", (_, before, after) => expect(added(before)).toEqual([after]));
  it("状態でない型は数えない", () => expect(read("export type A = { v: number };\nexport type B = string;")).toEqual([]));
  it("足し方の分からない形は、黙って飛ばさず返す", () => expect(added("export type A = B | C;")).toEqual([null]));
  it("見ていない形の型は、いまのこの 5 つだけ（増えたら、見られる形に書くか、道具に読み方を足す）", () =>
    expect(allStates().filter((s: State) => !s.add).map((s: State) => s.name)).toEqual(["VisibilityState", "RainBand", "SourcePart", "ClaimKey", "UnknownWhy"]));
});

describe("一覧との比べ", () => {
  const states = [{ id: "a", def: "1" }, { id: "b", def: "1" }];
  const ids = (silent: string[], ledger: object, base: object | null = null) => judge(states, silent, ledger, base).problems.map((p: string) => p.split("：")[0]);
  it("一覧どおりなら通る", () => expect(ids(["a"], { a: { def: "1" } }, { a: { def: "1" } })).toEqual([]));
  it("一覧に無い素通りは落ちる", () => expect(ids(["a", "b"], { a: { def: "1" } })).toEqual(["b"]));
  it("定義を変えて素通りのままなら落ちる", () => expect(ids(["a"], { a: { def: "0" } })).toEqual(["a"]));
  it("一覧の def を書き換えても、手で足しても、main と違えば落ちる", () => {
    expect(ids(["a"], { a: { def: "1" } }, { a: { def: "0" } })).toEqual(["a"]);
    expect(ids(["b"], { b: { def: "1" } }, {})).toEqual(["b"]);
  });
  it("わけを書けば残せる。空のわけでは残せない", () => {
    expect(ids(["b"], { b: { def: "0", why: "読む側で分けない" } }, {})).toEqual([]);
    expect(ids(["b"], { b: { def: "0", why: " " } }, {})).toEqual(["b"]);
  });
  it("もう止まる型と、もう無い型は、一覧から外すまで落ちる", () => expect(ids([], { a: { def: "1" }, gone: { def: "1" } })).toEqual(["a", "gone"]));
});

it("一覧の型は、いまもある", () => {
  const now = new Set(allStates().map((s: State) => s.id));
  expect(Object.keys(JSON.parse(readFileSync(LEDGER, "utf8"))).filter((id) => !now.has(id))).toEqual([]);
});
