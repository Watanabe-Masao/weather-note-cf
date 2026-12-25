// 画面（src/）が WPE（shared/wpe/）のどこを読むか（改善レビュー 12/10 の見直し B「研究と製品の境目」）。
// 画面が実行時に読んでよいのは公開の入口 shared/wpe/public.ts だけ。型だけの読み込み（import type）は数えない。
// public.ts を通ると、用途の確かめ（gate.ts の checkUse）と出どころの記録（provenance）を必ず通る。内部（op・ops/*・
// reference・vars など）を直に読むと、その確かめを通らずに演算を走らせられ、研究の手直しが画面に直に響く。
// 今ある直の読み込みは front-imports.json に載せ、増やさない（ラチェット）。減ったら一覧も下げる。why は人が書く。
//   作り直す：FRONT_IMPORTS_WRITE=1 npx vitest run test/wpe/front-imports.test.ts（書いた why は残す）
// 見ないもの（独立レビュー 12/10）：shared の別のファイルを挟んで WPE の内部を読むもの（例：shared/recent.ts が wpe/reference を読み、
// 画面が recent を読む）。拾うのは src から shared/wpe への直の読み込みだけ。
// 一覧のどの項目にも why を書く（作り直しで足された項目は why が空になり、ここで落ちる）。
// 注意：内部を直に読んでよいか（たとえば run と登録した演算だけなら許すか）は、まだ決めていない（渡辺さんの判断）。
// 決まるまでは「増やさない」だけを守る。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { parseAst } from "rolldown/parseAst";
import { unexplainedGrowth, whyAfterWrite } from "../support/ratchetWhy";
import { describe, expect, it } from "vitest";
import { ratchet, sourceFiles } from "./calcSites";
import { mayWrite } from "../support/golden";

type Listed = { n: number; why?: string };
const LIST = join(__dirname, "front-imports.json");
const WPE = resolve("shared/wpe");
const PUBLIC = new Set(["shared/wpe/public.ts", "shared/wpe/publicPeriod.ts"]);

type Imp = { type?: string; source?: { value: unknown }; importKind?: string; exportKind?: string; specifiers?: { importKind?: string; exportKind?: string }[] };

/** 1つのファイルの、実行時に読む shared/wpe の内部（public.ts 以外）。型だけは数えない。後から読む import() も数える。 */
export function wpeInternalsIn(path: string, src: string): Record<string, number> {
  const ast = parseAst(src, { lang: path.endsWith(".tsx") ? "tsx" : "ts" }, path) as unknown as { body: Imp[] };
  const out: Record<string, number> = {};
  const add = (spec: unknown) => {
    if (typeof spec !== "string" || !spec.startsWith(".")) return;
    const abs = resolve(dirname(path), spec);
    if (!abs.startsWith(WPE + "/") && abs !== WPE) return;
    const target = relative(".", abs).replace(/\.(ts|tsx)$/, "") + ".ts";
    if (PUBLIC.has(target)) return;
    const k = `${path} -> ${target}`;
    out[k] = (out[k] ?? 0) + 1;
  };
  for (const n of ast.body) {
    if (n.type === "ImportDeclaration" || n.type === "ExportNamedDeclaration" || n.type === "ExportAllDeclaration") {
      if (!n.source) continue;
      const kind = n.importKind ?? n.exportKind;
      if (kind === "type") continue;
      const sp = n.specifiers ?? [];
      if (sp.length > 0 && sp.every((s) => (s.importKind ?? s.exportKind) === "type")) continue;
      add(n.source.value);
    }
  }
  // 後から読む import("…")
  for (const m of src.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) add(m[1]);
  return out;
}

const allNow = () => {
  const out: Record<string, number> = {};
  for (const abs of sourceFiles("src")) Object.assign(out, wpeInternalsIn(relative(".", abs), readFileSync(abs, "utf8")));
  return out;
};

describe("WPE の内部を読む所を拾う道具（反証の試験）", () => {
  it("public は数えない・型だけは数えない・値と型が混ざれば数える・import() も数える", () => {
    const src = `
      import { rainCoolPublic } from "../../shared/wpe/public";
      import type { Series } from "../../shared/wpe/types";
      import { type Val } from "../../shared/wpe/types";
      import { run, type Op } from "../../shared/wpe/op";
      export { hourMean } from "../../shared/wpe/ops/hour";
      const lazy = () => import("../../shared/wpe/reference");
      import { x } from "../../shared/other";`;
    expect(wpeInternalsIn("src/ui/X.tsx", src)).toEqual({
      "src/ui/X.tsx -> shared/wpe/op.ts": 1,
      "src/ui/X.tsx -> shared/wpe/ops/hour.ts": 1,
      "src/ui/X.tsx -> shared/wpe/reference.ts": 1,
    });
  });
});

describe("画面が読む WPE の内部（見直し B）", { timeout: 30_000 }, () => {
  const now = allNow();
  if (mayWrite(LIST, "FRONT_IMPORTS_WRITE")) {
    const prev: Record<string, Listed> = existsSync(LIST) ? JSON.parse(readFileSync(LIST, "utf8")) : {};
    writeFileSync(LIST, JSON.stringify(Object.fromEntries(Object.keys(now).sort().map((k) => { const why = whyAfterWrite(prev[k], now[k]); return [k, { n: now[k], ...(why ? { why } : {}) }]; })), null, 2) + "\n");
  }
  const listed: Record<string, Listed> = JSON.parse(readFileSync(LIST, "utf8"));
  const r = ratchet(listed, now);
  it("新しく内部を読まない（public.ts に入口を足す）", () => {
    expect(r.added, "shared/wpe/public.ts に入口を足して、そこを読む").toEqual([]);
  });
  it("一覧のどの項目にも why がある（作り直しで黙って足さない）", () => {
    expect(Object.keys(listed).filter((k) => !listed[k].why)).toEqual([]);
  });
  it("一覧の数より増やさない", () => {
    expect(r.grown).toEqual([]);
  });
  it("増えた項目には新しいわけを書く（前のわけのまま通さない）", () => {
    expect(unexplainedGrowth(listed)).toEqual([]);
  });
  it("減らしたら一覧も下げる（FRONT_IMPORTS_WRITE=1）", () => {
    expect(r.gone).toEqual([]);
  });
});
