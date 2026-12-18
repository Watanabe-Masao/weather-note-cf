// 演算の中身の指紋と、使っている所（WPE V15-1-03、2026-12-01）。構文木（rolldown の parseAst）を読む。
//   指紋：shared/wpe/ops/*.ts の defineOp({...}) の文字に、そのファイル全体（defineOp の外の補助関数・定数）と、
//         そこから相対で import するファイル（共通の前処理・打ち切りの計算・変数の登録・参照表）を足した sha256（先頭12字）。
//         外部レビュー（12/1 ER-06）：defineOp の文字だけだと、外の needOf や参照表を変えても気づけなかった。
//         中身を変えたのに版（version）が同じなら、記録（op-versions.json）と違って試験が落ちる（変更差分の検査）。
//         記録し直してよいのは、決まった fixture での結果（op-golden.json）が変わらないときだけ（試験が確かめる）。
//   使っている所：src の中で shared/wpe/ops/* から演算を import しているファイル。段 2・3 の演算は画面から使わない（A06）。
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { parseAst } from "rolldown/parseAst";
import { opPrints } from "../../research/wpe-common/opPrints";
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

export { closureOf, opPrints } from "../../research/wpe-common/opPrints";

const prop = (obj: Node, key: string) => (obj.properties as Node[]).find((p) => (p.key as Node | undefined)?.name === key)?.value as Node | undefined;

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

// ── 間接の使用（WPE M1a PR 1、設計審査 M1A-13・MD-16）────────────────────────────
// 画面（src）から import をたどって届く shared のファイル。型だけの import（import type）は数えない（実行で使わない）。
// 直接の import だけを見る opUsers と違い、共通のファイル（shared/xxx.ts → shared/wpe/…）を経由しても見つける。

/** ファイルから、相対の値の import・re-export をたどって届くファイル（.ts・.tsx）。 */
/**
 * 公開の入口（WPE M3a、12/7 渡辺さん「画面の中で」）：画面は、ここを通るときだけ、未公開の材料（段 2 の演算・研究済みの型・台帳）に届いてよい。
 * 入口の先は、実行のたびに gate の checkUse が確かめる（公開した資産と、その中でだけ使う材料＝componentOf）。
 * 画面からの届く範囲の見張り（reachOf を使うもの）は、この入口の先をたどらない。入口そのものは、試験（assets.test.ts）が別に見張る。
 */
export const PUBLIC_ENTRY = resolve("shared/wpe/public.ts");
/** 公開の入口のすべて（12/18 R4-10：期間の集計の入口を shared/wpe/publicPeriod.ts に分けた。後から読む画面だけが呼ぶ）。 */
export const PUBLIC_ENTRIES = [PUBLIC_ENTRY, resolve("shared/wpe/publicPeriod.ts")];

export function reachOf(path: string, seen = new Set<string>()): string[] {
  const p = resolve(path);
  if (seen.has(p)) return [];
  const first = seen.size === 0;
  seen.add(p);
  // 公開の入口から先はたどらない（入口から見張りを始めたときは、たどる）
  if (PUBLIC_ENTRIES.includes(p) && !first) return [p];
  const out = [p];
  const ast = parseAst(readFileSync(p, "utf8"), { lang: p.endsWith(".tsx") ? "tsx" : "ts" }, p) as unknown as { body: Node[] };
  for (const n of ast.body) {
    if (n.type !== "ImportDeclaration" && n.type !== "ExportNamedDeclaration" && n.type !== "ExportAllDeclaration") continue;
    const source = n.source as Node | null | undefined;
    if (!source || n.importKind === "type" || n.exportKind === "type") continue;
    const from = source.value as string;
    if (!from.startsWith(".")) continue;
    const base = resolve(dirname(p), from);
    const hit = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, base].find((x) => existsSync(x) && /\.tsx?$/.test(x));
    if (hit) out.push(...reachOf(hit, seen));
  }
  return out;
}

/** 入口のファイルの並びから届く、shared/wpe のファイル（リポジトリの相対パス）→ そこへ届く入口のファイル。 */
export function wpeReach(entries: readonly string[]): Record<string, string[]> {
  const hits: Record<string, Set<string>> = {};
  for (const f of entries) for (const d of reachOf(f)) {
    const r = relative(".", d);
    if (r.startsWith("shared/wpe/")) (hits[r] ??= new Set()).add(relative(".", f));
  }
  return Object.fromEntries(Object.entries(hits).map(([k, v]) => [k, [...v].sort()]));
}

/** ファイルの文字から、shared/wpe/ops/* から値として import している演算の export の名前（"tempChange" など）。 */
/** ファイルの文字から、値として import している shared/wpe/ops/* のモジュール（"tempChange"・"features" …）。演算の補助関数（changesOf など）も数える。 */
export function importedOpModules(src: string, path = "x.ts"): string[] {
  const out = new Set<string>();
  walk(parseAst(src, { lang: "ts" }, path), (n) => {
    if (n.type !== "ImportDeclaration" || n.importKind === "type") return;
    const m = /(?:^|\/)ops\/(\w+)$/.exec((n.source as Node).value as string);
    if (m && (n.specifiers as Node[]).some((s) => s.importKind !== "type")) out.add(m[1]);
  });
  return [...out].sort();
}

export function importedOpExports(src: string, path = "x.ts"): string[] {
  const out: string[] = [];
  walk(parseAst(src, { lang: "ts" }, path), (n) => {
    if (n.type !== "ImportDeclaration" || n.importKind === "type") return;
    if (!/(^|\/)ops\/\w+$/.test((n.source as Node).value as string)) return;
    for (const s of n.specifiers as Node[]) if (s.importKind !== "type") out.push(((s.imported as Node | undefined)?.name ?? "") as string);
  });
  return out;
}

