// 画面側で気象の値をまとめて計算している場所（WPE V15-1-02・D-03、2026-12-01）：構文木（rolldown の parseAst）を読んで数える。
// Phase 0 の人の目の一覧（Project「Phase0_2_画面側入口.md」3章、44 か所）を、コードから作る一覧に置き換える最初の版。
// まだ数を予算にしない（数えるだけで、増えても落とさない）。人の目の一覧との違いを説明してから、次の版で予算にする（A01）。
//
// 数える形（構文だけで分かる物。意味までは見ない）：
//   reduce   … 配列の .reduce(…)（合計・平均・最大の多く）
//   extreme  … Math.max(...x) / Math.min(...x)（並びの最大・最小。描画の軸の範囲も入る）
//   helper   … mean / sum / median / quantile / statsOf / avg / sd などの名前の呼び出し
// 数えない場所：src/core・src/beta（体感モデル、D-08 で対象外）、src/research（研究の画面、気象の値そのものではない）。
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { parseAst } from "rolldown/parseAst";

export type SiteKind = "reduce" | "extreme" | "helper";
export interface Site {
  file: string;
  line: number;
  kind: SiteKind;
  /** 呼んでいる名前（reduce・Math.max など）。 */
  name: string;
  /** その場所を囲む関数の名前（行は動くので、ラチェットの識別子はファイル・関数・名前：外部レビュー ER-01）。 */
  fn: string;
}

export const ROOT = "src";
export const SKIP = [/^src\/core\//, /^src\/beta\//, /^src\/research\//];
export const HELPERS = new Set(["mean", "sum", "median", "quantile", "statsOf", "avg", "sd", "meanByHour", "medianByHour"]);

export function sourceFiles(dir = ROOT): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx)$/.test(n) && !/\.d\.ts$/.test(n) ? [p] : [];
  });
}

export type Node = { type?: string; start?: number; [k: string]: unknown };

/**
 * 構文木を歩き、各ノードを、それを囲む関数の名前（行は動くので識別子に使わない：外部レビュー ER-01）と行とともに渡す。
 * 関数の名前：function 宣言・変数に入れた関数・メソッド・オブジェクトの関数のプロパティ。名前の無い関数は外側の名前のまま。
 * 読めなければ投げる（土台の確かめ：すべてのファイルが読めること）。取得の入口の見張り（outbound.ts）も使う。
 */
export function walkWithFns(path: string, src: string, visit: (node: Node, fn: string, line: number) => void): void {
  const ast = parseAst(src, { lang: path.endsWith(".tsx") ? "tsx" : "ts" }, path) as unknown as Node;
  // 行の始まりの位置（二分探索で行を出す。ノードごとに文字列を切ると遅い）。
  const starts = [0];
  for (let i = 0; i < src.length; i++) if (src.charCodeAt(i) === 10) starts.push(i + 1);
  const lineAt = (pos: number) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  const fns: string[] = [];
  const nameOf = (node: Node): string | null => {
    if (node.type === "FunctionDeclaration") return ((node.id as Node | null)?.name as string) ?? null;
    if (node.type === "VariableDeclarator") {
      const init = node.init as Node | undefined;
      return init && /Function|ArrowFunction/.test(init.type ?? "") ? (((node.id as Node).name as string) ?? null) : null;
    }
    if (node.type === "MethodDefinition" || (node.type === "Property" && /Function/.test(((node.value as Node)?.type as string) ?? ""))) return ((node.key as Node)?.name as string) ?? null;
    return null;
  };
  const fnNow = () => fns[fns.length - 1] ?? "(top)";
  const walk = (n: unknown): void => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(walk);
    const node = n as Node;
    const named = nameOf(node);
    if (named) fns.push(fns.length ? `${fnNow()}.${named}` : named);
    visit(node, fnNow(), lineAt(node.start ?? 0));
    for (const [k, v] of Object.entries(node)) if (k !== "start" && k !== "end" && k !== "type") walk(v);
    if (named) fns.pop();
  };
  walk(ast);
}

/** 1つのファイルの場所。読めなければ投げる。 */
export function sitesIn(path: string, src = readFileSync(path, "utf8")): Site[] {
  const out: Site[] = [];
  const file = relative(".", path);
  walkWithFns(path, src, (node, fn, line) => {
    if (node.type !== "CallExpression") return;
    const callee = node.callee as Node;
    const args = (node.arguments as Node[]) ?? [];
    if (callee?.type === "MemberExpression") {
      const prop = (callee.property as Node)?.name as string | undefined;
      const obj = (callee.object as Node)?.name as string | undefined;
      if (prop === "reduce") out.push({ file, line, kind: "reduce", name: "reduce", fn });
      else if (obj === "Math" && (prop === "max" || prop === "min") && args.some((a) => a?.type === "SpreadElement")) out.push({ file, line, kind: "extreme", name: `Math.${prop}`, fn });
    } else if (callee?.type === "Identifier" && HELPERS.has(callee.name as string)) {
      out.push({ file, line, kind: "helper", name: callee.name as string, fn });
    }
  });
  return out;
}

export function allSites(): Site[] {
  return sourceFiles()
    .filter((f) => !SKIP.some((r) => r.test(f.replace(/\\/g, "/"))))
    .flatMap((f) => sitesIn(f));
}

/** ファイルごと・形ごとの数（一覧の JSON の形）。 */
export function countsOf(sites: Site[]): Record<string, Partial<Record<SiteKind, number>>> {
  const out: Record<string, Partial<Record<SiteKind, number>>> = {};
  for (const s of sites) {
    const c = (out[s.file] ??= {});
    c[s.kind] = (c[s.kind] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** ラチェットの識別子：ファイル#関数:名前（行は使わない）。 */
export const siteKey = (s: Pick<Site, "file" | "fn" | "name">) => `${s.file}#${s.fn}:${s.name}`;

/** 描画の計算（座標・軸の範囲・大きさ）か気象の計算か（ER-01：描画は対象外として分ける）。最初の分け方は名前からの見立てで、
 *  一覧（calc-sites.json）で人が直せる。 */
export const DRAW_FN = /axis|scale|tick|domain|range|layout|width|height|top|bottom|left|right|px|coord|pos|chart|svg|path|bar|ymax|ymin|xmax|xmin|lane|row|col|size|draw|grid|label|span|fit|room|gap|band|track|pill/i;
export const guessClass = (s: Pick<Site, "file" | "fn" | "kind">): "draw" | "weather" => (/^src\/(ui|design)\//.test(s.file) && s.kind === "extreme" && DRAW_FN.test(s.fn) ? "draw" : "weather");

export interface Listed {
  n: number;
  cls: "draw" | "weather" | "new";
  /** 新しく足した場所の理由（cls を new から変えるとき、人が書く）。 */
  why?: string;
}

/** 識別子ごとの数。 */
export function keyCounts(sites: Site[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sites) out[siteKey(s)] = (out[siteKey(s)] ?? 0) + 1;
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** 一覧と今を比べる：足された識別子・数が増えた識別子・消えた（減った）識別子。総数が同じでも、足された物は見つかる。 */
export function ratchet(listed: Record<string, Pick<Listed, "n">>, now: Record<string, number>): { added: string[]; grown: string[]; gone: string[] } {
  const added = Object.keys(now).filter((k) => !(k in listed));
  const grown = Object.keys(now).filter((k) => k in listed && now[k] > listed[k].n);
  const gone = Object.keys(listed).filter((k) => (now[k] ?? 0) < listed[k].n);
  return { added, grown, gone };
}
