// 層の見張りが読む物：本物のファイル（か、壊した写し）の構文木・読み込みの線・範囲。決まりは rules.ts。
import { readFileSync, readdirSync } from "node:fs";
import { parseAst } from "rolldown/parseAst";
import { type Edge, type Graph, analyzeFile, resolveSpec } from "../structure/graph";
import type { Node } from "../wpe/calcSites";
import { type Area, layerScope } from "./scope";

/** 見張りの試験（緩めると守りが消えるもの）。 */
export const GUARDS = [
  "test/words/direction.test.ts",
  "test/words/today-select.test.ts",
  "test/layers/layers.test.ts",
  "test/layers/breaks.test.ts",
  "test/layers/pending.test.ts",
  "test/layers/scope.test.ts",
  "test/card-exit.test.ts",
  "test/notice-exit.test.ts",
  "test/notice-text.test.ts",
  "test/layers/try.ts",
  "test/structure/layer-guards.test.ts",
  "test/structure/structure.test.ts",
  "test/structure/file-size.test.ts",
  "test/wpe/front-imports.test.ts",
  "test/wpe/boundary.test.ts",
  "test/wpe/thresholds-watch.test.ts",
  "test/wpe/calc-sites.test.ts",
  "test/wpe/breaks-fresh.test.ts",
  "test/quality/near-same-word.test.ts",
  "test/quality/usual-word.test.ts",
  "test/ids/no-source-reading.test.ts",
];
/** 試験を回す設定（ここで外すと、どの見張りも走らない）。 */
export const CONFIG = "vitest.config.ts";

export type Sources = ReadonlyMap<string, string>;
/** 端末で知らせを受けて表示する所。ここで文を替えると、出口の守りを抜ける。 */
export const SW = "public/sw.js";

/** アプリに入るコードの置き場。拡張子（.js・.mjs など）や、worker/ のどこに置いたかによらず、全部を読む。 */
const ROOTS = ["src", "shared", "worker", "public"];
const codeFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.name !== "node_modules" && !e.name.startsWith("."))
    .flatMap((e) => (e.isDirectory() ? codeFiles(`${dir}/${e.name}`) : /\.[cm]?[jt]sx?$/.test(e.name) && !/\.d\.[cm]?ts$/.test(e.name) ? [`${dir}/${e.name}`] : []));

export function realSources(): Map<string, string> {
  return new Map([...ROOTS.flatMap(codeFiles), ...GUARDS, CONFIG].sort().map((f) => [f, readFileSync(f, "utf8")]));
}

export interface Visit {
  node: Node;
  /** 外側のノード（近い順）。 */
  up: Node[];
  line: number;
}
/** 違反に付ける印。区分は scope.ts の答え。対象は、今日のページだけが読む物と、ほかの画面も読む物（直すとほかにも響く）に分ける。 */
export type Scope = Area | "common" | "unlinked";
export const SCOPE_NAME: Record<Scope, string> = { target: "対象（今日だけ）", common: "対象（ほかの画面と共通）", later: "いずれ移行する例外", undecided: "区分が未定", outside: "対象外", unlinked: "画面につながっていない" };

export interface World {
  src: Sources;
  graph: Graph;
  scope: (f: string) => Scope;
  files: (re: RegExp) => string[];
  visits: (f: string) => Visit[];
}

function scopeOf(g: Graph): (file: string) => Scope {
  const s = layerScope(g);
  return (f) => {
    const a = s.areaOf(f) ?? "unlinked";
    return a === "target" && s.pagesOf(f).length > 1 ? "common" : a;
  };
}

const visitCache = new Map<string, Visit[]>();
const factCache = new Map<string, ReturnType<typeof analyzeFile>>();
const cached = <T>(m: Map<string, T>, k: string, make: () => T): T => m.get(k) ?? (m.set(k, make()), m.get(k)!);

