// 演算の中身の指紋（WPE V15-1-03、2026-12-01）。試験（test/wpe/opSources.ts）と、再現の証拠を作る確かめる側（verify.ts）が同じものを使う
// （12/7 M1a 限定の確認 MR-02：記録した演算の指紋と、今の実行コードの指紋を照らす）。構文木（rolldown の parseAst）を読む。
//   指紋：shared/wpe/ops/*.ts の defineOp({...}) の文字に、そのファイル全体と、そこから相対で import するファイルを足した sha256（先頭12字）。
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { parseAst } from "rolldown/parseAst";

type Node = { type?: string; start?: number; end?: number; [k: string]: unknown };

const OPS_DIR = "shared/wpe/ops";

function walk(n: unknown, f: (n: Node) => void) {
  if (!n || typeof n !== "object") return;
  if (Array.isArray(n)) return n.forEach((x) => walk(x, f));
  const o = n as Node;
  if (typeof o.type === "string") f(o);
  for (const v of Object.values(o)) if (v && typeof v === "object") walk(v, f);
}

/** ファイルと、そこから相対で import するファイル（たどれる限り）。型だけの import も入れる（型が変われば意味が変わりうる）。 */
export function closureOf(path: string, seen = new Set<string>()): string[] {
  const p = resolve(path);
  if (seen.has(p)) return [];
  seen.add(p);
  const src = readFileSync(p, "utf8");
  const deps: string[] = [];
  walk(parseAst(src, { lang: "ts" }, p), (n) => {
    if (n.type !== "ImportDeclaration") return;
    const from = (n.source as Node).value as string;
    if (!from.startsWith(".")) return;
    const base = resolve(dirname(p), from);
    const hit = [`${base}.ts`, `${base}/index.ts`, base].find((x) => existsSync(x) && /\.(ts|json)$/.test(x));
    if (hit && hit.endsWith(".ts")) deps.push(...closureOf(hit, seen));
    else if (hit) (seen.add(hit), deps.push(hit));
  });
  return [p, ...deps];
}

const prop = (obj: Node, key: string) => (obj.properties as Node[]).find((p) => (p.key as Node | undefined)?.name === key)?.value as Node | undefined;

/** 演算ごとの指紋と、書いてあるファイル・export の名前。 */
export function opPrints(dir = OPS_DIR): { name: string; exportAs: string; file: string; print: string }[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".ts"))
    .flatMap((f) => {
      const path = join(dir, f);
      const src = readFileSync(path, "utf8");
      const out: { name: string; exportAs: string; file: string; print: string }[] = [];
      const around = closureOf(path)
        .sort()
        .map((f) => `${relative(".", f)}\n${readFileSync(f, "utf8")}`)
        .join("\n");
      walk(parseAst(src, { lang: "ts" }, path), (n) => {
        if (n.type !== "VariableDeclarator") return;
        const init = n.init as Node | undefined;
        if (init?.type !== "CallExpression" || (init.callee as Node).name !== "defineOp") return;
        const obj = (init.arguments as Node[])[0];
        const id = prop(obj, "id")?.value;
        const version = prop(obj, "version")?.value;
        const text = src.slice(init.start, init.end);
        out.push({ name: `${id}@${version}`, exportAs: (n.id as Node).name as string, file: path, print: createHash("sha256").update(`${text}\n${around}`).digest("hex").slice(0, 12) });
      });
      return out;
    });
}

