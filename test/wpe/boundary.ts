// 画面と Worker の境目（WPE Phase 1・V15-1-04、2026-12-01）。構文木（rolldown の parseAst）を読む。
//   wpeImports：shared/wpe の import と、使っている「どちらかにしか無い物」（端末の保存・画面・Worker の束縛）。
//   storageSites：端末に置く物（localStorage・sessionStorage のキー、IndexedDB の入れ物）の一覧。キーが定数なら値に直す。
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { parseAst } from "rolldown/parseAst";

type Node = { type?: string; start?: number; end?: number; [k: string]: unknown };

function walk(n: unknown, f: (n: Node) => void) {
  if (!n || typeof n !== "object") return;
  if (Array.isArray(n)) return n.forEach((x) => walk(x, f));
  const o = n as Node;
  if (typeof o.type === "string") f(o);
  for (const v of Object.values(o)) if (v && typeof v === "object") walk(v, f);
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(n) && !/\.d\.ts$/.test(n) ? [p] : [];
  });
}

const parse = (path: string, src: string) => parseAst(src, { lang: path.endsWith(".tsx") ? "tsx" : "ts" }, path) as unknown as Node;

/** 画面にしか無い物・Worker にしか無い物（shared/wpe では使わない）。 */
export const ONE_SIDED = new Set(["window", "document", "navigator", "localStorage", "sessionStorage", "indexedDB", "fetch", "caches", "location", "D1Database", "R2Bucket", "ExecutionContext", "env"]);

export function wpeImports(dir = "shared/wpe"): { file: string; imports: string[]; oneSided: string[] }[] {
  return files(dir).map((path) => {
    const src = readFileSync(path, "utf8");
    const imports: string[] = [];
    const oneSided = new Set<string>();
    walk(parse(path, src), (n) => {
      if (n.type === "ImportDeclaration") imports.push((n.source as Node).value as string);
      if (n.type === "Identifier" && ONE_SIDED.has(n.name as string)) oneSided.add(n.name as string);
    });
    return { file: path, imports, oneSided: [...oneSided].sort() };
  });
}

export interface StorageSite {
  kind: "localStorage" | "sessionStorage" | "IndexedDB";
  key: string;
  file: string;
}

/** 端末に置く物の一覧（ファイルとキーの組、重ならないように）。 */
export function storageSites(roots = ["src", "shared"]): StorageSite[] {
  const out: StorageSite[] = [];
  for (const path of roots.flatMap(files)) {
    const src = readFileSync(path, "utf8");
    if (!/localStorage|sessionStorage|createObjectStore/.test(src)) continue;
    const ast = parse(path, src);
    const consts = new Map<string, string>();
    walk(ast, (n) => {
      if (n.type !== "VariableDeclarator" || (n.id as Node).type !== "Identifier") return;
      const init = n.init as Node | undefined;
      if (init?.type === "Literal" && typeof init.value === "string") consts.set((n.id as Node).name as string, init.value);
      if (init?.type === "TemplateLiteral" && !(init.expressions as Node[]).length) consts.set((n.id as Node).name as string, ((init.quasis as Node[])[0].value as { cooked: string }).cooked);
    });
    const keyOf = (a: Node | undefined): string => {
      if (!a) return "（無し）";
      if (a.type === "Literal") return String(a.value);
      if (a.type === "Identifier") return consts.get(a.name as string) ?? `（${a.name as string}）`;
      return `（${src.slice(a.start, a.end)}）`;
    };
    walk(ast, (n) => {
      if (n.type !== "CallExpression") return;
      const c = n.callee as Node;
      if (c.type !== "MemberExpression") return;
      const obj = (c.object as Node).name as string | undefined;
      const fn = (c.property as Node).name as string | undefined;
      const arg = (n.arguments as Node[])[0];
      if ((obj === "localStorage" || obj === "sessionStorage") && /^(get|set|remove)Item$/.test(fn ?? "")) out.push({ kind: obj, key: keyOf(arg), file: relative(".", path) });
      else if (fn === "createObjectStore") out.push({ kind: "IndexedDB", key: keyOf(arg), file: relative(".", path) });
    });
  }
  const seen = new Set<string>();
  return out
    .filter((s) => {
      const k = `${s.kind}|${s.key}|${s.file}`;
      return seen.has(k) ? false : (seen.add(k), true);
    })
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.key.localeCompare(b.key) || a.file.localeCompare(b.file));
}
