// 構造の計測（構造と正本管理の見直し B・段階 S1、2026-12-02）：読み込みの図・循環・層・関数の分岐の数。
// 計画：Project「構造と正本管理の見直し_計画」4章。気象データの意味は読まない（意味は WPE と正本管理 A が見る）。
// 解析の土台は WPE と同じ（rolldown の parseAst と walkWithFns、test/wpe/calcSites.ts）。決まりはここに分けて置く（R-02）。
//
// 読み込みの種類：
//   runtime … ふつうの import・export … from・副作用だけの import・後から読む import("…")
//   type    … import type・export type、名前がすべて type の import（実行時には消える）
// 解決：相対の指定（./ ../）だけをファイルに解く。パスの別名は使っていない。`.` で始まらない指定はパッケージとして external に入る
// （別名を使い始めても unresolved には出ない。言葉の層の見張りは external を決まった一覧で照らして見つける：R8-02）。
// 解決できない相対の指定は、見逃さずに unresolved として返す（R-22）。パッケージ名は external に分けて数える。
import { readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { parseAst } from "rolldown/parseAst";
import { type Node, sourceFiles, walkWithFns } from "../wpe/calcSites";

export type EdgeKind = "runtime" | "type";
export interface Edge {
  from: string;
  to: string;
  kind: EdgeKind;
  /** 後から読む import("…")。 */
  lazy?: boolean;
}
export interface FileFacts {
  lines: number;
  /** 関数ごとの分岐の数（if・三項・&& || ??・case・for・while・catch）。 */
  branches: Record<string, number>;
  external: string[];
}
export interface Graph {
  files: string[];
  edges: Edge[];
  unresolved: { from: string; spec: string }[];
  facts: Record<string, FileFacts>;
}

/** 計測の範囲（段階0 で固定：アプリの本体。試験・研究・e2e は入れない）。 */
export const STRUCTURE_ROOTS = ["src", "shared", "worker/src"];

/** 拡張子を省いた指定で探す順（ふつうの .ts・.tsx が先）。 */
const CODE = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".mts", ".cjs", ".cts"];

const exists = (p: string) => {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};

/** 相対の指定をファイルに解く。解けなければ null。 */
export function resolveSpec(from: string, spec: string, known?: Set<string>): string | null {
  const base = normalize(join(dirname(from), spec));
  const has = (p: string) => (known ? known.has(p) : exists(p));
  for (const c of [base, ...CODE.map((x) => `${base}${x}`), ...CODE.map((x) => join(base, `index${x}`))]) if (has(c)) return c;
  // .js と書いて .ts を指す書き方
  const noJs = base.replace(/\.js$/, "");
  if (noJs !== base) for (const c of [`${noJs}.ts`, `${noJs}.tsx`]) if (has(c)) return c;
  return null;
}

const ASSET = /\.(json|css|webp|png|jpe?g|svg|gif|txt)$/;
const BRANCH = new Set(["IfStatement", "ConditionalExpression", "ForStatement", "ForInStatement", "ForOfStatement", "WhileStatement", "DoWhileStatement", "CatchClause"]);

