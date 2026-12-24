// 言葉の層の共通の部品（言葉の成立条件の共通仕様 第 3 版 5・7 章）：三値のまとめ、縮退の検査と並び。
// 反証の試験 WT-03・11・12 を部品で確かめる。差の範囲の判定（6 章、WT-09・10）の部品 range.ts は、どの言葉も使っていなかったので外した（R4-15）。
// 高い・低いの向きは X1 の directionOf（差の種類つき）が正本で、言葉は値の種類の条件で照らす（maxNear・minLow の試験）。同程度の言葉を足すときに作り直す。
import { describe, expect, it } from "vitest";
import { type FallbackNode, fallbackErrors, firstSatisfied } from "../../shared/words/fallback";
import { type Verdict, allOf } from "../../shared/words/verdict";

describe("三値のまとめ（5 章）", () => {
  it("1 つでも不成立なら不成立、それ以外で不明があれば不明、全部成立なら成立", () => {
    expect(allOf(["satisfied", "violated", "unknown"])).toBe("violated");
    expect(allOf(["satisfied", "unknown"])).toBe("unknown");
    expect(allOf(["satisfied", "satisfied"])).toBe("satisfied");
    expect(allOf([])).toBe("satisfied");
  });
  it("WT-03：確かめられない条件を成立にも不成立にもしない（不明が 1 つでも残れば成立にしない）", () => {
    const all: Verdict[] = ["satisfied", "violated", "unknown"];
    for (const a of all) for (const b of all) {
      const v = allOf([a, b]);
      if (a === "unknown" || b === "unknown") expect(v).not.toBe("satisfied");
    }
  });
});


describe("縮退（7 章）", () => {
  const n = (id: string, ...fallbackIds: string[]): FallbackNode => ({ id, fallbackIds });
  it("登録の検査：無い縮退先、重なった ID", () => {
    expect(fallbackErrors([n("a", "b"), n("b")])).toEqual([]);
    expect(fallbackErrors([n("a", "x")])).toEqual(["a の縮退先 x が台帳に無い"]);
    expect(fallbackErrors([n("a"), n("a")])).toEqual(["言葉の ID が重なっている：a"]);
  });
  it("WT-12：循環は登録で断る（自分自身・2 つ・3 つ）", () => {
    expect(fallbackErrors([n("a", "a")])).toEqual(["縮退が循環している：a→a"]);
    expect(fallbackErrors([n("a", "b"), n("b", "a")])).toEqual(["縮退が循環している：a→b→a"]);
    expect(fallbackErrors([n("a", "b"), n("b", "c"), n("c", "a")])).toEqual(["縮退が循環している：a→b→c→a"]);
    expect(fallbackErrors([n("a", "b", "c"), n("b", "c"), n("c")])).toEqual([]);
  });
  it("WT-11：縮退先も判定し直し、成り立たなければさらに縮退、どれも成り立たなければ出さない", () => {
    const rules = new Map([n("a", "b"), n("b", "c"), n("c")].map((r) => [r.id, r]));
    const v = (ok: string[]) => (id: string): Verdict => (ok.includes(id) ? "satisfied" : "unknown");
    expect(firstSatisfied("a", rules, v(["a", "c"]))).toEqual({ id: "a", above: [], tried: ["a"] });
    expect(firstSatisfied("a", rules, v(["c"]))).toEqual({ id: "c", above: ["a", "b"], tried: ["a", "b", "c"] });
    expect(firstSatisfied("a", rules, v([]))).toEqual({ id: null, tried: ["a", "b", "c"] });
  });
  it("縮退先は ID の順に深さ優先。不成立でも縮退先を試す（否定の文は作らない）", () => {
    const rules = new Map([n("a", "b", "c"), n("b", "d"), n("c"), n("d")].map((r) => [r.id, r]));
    const judge = (id: string): Verdict => (id === "a" ? "violated" : id === "d" || id === "c" ? "satisfied" : "unknown");
    expect(firstSatisfied("a", rules, judge)).toEqual({ id: "d", above: ["a", "b"], tried: ["a", "b", "d"] });
  });
});