function visitsOf(path: string, src: string): Visit[] {
  const ast = parseAst(src, { lang: /[cm]?jsx?$/.test(path) ? "jsx" : path.endsWith(".tsx") ? "tsx" : "ts" }, path) as unknown as Node;
  const starts = [0];
  for (let i = 0; i < src.length; i++) if (src.charCodeAt(i) === 10) starts.push(i + 1);
  const lineAt = (p: number) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid]! <= p) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  const out: Visit[] = [];
  const walk = (n: unknown, up: Node[]): void => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach((x) => walk(x, up));
    const node = n as Node;
    const isNode = typeof node.type === "string";
    if (isNode) out.push({ node, up, line: lineAt(node.start ?? 0) });
    const inner = isNode ? [node, ...up] : up;
    for (const [k, v] of Object.entries(node)) if (k !== "start" && k !== "end" && k !== "type") walk(v, inner);
  };
  walk(ast, []);
  return out;
}

export function worldOf(src: Sources): World {
  const app = [...src.keys()].filter((f) => !f.startsWith("test/") && f !== CONFIG);
  const known = new Set(app);
  const edges: Edge[] = [];
  const unresolved: Graph["unresolved"] = [];
  const facts: Graph["facts"] = {};
  for (const f of app) {
    const r = cached(factCache, `${f}\n${src.get(f)!}`, () => analyzeFile(f, src.get(f)!));
    // 写しだけにある新しいファイルへの線は、覚えた答えでは解けないので解き直す。
    const { edges: es, unresolved: un } = r.unresolved.length ? analyzeFile(f, src.get(f)!, known) : r;
    edges.push(...es);
    unresolved.push(...un.map((spec) => ({ from: f, spec })));
    facts[f] = r.facts;
  }
  const graph: Graph = { files: app, edges, unresolved, facts };
  return { src, graph, scope: scopeOf(graph), files: (re) => app.filter((f) => re.test(f)), visits: (f) => cached(visitCache, `${f}\n${src.get(f)!}`, () => visitsOf(f, src.get(f)!)) };
}

// ---- 構文木の小道具

export const as = (n: unknown) => (n ?? {}) as Node;
/** 名前の道（a.b.c）。文字で引く a["b"] も a.b と同じに読む。名前にならない所は [] か空。 */
export const nameOf = (n: unknown): string => {
  const x = as(n);
  if (x.type === "Identifier" || x.type === "PrivateIdentifier") return String(x.name);
  if (x.type === "Literal") return String(x.value);
  if (x.type === "ThisExpression") return "this";
  if (x.type === "MemberExpression") {
    const p = as(x.property);
    return `${nameOf(x.object)}.${x.computed && !(p.type === "Literal" && typeof p.value === "string") ? "[]" : nameOf(p)}`;
  }
  return isWrap(x) ? nameOf(x.expression) : "";
};
/** 値を変えない包み（型の言い切り・括弧・?. の外側）。 */
const isWrap = (x: Node) => ["ChainExpression", "TSAsExpression", "TSNonNullExpression", "TSSatisfiesExpression", "TSTypeAssertion", "TSInstantiationExpression", "ParenthesizedExpression"].includes(x.type ?? "");
export const bare = (n: unknown): Node => (isWrap(as(n)) ? bare(as(n).expression) : as(n));
/** 引いた名前（a.b の b、a["b"] の b）。 */
export const lastName = (n: unknown): string => nameOf(n).split(".").pop()!;
export const isNumber = (n: unknown): boolean => {
  const x = bare(n);
  return (x.type === "Literal" && typeof x.value === "number") || (x.type === "UnaryExpression" && ["-", "+"].includes(String(x.operator)) && isNumber(x.argument));
};
export const isText = (n: unknown): boolean => {
  const x = bare(n);
  return (x.type === "Literal" && typeof x.value === "string") || x.type === "TemplateLiteral" || (x.type === "BinaryExpression" && x.operator === "+" && (isText(x.left) || isText(x.right)));
};
/** 実行時に消える型のノード（値を包む物・enum・namespace は消えないので除く）。 */
const isTypeNode = (u: Node) => /^TS.*(Type|Keyword|Signature|Declaration|Annotation)/.test(u.type ?? "") && !["TSTypeAssertion", "TSEnumDeclaration", "TSModuleDeclaration"].includes(u.type!);
export const inType = (v: Visit) => v.up.some((u) => isTypeNode(u)) || isTypeNode(v.node);
/** 文字（型の中・読み込みの先・欄の名前を除く）。テンプレートは差し込みを ＿ でつなぐ。 */
export const textOf = (v: Visit): string | null => {
  const n = v.node;
  if (!["Literal", "JSXText", "TemplateLiteral"].includes(n.type ?? "") || inType(v)) return null;
  const p = as(v.up[0]);
  if (p.source === n || (p.key === n && !p.computed)) return null;
  if (n.type === "TemplateLiteral") return (n.quasis as Node[]).map((q) => String((q.value as { cooked?: string }).cooked)).join("＿");
  return typeof n.value === "string" ? n.value : null;
};
export const code = (w: World, f: string, n: Node) => w.src.get(f)!.slice(n.start as number, n.end as number).replace(/\s+/g, " ").slice(0, 90);
/** 分割代入の形が作る名前。[名前, 引いた欄（分からなければ空）]。 */
export function boundNames(p: unknown, key = ""): [string, string][] {
  const x = as(p);
  if (x.type === "Identifier") return [[String(x.name), key]];
  if (x.type === "AssignmentPattern") return boundNames(x.left, key);
  if (x.type === "RestElement") return boundNames(x.argument, key);
  if (x.type === "ArrayPattern") return (x.elements as unknown[]).flatMap((e) => boundNames(e, key));
  if (x.type === "ObjectPattern") return (x.properties as Node[]).flatMap((q) => (q.type === "RestElement" ? boundNames(q.argument, key) : boundNames(q.value, nameOf(q.key))));
  if (x.type === "TSParameterProperty") return boundNames(x.parameter, key);
  return [];
}

