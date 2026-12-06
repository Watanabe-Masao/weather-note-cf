// 変わったファイルから、影響する変数 → 演算 → 組み合わせ → 使っている所を出す（外部レビュー 12/1 ER-05）。
//   - 取得・正規化・正本選択のコード：取得の仕様（shared/wpe/vars.ts の SOURCES）の code に書いたファイル（ディレクトリなら、その中のどれか）
//   - 演算のコード：演算のファイルと、そこから相対で import するファイル（指紋と同じ範囲、opSources.ts の closureOf）
//   - 組み合わせ：自分のファイル（Recipe.file、無ければ shared/wpe/recipes.ts）と、使う演算が影響を受けたとき
// CI は PR の差分でこれを走らせ、結果を実行のまとめに書く（.github/workflows/check.yml、npm run wpe-impact）。
// 線は「コードがそう書いてある」だけ（A07）。影響が無いと出ても、値が変わらないことを確かめたわけではない。
import { relative, resolve } from "node:path";
import { opName } from "../../shared/wpe/op";
import { PATTERN_USES, PATTERNS, patternName } from "../../shared/wpe/patterns";
import { RECIPES, recipeName } from "../../shared/wpe/recipes";
import { REFERENCES, referenceName } from "../../shared/wpe/reference";
import { OPS } from "../../shared/wpe/registry";
import { codeOf, SOURCES } from "../../shared/wpe/vars";
import { closureOf, opPrints, opUsers } from "./opSources";

export interface Impact {
  /** 影響する変数と、そのわけ（変わったファイル）。 */
  vars: { id: string; because: string[] }[];
  /** 影響する演算と、そのわけ（変数の id か、変わったファイル）。 */
  ops: { name: string; because: string[] }[];
  recipes: { name: string; because: string[] }[];
  /** 影響するパターン（第2層、shared/wpe/patterns.ts の定義）。 */
  patterns: { name: string; because: string[] }[];
  /** 影響する比べる基準（ER-10）：定義のファイルか、その計算のコードが変わったとき。 */
  refs: { name: string; because: string[] }[];
  /** 影響する演算を使っている所（src）。 */
  users: string[];
}

const hits = (file: string, from: string) => file === from || file.startsWith(`${from.replace(/\/$/, "")}/`);

/** 材料の名前（"hour.*" もある）が変数に当たるか。 */
const needsVar = (need: string, id: string) => need === id || (need.endsWith(".*") && id.startsWith(need.slice(0, -1)));

export function impactOf(changed: readonly string[], users: Record<string, string[]> = opUsers()): Impact {
  const files = changed.map((f) => f.replace(/^\.\//, ""));
  // 取得元の契約（R2-01）：取得のコード（取りに行く・行に直す・正本を選ぶ・補う）が変われば、その取得元が出す変数。
  const byVar = new Map<string, Set<string>>();
  for (const s of SOURCES) {
    const hit = files.filter((f) => codeOf(s).some((x) => hits(f, x)));
    if (!hit.length) continue;
    for (const i of s.items) {
      const set = byVar.get(i.var) ?? new Set<string>();
      for (const f of hit) set.add(f);
      byVar.set(i.var, set);
    }
  }
  const vars = [...byVar.entries()].map(([id, set]) => ({ id, because: [...set] }));
  const varIds = new Set(vars.map((v) => v.id));
  const prints = opPrints();
  const ops = OPS.map((op) => {
    const name = opName(op);
    const file = prints.find((p) => p.name === name)?.file;
    const code = file ? closureOf(file).map((f) => relative(".", f)) : [];
    const byVar = [...varIds].filter((id) => op.needs.some((n) => needsVar(n, id)));
    const byCode = files.filter((f) => code.includes(f) || code.includes(relative(".", resolve(f))));
    return { name, because: [...byVar, ...byCode] };
  }).filter((o) => o.because.length);
  // 演算が演算を使う（uses）とき、使われる側が影響を受ければ使う側も（輪は試験で落とすので、何回かで止まる）。
  for (let changedOne = true; changedOne; ) {
    changedOne = false;
    for (const op of OPS) {
      const name = opName(op);
      const from = (op.uses ?? []).filter((u) => ops.some((o) => o.name === u));
      if (from.length && !ops.some((o) => o.name === name)) (ops.push({ name, because: from }), (changedOne = true));
    }
  }
  const opNames = new Set(ops.map((o) => o.name));
  // パターン：定義のファイルが変わったか、使う特徴量の演算が影響を受けたとき。変数を出す取得が変わったとき。
  const patFile = files.includes("shared/wpe/patterns.ts");
  const varIds2 = new Set(vars.map((v) => v.id));
  const patterns = PATTERNS.map((d) => ({
    name: patternName(d),
    because: [...PATTERN_USES.filter((u) => opNames.has(u)), ...(varIds2.has(d.var) ? [d.var] : []), ...(patFile ? ["shared/wpe/patterns.ts"] : [])],
  })).filter((x) => x.because.length);
  // 組み合わせは、使う演算・借りるパターンが影響を受けたときと、自分のファイル（file、無ければ recipes.ts）を変えたとき（M1a：ファイルごと）
  const patNames = new Set(patterns.map((x) => x.name));
  const recipes = RECIPES.map((r) => {
    const own = r.file ?? "shared/wpe/recipes.ts";
    return { name: recipeName(r), because: [...r.uses.filter((u) => opNames.has(u)), ...(r.patterns ?? []).filter((n) => patNames.has(n)), ...(files.includes(own) ? [own] : [])] };
  }).filter((r) => r.because.length);
  const refs = REFERENCES.map((r) => ({ name: referenceName(r), because: files.filter((f) => f === "shared/wpe/reference.ts" || f === r.code) })).filter((x) => x.because.length);
  return { vars, ops, recipes, patterns, refs, users: [...new Set([...opNames].flatMap((n) => users[n] ?? []))].sort() };
}

/** 実行のまとめに書く文（Markdown）。 */
export function impactText(changed: readonly string[], im: Impact): string {
  const list = (xs: { id?: string; name?: string; because: string[] }[]) => xs.map((x) => `- \`${x.id ?? x.name}\`（${x.because.map((b) => `\`${b}\``).join("・")}）`);
  if (!im.vars.length && !im.ops.length && !im.recipes.length && !im.patterns.length && !im.refs.length) return `### WPE への影響\n\n変わったファイル ${changed.length} 件のうち、変数の取得・演算・組み合わせのコードに当たるものはありません。\n`;
  return [
    "### WPE への影響（ER-05）",
    "",
    "変わったファイルから、変数の登録の `from`・演算のコードの範囲（指紋と同じ）・組み合わせの `uses` をたどったもの。コードの上のつながりだけで、値が変わったかは確かめていない。",
    "",
    "**変数**",
    ...(im.vars.length ? list(im.vars) : ["- なし"]),
    "",
    "**演算**",
    ...(im.ops.length ? list(im.ops) : ["- なし"]),
    "",
    "**組み合わせ**",
    ...(im.recipes.length ? list(im.recipes) : ["- なし"]),
    "",
    "**パターン**",
    ...(im.patterns.length ? list(im.patterns) : ["- なし"]),
    "",
    "**比べる基準**",
    ...(im.refs.length ? list(im.refs) : ["- なし"]),
    "",
    "**使っている所**",
    ...(im.users.length ? im.users.map((u) => `- \`${u}\``) : ["- なし（画面ではまだ使っていない）"]),
    "",
  ].join("\n");
}
