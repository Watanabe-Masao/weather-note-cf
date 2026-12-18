// 言葉の層の共通の部品（言葉の成立条件の共通仕様 第 3 版 5〜7 章）：三値のまとめ、差の範囲の判定、縮退の検査と並び。
// 反証の試験 WT-03・09・10・11・12 を部品で確かめる。
import { describe, expect, it } from "vitest";
import { type FallbackNode, fallbackErrors, firstSatisfied } from "../../shared/words/fallback";
import { HIGHER, LOWER, SAME, rangeOf, within } from "../../shared/words/range";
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

describe("差の範囲（6 章）", () => {
  it("種類から範囲：確定は点、下限は上に開く、上限は下に開く。推定・不明・数でない値は決まらない", () => {
    expect(rangeOf("fixed", 1.5)).toEqual({ lo: 1.5, hi: 1.5 });
    expect(rangeOf("lower", 1.5)).toEqual({ lo: 1.5, hi: Infinity });
    expect(rangeOf("upper", -2)).toEqual({ lo: -Infinity, hi: -2 });
    expect([rangeOf("estimate", 1), rangeOf("unknown", 1), rangeOf("fixed", null), rangeOf("fixed", NaN)]).toEqual([null, null, null, null]);
  });
  it("高い・低い・同じの基本", () => {
    expect(within(rangeOf("fixed", 3), HIGHER)).toBe("satisfied");
    expect(within(rangeOf("fixed", 3), LOWER)).toBe("violated");
    expect(within(rangeOf("fixed", 0), SAME)).toBe("satisfied");
    expect(within(rangeOf("fixed", 0), HIGHER)).toBe("violated");
    expect(within(rangeOf("fixed", 0.1), SAME)).toBe("violated");
  });
  it("WT-09：範囲が 0 をまたげば、高い・低いのどちらも成立にしない", () => {
    const r = { lo: -3, hi: 2 };
    expect([within(r, HIGHER), within(r, LOWER), within(r, SAME)]).toEqual(["unknown", "unknown", "unknown"]);
  });
  it("下限・上限：正の下限は高い、0 の下限は高いとは言えない、負の上限は低い", () => {
    expect(within(rangeOf("lower", 0.6), HIGHER)).toBe("satisfied");
    expect(within(rangeOf("lower", 0), HIGHER)).toBe("unknown");
    expect(within(rangeOf("lower", 0), LOWER)).toBe("violated");
    expect(within(rangeOf("upper", -0.4), LOWER)).toBe("satisfied");
    expect(within(rangeOf("upper", 0), SAME)).toBe("unknown");
  });
  it("WT-10：範囲全体が同程度の幅の中なら成立（幅は試験の中の仮の線 ±0.5）", () => {
    const near = { lo: -0.5, hi: 0.5 };
    expect(within({ lo: -0.2, hi: 0.2 }, near)).toBe("satisfied");
    expect(within({ lo: -0.2, hi: 0.8 }, near)).toBe("unknown");
    expect(within({ lo: 0.6, hi: 0.8 }, near)).toBe("violated");
    expect(within({ lo: 0.5, hi: 0.5 }, near)).toBe("satisfied");
    expect(within({ lo: 0.5, hi: 0.5 }, { ...near, hiOpen: true })).toBe("violated");
  });
  it("決まらない範囲は不明", () => {
    expect(within(null, HIGHER)).toBe("unknown");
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
    expect(firstSatisfied("a", rules, v(["a", "c"]))).toEqual({ id: "a", step: 0, tried: ["a"] });
    expect(firstSatisfied("a", rules, v(["c"]))).toEqual({ id: "c", step: 2, tried: ["a", "b", "c"] });
    expect(firstSatisfied("a", rules, v([]))).toEqual({ id: null, tried: ["a", "b", "c"] });
  });
  it("縮退先は ID の順に深さ優先。不成立でも縮退先を試す（否定の文は作らない）", () => {
    const rules = new Map([n("a", "b", "c"), n("b", "d"), n("c"), n("d")].map((r) => [r.id, r]));
    const judge = (id: string): Verdict => (id === "a" ? "violated" : id === "d" || id === "c" ? "satisfied" : "unknown");
    expect(firstSatisfied("a", rules, judge)).toEqual({ id: "d", step: 2, tried: ["a", "b", "d"] });
  });
});
