// 構造の計測と基準値（構造と正本管理の見直し B・段階 S1）。分岐・使われ方などは警告だけ：基準より悪くなっても落とさず、差を書き出す。
// 落とすのは、解析器そのものが正しく読めないとき（反証の試験、R-22）、基準値の循環にわけが無いとき、
// 読み込んだ時点の循環ができたとき（12/25 rd-27。後から読む import だけを通る輪は、読み込みの順の問題にならないので警告のまま）。
//   基準を作り直す：STRUCTURE_WRITE=1 npx vitest run test/structure/structure.test.ts
//   差を PR の Summary に書く：STRUCTURE_OUT="$GITHUB_STEP_SUMMARY"（CI の check から）
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { relative } from "node:path";
import { sourceFiles } from "../wpe/calcSites";
import { appGraph, buildGraph, cycleEdges, cycles, fans, type Graph, layerCrossings, OUTSIDE_ROOTS, STRUCTURE_ROOTS, unusedFiles } from "./graph";
import { mayWrite } from "../support/golden";

const BASELINE = "test/structure/baseline.json";

// ---- 解析器の反証の試験（R-22）：読み落とすと「循環 0・層の違反 0」が信用できなくなる ----------------------
const fixture = (files: Record<string, string>): Graph => buildGraph(Object.keys(files), (p) => files[p]);

describe("構造の解析器が読めること（反証の試験）", () => {
  it("ふつうの import、型だけの import、副作用の import、後から読む import を分けて読む", () => {
    const g = fixture({
      "src/a.ts": `import { b } from "./b"; import type { C } from "./c"; import { type D } from "./d"; import "./e"; export const a = () => import("./f");`,
      "src/b.ts": "export const b = 1;",
      "src/c.ts": "export type C = 1;",
      "src/d.ts": "export type D = 1;",
      "src/e.ts": "",
      "src/f.ts": "export default 1;",
    });
    const by = Object.fromEntries(g.edges.map((e) => [e.to, e.kind + (e.lazy ? "+lazy" : "")]));
    expect(by).toEqual({ "src/b.ts": "runtime", "src/c.ts": "type", "src/d.ts": "type", "src/e.ts": "runtime", "src/f.ts": "runtime+lazy" });
  });

  it("re-export とまとめ役のファイル（barrel）、index・.js の指定を通して依存を追う", () => {
    const g = fixture({
      "src/use.ts": `import { x } from "./lib"; import { y } from "./y.js";`,
      "src/lib/index.ts": `export * from "./x"; export { z } from "./z"; export type { T } from "./t";`,
      "src/lib/x.ts": "export const x = 1;",
      "src/lib/z.ts": "export const z = 1;",
      "src/lib/t.ts": "export type T = 1;",
      "src/y.ts": "export const y = 1;",
    });
    expect(g.edges.map((e) => `${e.from}>${e.to}:${e.kind}`).sort()).toEqual([
      "src/lib/index.ts>src/lib/t.ts:type",
      "src/lib/index.ts>src/lib/x.ts:runtime",
      "src/lib/index.ts>src/lib/z.ts:runtime",
      "src/use.ts>src/lib/index.ts:runtime",
      "src/use.ts>src/y.ts:runtime",
    ]);
  });

  it("いくつものファイルの循環を見つけ、型だけの線は実行時の循環に数えない", () => {
    const g = fixture({
      "src/a.ts": `import "./b";`,
      "src/b.ts": `import "./c";`,
      "src/c.ts": `import "./a";`,
      "src/p.ts": `import type { Q } from "./q"; export type P = 1;`,
      "src/q.ts": `import type { P } from "./p"; export type Q = 1;`,
    });
    expect(cycles(g)).toEqual([["src/a.ts", "src/b.ts", "src/c.ts"]]);
    expect(cycles(g, "type")).toEqual([["src/p.ts", "src/q.ts"]]);
    // 後から読む import だけでつながる輪は、実行時の輪には入るが、読み込んだ時点の輪（eager）には入らない。
    const lazy = fixture({ "src/m.ts": `export const s = () => import("./s");`, "src/s.ts": `import { s } from "./m";` });
    expect(cycles(lazy)).toEqual([["src/m.ts", "src/s.ts"]]);
    expect(cycles(lazy, "eager")).toEqual([]);
  });

  it("許した循環が広がったら、構成の違いとして見える（R-18）", () => {
    const before = fixture({ "src/a.ts": `import "./b";`, "src/b.ts": `import "./a";`, "src/c.ts": "" });
    const after = fixture({ "src/a.ts": `import "./b";`, "src/b.ts": `import "./c";`, "src/c.ts": `import "./a";` });
    expect(cycles(before)).toEqual([["src/a.ts", "src/b.ts"]]);
    expect(cycles(after)).toEqual([["src/a.ts", "src/b.ts", "src/c.ts"]]);
    expect(diffCycles([{ members: ["src/a.ts", "src/b.ts"], edges: cycleEdges(before, ["src/a.ts", "src/b.ts"]) }], after)).toEqual([
      "循環が変わった：src/a.ts, src/b.ts, src/c.ts（基準：src/a.ts, src/b.ts）",
    ]);
  });

  it("解決できない相対の指定・文字でない import(…) は見逃さず「解析できなかった」に出す", () => {
    const g = fixture({ "src/a.ts": `import { x } from "./nope"; const m = "./b"; export const f = () => import(m);`, "src/b.ts": "" });
    expect(g.unresolved).toEqual([
      { from: "src/a.ts", spec: "./nope" },
      { from: "src/a.ts", spec: "(dynamic)" },
    ]);
  });

  it("層をまたぐ読み込みを見つける（型だけの読み込みも）", () => {
    const g = fixture({
      "shared/s.ts": `import type { U } from "../src/u";`,
      "src/u.ts": `import { w } from "../worker/src/w"; export type U = 1;`,
      "worker/src/w.ts": `import { s } from "../../shared/s"; export const w = 1;`,
    });
    expect(layerCrossings(g)).toEqual(["shared/s.ts -> src/u.ts (type)", "src/u.ts -> worker/src/w.ts (runtime)"]);
  });

  it("new URL(\"./x.ts\", import.meta.url)（Web Worker）を依存として読む（knip との比べで見つかった読み落とし）", () => {
    const g = fixture({ "src/a.ts": `export const w = () => new Worker(new URL("./w.ts", import.meta.url), { type: "module" }); const u = new URL(location.href);`, "src/w.ts": "" });
    expect(g.edges).toEqual([{ from: "src/a.ts", to: "src/w.ts", kind: "runtime", lazy: true }]);
  });

  it("入口から届かないファイルを、外（試験・研究）だけが使うものと、どこからも使われないものに分ける", () => {
    const app = fixture({ "src/main.tsx": `import "./a";`, "src/a.ts": "", "src/b.ts": `import "./c";`, "src/c.ts": "", "src/t.ts": "" });
    const outside = fixture({ "test/x.test.ts": `import "../src/t";`, "src/t.ts": "" });
    expect(unusedFiles(app, { files: ["test/x.test.ts"], edges: outside.edges }, ["src/main.tsx"])).toEqual({ onlyOutside: ["src/t.ts"], unused: ["src/b.ts", "src/c.ts"] });
  });

  it("パッケージは外の依存として分けて数え、関数ごとの分岐を数える", () => {
    const g = fixture({
      "src/a.ts": `import React from "react"; import { q } from "@tanstack/react-query/x";
export function f(x: number) { if (x > 1 && x < 3) return x ? 1 : 2; for (const _ of [1]) {} switch (x) { case 1: break; default: } }`,
    });
    expect(g.facts["src/a.ts"].external).toEqual(["@tanstack/react-query", "react"]);
    expect(g.facts["src/a.ts"].branches).toEqual({ f: 5 }); // if・&&・三項・for・case 1（default は数えない）
  });
});

