// 演算の中身の指紋と、使っている所（WPE V15-1-03、2026-12-01）。構文木（rolldown の parseAst）を読む。
//   指紋：shared/wpe/ops/*.ts の defineOp({...}) の呼び出しの文字そのものの sha256（先頭12字）。
//         中身を変えたのに版（version）が同じなら、記録（op-versions.json）と違って試験が落ちる（変更差分の検査）。
//   使っている所：src の中で shared/wpe/ops/* から演算を import しているファイル。段 2・3 の演算は画面から使わない（A06）。
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseAst } from "rolldown/parseAst";
import { sourceFiles } from "./calcSites";

type Node = { type?: string; start?: number; end?: number; [k: string]: unknown };

const OPS_DIR = "shared/wpe/ops";

function walk(n: unknown, f: (n: Node) => void) {
  if (!n || typeof n !== "object") return;
  if (Array.isArray(n)) return n.forEach((x) => walk(x, f));
  const o = n as Node;
  if (typeof o.type === "string") f(o);
  for (const v of Object.values(o)) if (v && typeof v === "object") walk(v, f);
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
      walk(parseAst(src, { lang: "ts" }, path), (n) => {
        if (n.type !== "VariableDeclarator") return;
        const init = n.init as Node | undefined;
        if (init?.type !== "CallExpression" || (init.callee as Node).name !== "defineOp") return;
        const obj = (init.arguments as Node[])[0];
        const id = prop(obj, "id")?.value;
        const version = prop(obj, "version")?.value;
        const text = src.slice(init.start, init.end);
        out.push({ name: `${id}@${version}`, exportAs: (n.id as Node).name as string, file: path, print: createHash("sha256").update(text).digest("hex").slice(0, 12) });
      });
      return out;
    });
}

/** 演算の名前ごとの、使っているファイル（src の中）。 */
export function opUsers(root = "src"): Record<string, string[]> {
  const byExport = new Map(opPrints().map((p) => [`${p.file.replace(/\.ts$/, "")}#${p.exportAs}`, p.name]));
  const users: Record<string, string[]> = {};
  for (const path of sourceFiles(root)) {
    const src = readFileSync(path, "utf8");
    if (!src.includes("wpe/ops/")) continue;
    walk(parseAst(src, { lang: path.endsWith(".tsx") ? "tsx" : "ts" }, path), (n) => {
      if (n.type !== "ImportDeclaration") return;
      const from = (n.source as Node).value as string;
      const m = /wpe\/ops\/(\w+)$/.exec(from);
      if (!m) return;
      for (const s of n.specifiers as Node[]) {
        const name = byExport.get(`${OPS_DIR}/${m[1]}#${(s.imported as Node | undefined)?.name}`);
        if (name) (users[name] ??= []).push(relative(".", path));
      }
    });
  }
  for (const k of Object.keys(users)) users[k] = [...new Set(users[k])].sort();
  return users;
}
