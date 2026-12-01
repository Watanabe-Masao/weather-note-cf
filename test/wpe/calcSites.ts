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

type Node = { type?: string; start?: number; [k: string]: unknown };

/** 1つのファイルの場所。読めなければ投げる（土台の確かめ：すべてのファイルが読めること）。 */
export function sitesIn(path: string, src = readFileSync(path, "utf8")): Site[] {
  const ast = parseAst(src, { lang: path.endsWith(".tsx") ? "tsx" : "ts" }, path) as unknown as Node;
  const lineAt = (pos: number) => src.slice(0, pos).split("\n").length;
  const out: Site[] = [];
  const file = relative(".", path);
  const walk = (n: unknown): void => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(walk);
    const node = n as Node;
    if (node.type === "CallExpression") {
      const callee = node.callee as Node;
      const args = (node.arguments as Node[]) ?? [];
      if (callee?.type === "MemberExpression") {
        const prop = (callee.property as Node)?.name as string | undefined;
        const obj = (callee.object as Node)?.name as string | undefined;
        if (prop === "reduce") out.push({ file, line: lineAt(node.start ?? 0), kind: "reduce", name: "reduce" });
        else if (obj === "Math" && (prop === "max" || prop === "min") && args.some((a) => a?.type === "SpreadElement"))
          out.push({ file, line: lineAt(node.start ?? 0), kind: "extreme", name: `Math.${prop}` });
      } else if (callee?.type === "Identifier" && HELPERS.has(callee.name as string)) {
        out.push({ file, line: lineAt(node.start ?? 0), kind: "helper", name: callee.name as string });
      }
    }
    for (const [k, v] of Object.entries(node)) if (k !== "start" && k !== "end" && k !== "type") walk(v);
  };
  walk(ast);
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