type Source = (field: string, whole: string) => boolean;
/** 関数・部品の名前 → 値の入る引数（番号か、部品の属性の名前）。 */
type Seeds = Map<string, Set<number | string>>;

/** 書き出した名前 → ファイルの中の名前（export { a as b } と export default を含む）。 */
const importsOf = (w: World, f: string) => {
  const out = new Map<string, [string, string]>();
  for (const { node: n } of w.visits(f)) {
    if (n.type !== "ImportDeclaration" || n.importKind === "type") continue;
    const to = resolveSpec(f, String(as(n.source).value), new Set(w.graph.files));
    if (to) for (const s of n.specifiers as Node[]) out.set(nameOf(s.local), [to, s.type === "ImportSpecifier" ? nameOf(s.imported) : ""]);
  }
  return out;
};

/** files の全部で値の運び先をたどる。読み込んだ関数の引数・部品の属性に渡した値も、渡した先のファイルで追う。 */
export function carriesAcross(w: World, files: string[], sourceIn: (f: string) => Source, inside = true): (f: string) => (n: unknown) => boolean {
  const seeds = new Map<string, Seeds>();
  const on = new Map(files.map((f) => [f, carries(w, f, sourceIn(f), inside)]));
  const imports = new Map(files.map((f) => [f, importsOf(w, f)]));
  for (let todo = new Set(files); todo.size; ) {
    const next = new Set<string>();
    const give = (f: string, name: string, key: number | string) => {
      const [to, what] = imports.get(f)!.get(name) ?? [];
      if (!to || !what || !on.has(to)) return;
      const m = seeds.get(to) ?? seeds.set(to, new Map()).get(to)!;
      const got = m.get(what) ?? m.set(what, new Set()).get(what)!;
      if (!got.has(key)) (got.add(key), next.add(to));
    };
    for (const f of todo) {
      const hit = on.get(f)!;
      for (const { node: n } of w.visits(f)) {
        if (n.type === "CallExpression" && bare(n.callee).type === "Identifier") (n.arguments as Node[]).forEach((a, i) => hit(a) && give(f, nameOf(n.callee), i));
        if (n.type === "JSXOpeningElement") for (const a of n.attributes as Node[]) if (a.type === "JSXAttribute" && as(a.value).type === "JSXExpressionContainer" && hit(as(a.value).expression)) give(f, String(as(n.name).name), String(as(a.name).name));
      }
    }
    for (const f of next) on.set(f, carries(w, f, sourceIn(f), inside, seeds.get(f)));
    todo = next;
  }
  return (f) => on.get(f)!;
}

