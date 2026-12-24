// テーマで入れ替わる色を、描く前に 1 度だけ読んで覚えてしまう所を、構文木から拾う（2026-12-24）。
//
// 色の値（DATA・LINE・FEEL_LEVELS など）は、テーマを選ぶと applyTheme が中身を入れ替える。ファイルの頭で値を取り出すと、読み込んだ
// ときのテーマの色のまま残る。最初に読む JS の中では applyTheme より先に動くので、いつも Deep Navy の色になる。
//
// 見る名前は手で並べず、tokens.ts の applyTheme が入れ替える物と、それを読む関数（lineLook など）から作る（色が増えても足し忘れない）。
// 拾うのは 2 つ：
//   load … ファイルを読み込むときに動く所（どの関数の中でもない所・その場で呼ぶ関数・頭で呼んでいる同じファイルの関数）
//   hook … useMemo・useState・useRef の中（描き直しても前の値が残る）
// 入れ物そのものに別の名前を付けるだけ（const COLORS = DATA）は、入れ替わったあとの中身が読めるので拾わない。
// 見ないもの：ほかのファイルの関数を頭で呼び、その中で読む形。
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { parseAst } from "rolldown/parseAst";
import { type Node, sourceFiles } from "../wpe/calcSites";

export const TOKENS = "src/design/tokens.ts";
const HOLD = new Set(["useMemo", "useState", "useRef"]);
/** 部品を包むだけで、渡した関数をその場では呼ばないもの。 */
const WRAP = new Set(["memo", "forwardRef", "lazy"]);
const isFn = (n: Node | null | undefined) => /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(n?.type ?? "");
const parse = (path: string, src: string) => parseAst(src, { lang: /x$/.test(path) ? "tsx" : "ts" }, path) as unknown as Node;

/** 値として動く子だけ（型・プロパティの名前は除く）。 */
function kids(n: Node): Node[] {
  return Object.entries(n).flatMap(([k, v]) => {
    if (/^(typeAnnotation|typeParameters|typeArguments|returnType)$/.test(k)) return [];
    if ((k === "property" || k === "key") && !n.computed && !n.shorthand) return [];
    return (Array.isArray(v) ? v : [v]).filter((x): x is Node => !!x && typeof x === "object" && typeof (x as Node).type === "string" && !/^(TSTypeAliasDeclaration|TSInterfaceDeclaration|ImportDeclaration)$/.test((x as Node).type!));
  });
}
const uses = (n: Node, names: ReadonlySet<string>): boolean => (n.type === "Identifier" && names.has(n.name as string)) || kids(n).some((k) => uses(k, names));
const calleeName = (n: Node) => {
  const c = n.callee as Node;
  return ((c?.type === "MemberExpression" ? (c.property as Node) : c)?.name as string) ?? "";
};

/** ファイルの頭にある関数（名前 → 関数）。 */
function topFns(ast: Node): Map<string, Node> {
  const out = new Map<string, Node>();
  for (const s of ast.body as Node[]) {
    const d = ((s.type === "ExportNamedDeclaration" && s.declaration) || s) as Node;
    if (d.type === "FunctionDeclaration") out.set((d.id as Node).name as string, d);
    if (d.type === "VariableDeclaration") for (const v of d.declarations as Node[]) if (isFn(v.init as Node)) out.set((v.id as Node).name as string, v.init as Node);
  }
  return out;
}
/** names を読む関数を、増えなくなるまで足す。 */
function withReaders(names: Set<string>, fns: Map<string, Node>): Set<string> {
  const out = new Set(names);
  for (let n = -1; n !== out.size; ) {
    n = out.size;
    for (const [k, f] of fns) if (!out.has(k) && uses(f.body as Node, out)) out.add(k);
  }
  return out;
}

/** テーマで入れ替わる名前（tokens.ts の中の名前。外に出していない物も含む）。 */
export function themeNames(src = readFileSync(TOKENS, "utf8")): Set<string> {
  const fns = topFns(parse(TOKENS, src));
  const swapped = new Set<string>();
  const root = (n: Node): string => (n.type === "MemberExpression" ? root(n.object as Node) : ((n.name as string) ?? ""));
  const walk = (n: Node): void => {
    if (n.type === "CallExpression" && n.callee && (n.callee as Node).type === "MemberExpression") {
      const on = root(n.callee as Node);
      if (on === "Object" && calleeName(n) === "assign") swapped.add(root((n.arguments as Node[])[0]));
      if (calleeName(n) === "splice") swapped.add(on);
    }
    if (n.type === "AssignmentExpression") swapped.add(root(n.left as Node));
    kids(n).forEach(walk);
  };
  walk(fns.get("applyTheme")!.body as Node);
  swapped.delete("document");
  swapped.delete("root");
  fns.delete("applyTheme"); // 入れ替える側
  fns.delete("applyTokens");
  return withReaders(swapped, fns);
}

export interface ThemeRead {
  at: "load" | "hook";
  file: string;
  line: number;
  name: string;
}

export function themeReadsIn(path: string, src: string, theme: ReadonlySet<string>): ThemeRead[] {
  const ast = parse(path, src);
  const mine = new Set<string>();
  for (const s of ast.body as Node[]) {
    if (s.type !== "ImportDeclaration" || !/(^|\/)tokens$/.test((s.source as Node).value as string)) continue;
    for (const p of s.specifiers as Node[])
      if (p.type === "ImportNamespaceSpecifier" || theme.has((p.imported as Node)?.name as string)) mine.add((p.local as Node).name as string);
  }
  if (!mine.size) return [];
  const names = withReaders(mine, topFns(ast));
  const out: ThemeRead[] = [];
  const walk = (n: Node, at: ThemeRead["at"] | null): void => {
    if (at && n.type === "Identifier" && names.has(n.name as string)) {
      out.push({ at, file: path, line: src.slice(0, n.start).split("\n").length, name: n.name as string });
      return;
    }
    if (n.type === "VariableDeclarator" && at === "load" && (n.init as Node | null)?.type === "Identifier") return; // 別の名前を付けるだけ
    if (/^Export(Named|All)Declaration$/.test(n.type ?? "") && !n.declaration) return;
    if (n.type === "CallExpression") {
      const name = calleeName(n);
      const inner = HOLD.has(name) ? "hook" : at;
      // 渡した関数・その場で呼ぶ関数は、呼ぶ所と同じときに動く（部品を包むだけのものは除く）。
      for (const k of kids(n)) walk(isFn(k) && !WRAP.has(name) ? (k.body as Node) : k, inner);
      return;
    }
    const later = isFn(n);
    for (const k of kids(n)) {
      if (/^(FunctionDeclaration|VariableDeclarator)$/.test(n.type ?? "") && k === n.id) continue; // 名前を付ける所
      walk(k, later ? null : at);
    }
  };
  walk(ast, "load");
  return out;
}

export function allThemeReads(): { files: number; hits: ThemeRead[] } {
  const theme = themeNames();
  const files = sourceFiles("src").map((f) => relative(".", f)).filter((f) => f !== TOKENS);
  return { files: files.length, hits: files.flatMap((f) => themeReadsIn(f, readFileSync(f, "utf8"), theme)) };
}