// ── 名前ごとの使用（完了審査 MC-03、補修 1）──────────────────────────────────────────
// 届く範囲の見張り（wpeReach）はファイルの単位で、段 1 の演算のファイル（ops/standing.ts）には公開と未公開の演算が同居する。
// そこで、入口から届くファイルが ops/* から値として取り込む名前を、演算の名前に直す：
//   演算そのもの（standingStats）→ その演算。補助関数（ranksOf）→ その関数を定義の中で使う演算（standing.rank@3）。
//   どの演算も使わない補助関数（型・定数・ほかの用途の関数）は、演算の使用に数えない。

/** 演算ごとの、定義（defineOp(...)）の文字。 */
function opBodies(dir = OPS_DIR): { name: string; exportAs: string; module: string; text: string }[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".ts"))
    .flatMap((f) => {
      const path = join(dir, f);
      const src = readFileSync(path, "utf8");
      const out: { name: string; exportAs: string; module: string; text: string }[] = [];
      walk(parseAst(src, { lang: "ts" }, path), (n) => {
        if (n.type !== "VariableDeclarator") return;
        const init = n.init as Node | undefined;
        if (init?.type !== "CallExpression" || (init.callee as Node).name !== "defineOp") return;
        const obj = (init.arguments as Node[])[0];
        out.push({ name: `${prop(obj, "id")?.value}@${prop(obj, "version")?.value}`, exportAs: (n.id as Node).name as string, module: resolve(path), text: src.slice(init.start, init.end) });
      });
      return out;
    });
}

/** 取り込んだ名前（module の export）が、どの演算の使用になるか。 */
export function opsOfImport(module: string, names: readonly string[], bodies = opBodies()): string[] {
  const mine = bodies.filter((b) => b.module === resolve(module));
  return [
    ...new Set(
      names.flatMap((nm) => {
        const own = mine.find((b) => b.exportAs === nm);
        return own ? [own.name] : mine.filter((b) => new RegExp(`\\b${nm}\\b`).test(b.text)).map((b) => b.name);
      }),
    ),
  ].sort();
}

/** 入口のファイルから届くファイルが、値として使う演算の名前 → 使っているファイル（共通のファイル経由も、補助関数も）。 */
export function opsReached(entries: readonly string[]): Record<string, string[]> {
  const bodies = opBodies();
  const out: Record<string, Set<string>> = {};
  const files = new Set(entries.flatMap((e) => reachOf(e)));
  for (const p of files) {
    const ast = parseAst(readFileSync(p, "utf8"), { lang: p.endsWith(".tsx") ? "tsx" : "ts" }, p) as unknown as { body: Node[] };
    for (const n of ast.body) {
      if (n.type !== "ImportDeclaration" && n.type !== "ExportNamedDeclaration") continue;
      const source = n.source as Node | null | undefined;
      if (!source || n.importKind === "type" || n.exportKind === "type") continue;
      const from = source.value as string;
      if (!from.startsWith(".")) continue;
      const mod = `${resolve(dirname(p), from)}.ts`;
      if (!mod.startsWith(resolve(OPS_DIR) + "/")) continue;
      const names = ((n.specifiers as Node[]) ?? [])
        .filter((s) => s.importKind !== "type" && s.exportKind !== "type")
        .map((s) => ((s.imported ?? s.local) as Node | undefined)?.name as string)
        .filter(Boolean);
      for (const op of opsOfImport(mod, names, bodies)) (out[op] ??= new Set()).add(relative(".", p));
    }
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v].sort()]));
}

/**
 * 演算のファイル（ops/*）への、名前の分からない参照（12/7 M1a 限定の確認 MR-04）：`import * as x`・`import x`（既定）・
 * `export * from`・`export * as x from`。名前ごとの見張り（opsReached）は名前で演算を決めるので、これらがあると
 * 公開と未公開の演算が同じファイルにあるとき区別できない。入口から届くファイルでは、名前付きの import・export だけを許す。
 * 返すのは「ファイル：形」の並び（空ならよい）。
 */
export function unnamedOpRefs(entries: readonly string[]): string[] {
  const out: string[] = [];
  const files = new Set(entries.flatMap((e) => reachOf(e)));
  for (const p of files) {
    const ast = parseAst(readFileSync(p, "utf8"), { lang: p.endsWith(".tsx") ? "tsx" : "ts" }, p) as unknown as { body: Node[] };
    for (const n of ast.body) {
      const source = n.source as Node | null | undefined;
      if (!source) continue;
      const from = source.value as string;
      if (!from.startsWith(".")) continue;
      const mod = `${resolve(dirname(p), from)}.ts`;
      if (!mod.startsWith(resolve(OPS_DIR) + "/")) continue;
      if (n.type === "ExportAllDeclaration" && n.exportKind !== "type") out.push(`${relative(".", p)}：export * from "${from}"`);
      if (n.type === "ImportDeclaration" && n.importKind !== "type") {
        for (const sp of (n.specifiers as Node[]) ?? []) {
          if (sp.type === "ImportNamespaceSpecifier") out.push(`${relative(".", p)}：import * as ${(sp.local as Node).name} from "${from}"`);
          if (sp.type === "ImportDefaultSpecifier") out.push(`${relative(".", p)}：import ${(sp.local as Node).name} from "${from}"`);
        }
      }
    }
  }
  return out.sort();
}