/**
 * 値の運び先をたどる：source に当たる欄（例：言葉の答えの bindings）から出た値を、変数・分割代入・同じファイルの関数の引数・並びの関数の引数まで追い、
 * 「その値を含む式か」を返す。inside は、運ばれた物から引いた欄（答え.n）も値とみるか。名前で追うので、同じ名前の別の変数も運び先に入る（見落とすより、鳴る側に倒す）。seeds は、ほかのファイルから値を渡された引数（carriesAcross が作る）。
 */
export function carries(w: World, f: string, source: Source, inside = true, seeds: Seeds = new Map()): (n: unknown) => boolean {
  const vs = w.visits(f).filter((v) => !inType(v));
  const names = new Set<string>();
  const hit = (n: unknown): boolean => {
    if (!n || typeof n !== "object") return false;
    if (Array.isArray(n)) return n.some(hit);
    const x = as(n);
    if (/^TS/.test(x.type ?? "") && !isWrap(x)) return false;
    if (/Function|^JSX/.test(x.type ?? "")) return false;
    if (x.type === "Identifier") return names.has(String(x.name));
    if (x.type === "MemberExpression") return source(lastName(x), nameOf(x)) || (inside && hit(x.object));
    if (x.type === "CallExpression") return hit(x.callee) || (x.arguments as Node[]).some((a) => hit(a) || (/Function/.test(a.type ?? "") && a.type === "ArrowFunctionExpression" && (a.body as Node).type !== "BlockStatement" && !(a.params as Node[]).length && hit(a.body))); // useMemo(() => 値) の包み
    if (x.type === "ConditionalExpression") return hit(x.consequent) || hit(x.alternate); // 条件に使っただけの値は運ばない
    if (x.type === "BinaryExpression" && !["+", "-", "*", "/", "%", "**"].includes(String(x.operator))) return false; // 比べた答えは値でない
    if (x.type === "Property") return hit(x.value);
    return Object.entries(x).some(([k, v]) => k !== "start" && k !== "end" && k !== "type" && hit(v));
  };
  const fns = new Map<string, Node[]>();
  for (const { node } of vs) {
    if (node.type === "FunctionDeclaration") fns.set(nameOf(node.id), node.params as Node[]);
    if (node.type === "VariableDeclarator" && /Function/.test(bare(node.init).type ?? "")) fns.set(nameOf(node.id), bare(node.init).params as Node[]);
  }
  for (const [fn, keys] of seeds)
    fns.get(fn)?.forEach((p, i) => {
      if (keys.has(i)) boundNames(p).forEach(([n]) => names.add(n));
      if (i === 0) boundNames(p).forEach(([n, key]) => key && keys.has(key) && names.add(n));
    });
  for (let before = -1; before !== names.size; ) {
    before = names.size;
    const take = (p: unknown, from: boolean) => boundNames(p).forEach(([n, key]) => (from || (key && source(key, key))) && names.add(n));
    for (const { node } of vs) {
      if (node.type === "VariableDeclarator") take(node.id, node.init != null && hit(node.init));
      if (node.type === "AssignmentExpression") take(node.left, hit(node.right));
      if (/Function/.test(node.type ?? "")) for (const p of (node.params as Node[] | undefined) ?? []) take(p, false);
      if (node.type === "ForOfStatement") take(as((as(node.left).declarations as Node[] | undefined)?.[0]).id ?? node.left, hit(node.right));
      if (node.type === "CallExpression") {
        const args = node.arguments as Node[];
        fns.get(nameOf(node.callee))?.forEach((p, i) => take(p, hit(args[i])));
        if (bare(node.callee).type === "MemberExpression" && hit(bare(node.callee).object)) for (const a of args) if (/Function/.test(a.type ?? "")) take((a.params as Node[])[0], true); // 2 つ目からは番号
      }
    }
  }
  return hit;
}