// ---- 基準値と差（いまは警告だけ） ----------------------------------------------------------------
interface Baseline {
  roots: string[];
  files: number;
  lines: number;
  edges: { runtime: number; type: number };
  /** 今ある循環（実行時）：構成で固定する。why は許す理由（R-18）。 */
  cycles: { members: string[]; edges: string[]; why?: string }[];
  layerCrossings: string[];
  unresolved: string[];
  external: string[];
  /** 入口（src/main.tsx・worker/src/index.ts）から届かないファイル。onlyOutside は試験・研究だけが使う。 */
  unusedFiles: { onlyOutside: string[]; unused: string[] };
  /** ファイルごと：行数・いちばん分岐の多い関数の分岐の数・読まれる数・読む数。 */
  perFile: Record<string, { lines: number; maxBranches: number; in: number; out: number }>;
}

const outsideGraph = (): Graph => {
  const files = OUTSIDE_ROOTS.flatMap((r) => sourceFiles(r)).map((f) => relative(".", f)).filter((f) => !f.includes("/fixtures/"));
  return buildGraph(files, undefined, { disk: true });
};

export function measure(g: Graph, outside: Pick<Graph, "files" | "edges"> = outsideGraph()): Baseline {
  const f = fans(g);
  const perFile: Baseline["perFile"] = {};
  for (const file of g.files) {
    const b = Object.values(g.facts[file].branches);
    perFile[file] = { lines: g.facts[file].lines, maxBranches: b.length ? Math.max(...b) : 0, in: f[file].in, out: f[file].out };
  }
  return {
    roots: STRUCTURE_ROOTS,
    files: g.files.length,
    lines: g.files.reduce((a, x) => a + g.facts[x].lines, 0),
    edges: { runtime: g.edges.filter((e) => e.kind === "runtime").length, type: g.edges.filter((e) => e.kind === "type").length },
    cycles: cycles(g).map((members) => ({ members, edges: cycleEdges(g, members) })),
    layerCrossings: layerCrossings(g),
    unusedFiles: unusedFiles(g, outside),
    unresolved: g.unresolved.map((u) => `${u.from}: ${u.spec}`).sort(),
    external: [...new Set(g.files.flatMap((x) => g.facts[x].external))].sort(),
    perFile,
  };
}

