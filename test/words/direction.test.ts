// 依存の向き（言葉の成立条件の共通仕様 第 3 版 1 章、判断 1 の条件）。
//   逆向き：事実と保証の正本（shared/wpe・shared/claims・shared/x1）は、言葉の層（shared/words）を、型も値も、間接にも読まない。
//   言葉の向き：shared/words が実行時に読むファイルの閉包（間接を含む）に、期間の集計の入口（publicPeriod）・
//     期間との比べの主張（claims/periodLow）・演算の実行（wpe/registry・wpe/ops/）を入れない（R6-06・R7-01・R7-02）。型だけの読み込みはよい。
// 読み方は正規表現でなく構文木（test/structure/graph.ts の analyzeFile：rolldown の parseAst）。
//   runtime … ふつうの import・export … from・export *・副作用だけの import・import("…")
//   type    … import type・export type、名前がすべて type の import（{ type X } だけの物も含む）
// 解けない相対の指定と、文字列でない import(式) は unresolved として落とす（見逃さない）。
import { relative } from "node:path";
import { describe, expect, it } from "vitest";
import { buildGraph, type Graph } from "../structure/graph";
import { sourceFiles } from "../wpe/calcSites";

const WORDS = /^shared\/words\//;
const FORBIDDEN = [/^shared\/wpe\/publicPeriod\.ts$/, /^shared\/claims\/periodLow\.ts$/, /^shared\/wpe\/registry\.ts$/, /^shared\/wpe\/ops\//];
const SOURCES = /^shared\/(wpe|claims|x1)\//;

/** start から kinds の線でたどれるファイルと、そこへ来た道（最初に見つけた 1 本）。 */
function reach(g: Pick<Graph, "edges">, start: string[], runtimeOnly: boolean): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const e of g.edges) if (!runtimeOnly || e.kind === "runtime") (out.get(e.from) ?? out.set(e.from, []).get(e.from)!).push(e.to);
  const path = new Map<string, string[]>(start.map((f) => [f, [f]]));
  const q = [...start];
  while (q.length) {
    const f = q.shift()!;
    for (const t of out.get(f) ?? []) if (!path.has(t)) (path.set(t, [...path.get(f)!, t]), q.push(t));
  }
  return path;
}

/** 言葉の向きの違反：閉包に入った禁じたファイルと、その道。 */
function wordsViolations(g: Graph): string[] {
  const p = reach(g, g.files.filter((f) => WORDS.test(f)), true);
  return [...p.entries()].filter(([f]) => FORBIDDEN.some((r) => r.test(f))).map(([, way]) => way.join(" → ")).sort();
}
/** 逆向きの違反：正本から（型も含めて）たどれる言葉の層のファイルと、その道。 */
function reverseViolations(g: Graph): string[] {
  const p = reach(g, g.files.filter((f) => SOURCES.test(f)), false);
  return [...p.entries()].filter(([f]) => WORDS.test(f)).map(([, way]) => way.join(" → ")).sort();
}

describe("言葉の層の依存の向き（構文木で、間接も含めて）", () => {
  const files = sourceFiles("shared").map((f) => relative(".", f)).sort();
  const g = buildGraph(files);

  it("shared の相対の読み込みは全部解ける（解けない物があると閉包が欠ける）", () => {
    expect(g.unresolved).toEqual([]);
  });
  it("正本（shared/wpe・shared/claims・shared/x1）は shared/words を型も値も間接にも読まない", () => {
    expect(reverseViolations(g)).toEqual([]);
  });
  it("shared/words の実行時の閉包に publicPeriod・claims/periodLow・wpe/registry・wpe/ops/ が入らない（R7-01・R7-02）", () => {
    expect(wordsViolations(g)).toEqual([]);
  });
  it("季節の暦の正本（seasonCalendar）は dates だけを読む（R7-01：演算へ戻る道を作らない）", () => {
    const p = reach(g, ["shared/seasonCalendar.ts"], true);
    expect([...p.keys()].sort()).toEqual(["shared/dates.ts", "shared/seasonCalendar.ts"]);
  });
});

// 見張りの自己試験（R7-T01〜T08）：偽のファイルの組で、抜け道ごとに見つかる・見つからないを確かめる。
describe("見張りが働く（偽のファイルで）", () => {
  const fake = (src: Record<string, string>): Graph => {
    const base: Record<string, string> = {
      "shared/wpe/ops/x.ts": "export const x = 1;\nexport type X = number;",
      "shared/wpe/publicPeriod.ts": "export const aggregateOf = 1;",
      "shared/words/verdict.ts": "export const v = 1;",
      ...src,
    };
    return buildGraph(Object.keys(base).sort(), (p) => base[p]!);
  };
  const words = (src: string, extra: Record<string, string> = {}) => wordsViolations(fake({ "shared/words/a.ts": src, ...extra }));

  it("R7-T01 動的な import を見つける", () => {
    expect(words(`export const f = () => import("../wpe/ops/x");`)).toEqual(["shared/words/a.ts → shared/wpe/ops/x.ts"]);
  });
  it("R7-T02 export … from（再輸出）と export * を見つける", () => {
    expect(words(`export { x } from "../wpe/ops/x";`)).toHaveLength(1);
    expect(words(`export * from "../wpe/publicPeriod";`)).toHaveLength(1);
  });
  it("R7-T03 間のファイルを経た読み込みを見つける（道を出す）", () => {
    expect(words(`import { y } from "../mid";`, { "shared/mid.ts": `import { x } from "./wpe/ops/x";\nexport const y = x;` })).toEqual([
      "shared/words/a.ts → shared/mid.ts → shared/wpe/ops/x.ts",
    ]);
  });
  it("R7-T04 行頭の空白・複数行の import を見つける", () => {
    expect(words(`  import {\n    x,\n  } from "../wpe/ops/x";`)).toHaveLength(1);
  });
  it("R7-T05 副作用だけの import を見つける", () => {
    expect(words(`import "../wpe/ops/x";`)).toHaveLength(1);
  });
  it("R7-T06 import type は言葉の向きでは許す", () => {
    expect(words(`import type { X } from "../wpe/ops/x";`)).toEqual([]);
  });
  it("R7-T07 名前がすべて { type X } の import も型だけとして許す。値が 1 つでも混ざれば見つける", () => {
    expect(words(`import { type X } from "../wpe/ops/x";`)).toEqual([]);
    expect(words(`import { type X, x } from "../wpe/ops/x";`)).toHaveLength(1);
  });
  it("R7-T08 型だけの線の先の値の読み込みはたどらない（型は実行時に消える）", () => {
    expect(words(`import type { Y } from "../mid";`, { "shared/mid.ts": `import { x } from "./wpe/ops/x";\nexport type Y = typeof x;` })).toEqual([]);
  });
  it("逆向きは型も間接も見つける", () => {
    const g = fake({ "shared/claims/c.ts": `import type { M } from "../mid";`, "shared/mid.ts": `export type { V as M } from "./words/verdict";` });
    expect(reverseViolations(g)).toEqual(["shared/claims/c.ts → shared/mid.ts → shared/words/verdict.ts"]);
  });
  it("解けない相対の指定と、式の import(…) は unresolved に出る", () => {
    const g = fake({ "shared/words/a.ts": `import { z } from "./nope";\nconst p = "../wpe/ops/x";\nexport const f = () => import(p);` });
    expect(g.unresolved.map((u) => u.spec).sort()).toEqual(["(dynamic)", "./nope"]);
  });
});
