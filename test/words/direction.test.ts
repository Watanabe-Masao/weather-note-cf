// 依存の向き（言葉の成立条件の共通仕様 第 3 版 1 章、判断 1 の条件）。
//   逆向き：事実と保証の正本（shared/wpe・shared/claims・shared/x1）は、言葉の層（shared/words）を、型も値も、間接にも読まない。
//   言葉の向き：shared/words が実行時に読むファイルの閉包（間接を含む）に入ってよい正本（shared/wpe・claims・x1）のファイルは、
//     下の許す一覧だけ（R8-03、12/18 渡辺さん「許す一覧にし、op.ts は今は許す」）。期間の集計の入口（publicPeriod）・
//     期間との比べの主張（claims/periodLow）・演算の実行（wpe/registry・wpe/ops/）・系列や区間の平均の部品は入れない（R6-06・R7-01・R7-02）。
//     型だけの読み込みはよい。X1 の計算（x1/question・x1/claim）は 12/23 に外した：比べの状態は shared/x1/state.ts が作り、言葉は受け取るだけ。
//     op.ts は日付の確かめ validDay（claims/period・plan が読む）のために許す。validDay を dates へ移すと
//     全演算の指紋が変わるので、op.ts を次に触るときにまとめて移し、一覧から外す。
//   外のパッケージ：shared が読むパッケージは決まった一覧だけ（R8-02：パスの別名は external に入るので、ここで見つける）。
// 読み方は正規表現でなく構文木（test/structure/graph.ts の analyzeFile：rolldown の parseAst）。
//   runtime … ふつうの import・export … from・export *・副作用だけの import・import("…")
//   type    … import type・export type、名前がすべて type の import（{ type X } だけの物も含む）
// 解けない相対の指定と、文字列でない import(式) は unresolved として落とす（見逃さない）。
import { relative } from "node:path";
import { describe, expect, it } from "vitest";
import { buildGraph, type Graph } from "../structure/graph";
import { sourceFiles } from "../wpe/calcSites";

const WORDS = /^shared\/words\//;
const SOURCES = /^shared\/(wpe|claims|x1)\//;
/** 言葉の層の実行時の閉包に入ってよい正本のファイル（R8-03）。足すときは、そのファイルが演算の実行・集計・系列を作る部品を読まないことを確かめる。 */
export const WORDS_MAY_REACH = [
  "shared/claims/period.ts", // claimKeyText（主張の鍵の文字）
  "shared/claims/plan.ts",
  "shared/claims/rules.ts",
  "shared/claims/types.ts",
  "shared/wpe/ledger.ts",
  "shared/wpe/op.ts", // validDay のため（今は許す。上の説明）
  "shared/wpe/types.ts",
  "shared/wpe/vars.ts",
];
/** shared が読んでよい外のパッケージ（R8-02）。 */
const SHARED_PACKAGES = ["astronomy-engine"];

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

/** 言葉の向きの違反：閉包に入った、許す一覧の外の正本のファイルと、その道。 */
function wordsViolations(g: Graph, allow: readonly string[] = WORDS_MAY_REACH): string[] {
  const p = reach(g, g.files.filter((f) => WORDS.test(f)), true);
  return [...p.entries()].filter(([f]) => SOURCES.test(f) && !allow.includes(f)).map(([, way]) => way.join(" → ")).sort();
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
  it("shared/words の実行時の閉包に入る正本のファイルは、許す一覧だけ（R7-01・R7-02・R8-03）", () => {
    expect(wordsViolations(g)).toEqual([]);
  });
  it("許す一覧は、実際に届いている物だけ（使わなくなった物を残さない）", () => {
    const p = reach(g, g.files.filter((f) => WORDS.test(f)), true);
    expect(WORDS_MAY_REACH.filter((f) => !p.has(f))).toEqual([]);
  });
  it("許す一覧に、集計の入口・比べの主張・演算の実行・系列や区間の部品が無い", () => {
    expect(WORDS_MAY_REACH.filter((f) => /publicPeriod|periodLow|registry|\/ops\/|series|censored|claims\/day\.ts|public\.ts|gate/.test(f))).toEqual([]);
  });
  it("shared が読む外のパッケージは決まった一覧だけ（R8-02：パスの別名を使えばここで落ちる）", () => {
    expect([...new Set(files.flatMap((f) => g.facts[f]!.external))].sort()).toEqual(SHARED_PACKAGES);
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
  it("R8-03 許す一覧の外の正本のファイル（例：系列の部品）に届けば見つける", () => {
    expect(words(`import { s } from "../wpe/series";`, { "shared/wpe/series.ts": "export const s = 1;" })).toEqual(["shared/words/a.ts → shared/wpe/series.ts"]);
  });
  it("R8-01 型の中の import(\"…\").X を型の線として拾う（逆向きで見つかり、言葉の向きでは許す）", () => {
    const g = fake({ "shared/claims/c.ts": `export type T = import("../words/verdict").V;` });
    expect(reverseViolations(g)).toEqual(["shared/claims/c.ts → shared/words/verdict.ts"]);
    expect(words(`export type T = import("../wpe/ops/x").X;`)).toEqual([]);
  });
  it("R8-02 パスの別名・知らないパッケージは external に出る", () => {
    const g = fake({ "shared/words/a.ts": `import { x } from "@/wpe/ops/x";` });
    expect(g.facts["shared/words/a.ts"]!.external).toEqual(["@/wpe"]);
  });
  it("R8-04 require・import = require は実行時の線、式の require・new URL(式)・import.meta.glob は unresolved", () => {
    expect(words(`const r = require("../wpe/ops/x");`)).toHaveLength(1);
    expect(words(`import r = require("../wpe/ops/x");`)).toHaveLength(1);
    const g = fake({ "shared/words/a.ts": `const p = "x";\nconst a = require(p);\nconst u = new URL(p, import.meta.url);\nconst m = import.meta.glob("../wpe/ops/*.ts");` });
    expect(g.unresolved.map((u) => u.spec).sort()).toEqual(["(import.meta.glob)", "(new URL)", "(require)"]);
  });
  it("解けない相対の指定と、式の import(…) は unresolved に出る", () => {
    const g = fake({ "shared/words/a.ts": `import { z } from "./nope";\nconst p = "../wpe/ops/x";\nexport const f = () => import(p);` });
    expect(g.unresolved.map((u) => u.spec).sort()).toEqual(["(dynamic)", "./nope"]);
  });
});