/** 1つのファイルの読み込みと事実。 */
export function analyzeFile(path: string, src: string, known?: Set<string>): { edges: Edge[]; unresolved: string[]; facts: FileFacts } {
  const ast = parseAst(src, { lang: /x$/.test(path) ? "tsx" : "ts" }, path) as unknown as { body: Node[] };
  const edges: Edge[] = [];
  const unresolved: string[] = [];
  const external = new Set<string>();
  const add = (spec: unknown, kind: EdgeKind, lazy = false) => {
    if (typeof spec !== "string") return;
    if (!spec.startsWith(".")) {
      external.add(spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]);
      return;
    }
    const to = resolveSpec(path, spec, known);
    // コードでない物（json・css・画像）は、ファイルがあれば依存の図に入れない（解析できなかった、にもしない）。
    if (!to && ASSET.test(spec) && exists(normalize(join(dirname(path), spec)))) return;
    if (!to) unresolved.push(spec);
    else edges.push({ from: path, to, kind, ...(lazy ? { lazy: true } : {}) });
  };
  for (const n of ast.body) {
    const source = (n.source as Node | undefined)?.value;
    if (n.type === "ImportDeclaration") {
      const specs = (n.specifiers as Node[] | undefined) ?? [];
      const typeOnly = n.importKind === "type" || (specs.length > 0 && specs.every((s) => s.importKind === "type"));
      add(source, typeOnly ? "type" : "runtime");
    } else if (n.type === "ExportAllDeclaration" || (n.type === "ExportNamedDeclaration" && source)) {
      const specs = (n.specifiers as Node[] | undefined) ?? [];
      const typeOnly = n.exportKind === "type" || (specs.length > 0 && specs.every((s) => s.exportKind === "type"));
      add(source, typeOnly ? "type" : "runtime");
    }
  }
  const branches: Record<string, number> = {};
  walkWithFns(path, src, (node, fn) => {
    // new URL("./x.ts", import.meta.url)：Web Worker などへの参照（knip との比べで見つかった読み落とし、12/2）。
    if (node.type === "NewExpression" && (node.callee as Node)?.name === "URL") {
      const [a, b] = (node.arguments as Node[] | undefined) ?? [];
      const meta = b?.type === "MemberExpression" && (b.object as Node)?.type === "MetaProperty" && (b.property as Node)?.name === "url";
      if (meta && a?.type === "Literal") add(a.value, "runtime", true);
      else if (meta) unresolved.push("(new URL)");
      return;
    }
    // 型の中の import("…").X（TSImportType）：型の線（R8-01）。
    if (node.type === "TSImportType") {
      const s = node.source as Node | undefined;
      if (s?.type === "Literal") add(s.value, "type");
      else unresolved.push("(type import)");
      return;
    }
    // import x = require("…")（TSImportEqualsDeclaration）と require("…")：実行時の線。文字列でなければ unresolved（R8-04）。
    if (node.type === "TSExternalModuleReference") {
      const e = node.expression as Node | undefined;
      if (e?.type === "Literal") add(e.value, "runtime");
      else unresolved.push("(require)");
      return;
    }
    if (node.type === "CallExpression" && (node.callee as Node)?.type === "Identifier" && (node.callee as Node).name === "require") {
      const [a] = (node.arguments as Node[] | undefined) ?? [];
      if (a?.type === "Literal") add(a.value, "runtime");
      else unresolved.push("(require)");
      return;
    }
    // import.meta.glob(…)：読み込む先を文字で決めないので、解かずに unresolved（R8-04）。
    if (node.type === "MemberExpression" && (node.object as Node)?.type === "MetaProperty" && (node.property as Node)?.name === "glob") {
      unresolved.push("(import.meta.glob)");
      return;
    }
    if (node.type === "ImportExpression") {
      const s = node.source as Node | undefined;
      if (s?.type === "Literal") add(s.value, "runtime", true);
      else unresolved.push("(dynamic)");
      return;
    }
    const b =
      BRANCH.has(node.type ?? "") ||
      (node.type === "LogicalExpression") ||
      (node.type === "SwitchCase" && node.test != null);
    if (b && fn !== "(top)") branches[fn] = (branches[fn] ?? 0) + 1;
  });
  return { edges, unresolved, facts: { lines: src.split("\n").length, branches, external: [...external].sort() } };
}

/** 範囲のファイルから図を作る。 */
export function buildGraph(files: string[], read: (p: string) => string = (p) => readFileSync(p, "utf8"), opts: { disk?: boolean } = {}): Graph {
  // disk：範囲の外のファイル（試験から読むアプリのファイル）も、ディスクにあれば解く。
  const known = opts.disk ? undefined : new Set(files);
  const edges: Edge[] = [];
  const unresolved: Graph["unresolved"] = [];
  const facts: Record<string, FileFacts> = {};
  for (const f of files) {
    const r = analyzeFile(f, read(f), known);
    edges.push(...r.edges);
    unresolved.push(...r.unresolved.map((spec) => ({ from: f, spec })));
    facts[f] = r.facts;
  }
  return { files, edges, unresolved, facts };
}

export function appGraph(): Graph {
  const files = STRUCTURE_ROOTS.flatMap((r) => sourceFiles(r)).map((f) => relative(".", f)).sort();
  return buildGraph(files);
}