/** 循環の構成の違い（新しい循環・広がった循環・線が増えた循環）。 */
export function diffCycles(base: Baseline["cycles"], g: Pick<Graph, "files" | "edges">): string[] {
  const out: string[] = [];
  for (const members of cycles(g)) {
    const same = base.find((c) => c.members.join() === members.join());
    if (same) {
      const added = cycleEdges(g, members).filter((e) => !same.edges.includes(e));
      if (added.length) out.push(`循環の中の線が増えた：${added.join("、")}`);
      continue;
    }
    const overlap = base.find((c) => c.members.some((m) => members.includes(m)));
    out.push(overlap ? `循環が変わった：${members.join(", ")}（基準：${overlap.members.join(", ")}）` : `新しい循環：${members.join(", ")}`);
  }
  return out;
}

/** 基準より悪くなった所（警告）。良くなった所は「基準を締める」候補として別に返す。 */
export function compare(base: Baseline, now: Baseline, g: Graph): { worse: string[]; better: string[] } {
  const worse = [...diffCycles(base.cycles, g)];
  const better: string[] = [];
  const add = (label: string, b: string[], n: string[]) => {
    for (const x of n) if (!b.includes(x)) worse.push(`${label}：${x}`);
    for (const x of b) if (!n.includes(x)) better.push(`${label}がなくなった：${x}`);
  };
  add("層をまたぐ読み込み", base.layerCrossings, now.layerCrossings);
  add("解析できなかった import", base.unresolved, now.unresolved);
  add("外のパッケージ", base.external, now.external);
  add("どこからも使われないファイル", base.unusedFiles?.unused ?? [], now.unusedFiles.unused);
  add("試験・研究だけが使うファイル", base.unusedFiles?.onlyOutside ?? [], now.unusedFiles.onlyOutside);
  for (const c of base.cycles) if (!now.cycles.some((x) => x.members.join() === c.members.join())) better.push(`循環がなくなった：${c.members.join(", ")}`);
  for (const [file, n] of Object.entries(now.perFile)) {
    const b = base.perFile[file];
    if (!b) continue;
    if (n.maxBranches > b.maxBranches) worse.push(`分岐が増えた：${file}（${b.maxBranches} → ${n.maxBranches}）`);
  }
  return { worse, better };
}

describe("読み込んだ時点の循環", () => {
  it("1 つも無い（落ちたら、互いに読む物を 3 つ目のファイルへ出す）", () => {
    expect(cycles(appGraph(), "eager").map((c) => c.join(", "))).toEqual([]);
  }, 30_000);
});

describe("構造の基準値（警告だけ）", () => {
  it("今のコードを計測し、基準値と比べる（悪くなっても落とさず書き出す）", () => {
    const t0 = performance.now();
    const g = appGraph();
    const now = measure(g);
    const ms = Math.round(performance.now() - t0);
    if (mayWrite(BASELINE, "STRUCTURE_WRITE")) {
      const prev = existsSync(BASELINE) ? (JSON.parse(readFileSync(BASELINE, "utf8")) as Baseline) : null;
      // 許す理由は人が書く：作り直しても消さない（同じ輪が広がったときも引き継ぐ。まったく新しい輪には無いので、下で落ちる）。
      now.cycles = now.cycles.map((c) => ({ ...c, why: prev?.cycles.find((p) => p.members.some((m) => c.members.includes(m)))?.why }));
      writeFileSync(BASELINE, JSON.stringify(now, null, 1) + "\n");
    }
    const base = JSON.parse(readFileSync(BASELINE, "utf8")) as Baseline;
    const { worse, better } = compare(base, now, g);
    const lines = [
      "### 構造の計測（警告だけ）",
      `${now.files} ファイル・${now.lines} 行・読み込み ${now.edges.runtime}（型だけ ${now.edges.type}）・循環 ${now.cycles.length}（読み込んだ時点の循環 ${cycles(g, "eager").length}）・層をまたぐ ${now.layerCrossings.length}・解析できなかった ${now.unresolved.length}・使われないファイル ${now.unusedFiles.unused.length}（試験・研究だけ ${now.unusedFiles.onlyOutside.length}）・計測 ${ms} ms`,
      ...(worse.length ? ["", "**基準より悪くなった所**", ...worse.map((w) => `- ${w}`)] : ["", "基準より悪くなった所はありません。"]),
      ...(better.length ? ["", "**良くなった所（基準を締められる）**", ...better.map((b) => `- ${b}`)] : []),
    ];
    if (worse.length) console.warn(lines.join("\n"));
    if (process.env.STRUCTURE_OUT) appendFileSync(process.env.STRUCTURE_OUT, lines.join("\n") + "\n");
    // 今ある循環には、許す理由が書いてあること。
    expect(base.cycles.filter((c) => !c.why).map((c) => c.members.join(", "))).toEqual([]);
    expect(ms).toBeLessThan(20_000);
  }, 30_000);
});