/** 強連結成分（2つ以上のファイル）：循環。kind を渡すとその種類の線だけで見る。 */
export function cycles(g: Pick<Graph, "files" | "edges">, kind: EdgeKind | "eager" | "all" = "runtime"): string[][] {
  // eager：後から読む import を除いた、読み込んだ時点の循環（実行時の順番の問題になる物）。
  const take = (e: Edge) => kind === "all" || (kind === "eager" ? e.kind === "runtime" && !e.lazy : e.kind === kind);
  const out = new Map<string, string[]>();
  for (const f of g.files) out.set(f, []);
  for (const e of g.edges) if (take(e)) out.get(e.from)?.push(e.to);
  let i = 0;
  const idx = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const on = new Set<string>();
  const res: string[][] = [];
  const visit = (v: string) => {
    idx.set(v, i);
    low.set(v, i);
    i++;
    stack.push(v);
    on.add(v);
    for (const w of out.get(v) ?? []) {
      if (!idx.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (on.has(w)) low.set(v, Math.min(low.get(v)!, idx.get(w)!));
    }
    if (low.get(v) === idx.get(v)) {
      const c: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        on.delete(w);
        c.push(w);
      } while (w !== v);
      if (c.length > 1) res.push(c.sort());
    }
  };
  for (const f of g.files) if (!idx.has(f)) visit(f);
  return res.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

/** 循環の中の線（構成で固定するため：R-18）。 */
export function cycleEdges(g: Pick<Graph, "edges">, members: string[], kind: EdgeKind = "runtime"): string[] {
  const m = new Set(members);
  return [...new Set(g.edges.filter((e) => e.kind === kind && m.has(e.from) && m.has(e.to)).map((e) => `${e.from} -> ${e.to}`))].sort();
}

/** ファイルの層（計画 4章：shared は src・worker を読まない、src と worker は互いに読まない）。 */
export const layerOf = (f: string) => (f.startsWith("worker/") ? "worker" : f.split("/")[0]);
const ALLOWED: Record<string, string[]> = { shared: ["shared"], src: ["src", "shared"], worker: ["worker", "shared"] };

/** 層をまたぐ読み込み（型だけの読み込みも数える：設計の上の結びつき）。 */
export function layerCrossings(g: Pick<Graph, "edges">): string[] {
  return [
    ...new Set(
      g.edges
        .filter((e) => {
          const a = layerOf(e.from);
          const b = layerOf(e.to);
          return ALLOWED[a] && !ALLOWED[a].includes(b);
        })
        .map((e) => `${e.from} -> ${e.to} (${e.kind})`),
    ),
  ].sort();
}

/** 読まれる数・読む数（実行時の線、ファイルの重なりは1回）。 */
export function fans(g: Pick<Graph, "files" | "edges">): Record<string, { in: number; out: number }> {
  const r: Record<string, { in: number; out: number }> = Object.fromEntries(g.files.map((f) => [f, { in: 0, out: 0 }]));
  for (const k of new Set(g.edges.filter((e) => e.kind === "runtime").map((e) => `${e.from}\n${e.to}`))) {
    const [a, b] = k.split("\n");
    r[a].out++;
    r[b].in++;
  }
  return r;
}

/** アプリの入口（段階0 で固定）。 */
export const APP_ENTRIES = ["src/main.tsx", "worker/src/index.ts"];
/** 試験・研究・台本の範囲（アプリの外から使われているかを見るため）。 */
export const OUTSIDE_ROOTS = ["test", "research", "scripts"];

/** 入口から線（実行時・型だけ）をたどって届くファイル。 */
export function reachable(g: Pick<Graph, "edges">, entries: string[]): Set<string> {
  const out = new Map<string, string[]>();
  for (const e of g.edges) out.set(e.from, [...(out.get(e.from) ?? []), e.to]);
  const seen = new Set<string>();
  const stack = [...entries];
  while (stack.length) {
    const f = stack.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    stack.push(...(out.get(f) ?? []));
  }
  return seen;
}

/**
 * アプリの入口から届かないファイルを2つに分ける（未使用の候補、R-21：knip との比べ）：
 *   onlyOutside … 試験・研究・台本からは届く（アプリでは使っていないが、外では使っている）
 *   unused      … どこからも届かない（消す候補。消すかは人が決める）
 */
export function unusedFiles(app: Pick<Graph, "files" | "edges">, outside: Pick<Graph, "files" | "edges">, entries = APP_ENTRIES): { onlyOutside: string[]; unused: string[] } {
  const inApp = reachable(app, entries);
  const fromOutside = reachable({ edges: [...outside.edges, ...app.edges] }, outside.files);
  const notApp = app.files.filter((f) => !inApp.has(f));
  return { onlyOutside: notApp.filter((f) => fromOutside.has(f)).sort(), unused: notApp.filter((f) => !fromOutside.has(f)).sort() };
}
