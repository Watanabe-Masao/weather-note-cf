// WPE の依存の図（Phase 1・V15-1-03）：登録した演算の needs・uses から作る。手で書かない（src/core/map.ts と同じ作り）。
// 図の文書（docs/wpe-map.md）は test/wpe/wpe-map.test.ts が作って見張る（npm run wpe-map）。
// 落とすもの（試験）：登録に無い演算を使う・材料の名前が分からない・循環（自分自身を含む）。
// 実行時の記録（trace）は持たない（A07）。図は「コードがそう書いてある」だけで、効くことが確かめられたという意味ではない。
import { type Op, opName } from "./op";
import { type Recipe, RECIPES, recipeName } from "./recipes";
import { OPS } from "./registry";
import { VARS } from "./vars";

/** 材料（演算が受け取る系列）の名前と言葉：変数の登録（shared/wpe/vars.ts）から。"hour.*" は時別のどれでも。ここに無い名前を needs に書くと試験が落とす。 */
export const MATERIALS: Record<string, string> = {
  ...Object.fromEntries(VARS.map((v) => [v.id, `${v.label}（${v.time}${v.nature === "continuous" ? "" : `・${v.nature}`}、${v.unit}）`])),
  "hour.*": "時別の値（ある時刻の、何日分か。受け付ける時間の意味は演算ごと）",
};

export interface WpeEdge {
  from: string;
  to: string;
  kind: "material" | "op";
}

/** 線：材料 → 演算、演算 → 演算（uses）、演算 → 組み合わせ（recipes.ts の uses、ER-08）。 */
export function wpeEdges(ops: readonly Op<string>[] = OPS, recipes: readonly Recipe[] = ops === OPS ? RECIPES : []): WpeEdge[] {
  return [
    ...ops.flatMap((op) => [
      ...op.needs.map((m) => ({ from: `m:${m}`, to: opName(op), kind: "material" as const })),
      ...(op.uses ?? []).map((u) => ({ from: u, to: opName(op), kind: "op" as const })),
    ]),
    ...recipes.flatMap((r) => r.uses.map((u) => ({ from: u, to: recipeName(r), kind: "op" as const }))),
  ];
}

/** 登録に無い演算・知らない材料（"演算の名前 → 使う物" の組）。無ければ []。 */
export function unknownDeps(ops: readonly Op<string>[] = OPS, recipes: readonly Recipe[] = ops === OPS ? RECIPES : []): string[] {
  const names = new Set(ops.map(opName));
  return wpeEdges(ops, recipes)
    .filter((e) => (e.kind === "op" ? !names.has(e.from) : !(e.from.slice(2) in MATERIALS)))
    .map((e) => `${e.to} → ${e.from}`);
}

/** 循環（自分自身を使うのも含む）。見つかった輪を1つ（名前の並び）。無ければ null。 */
export function cycleOf(ops: readonly Op<string>[] = OPS): string[] | null {
  const next = new Map<string, string[]>();
  for (const e of wpeEdges(ops)) if (e.kind === "op") next.set(e.from, [...(next.get(e.from) ?? []), e.to]);
  const state = new Map<string, "open" | "done">();
  const path: string[] = [];
  const visit = (n: string): string[] | null => {
    if (state.get(n) === "open") return [...path.slice(path.indexOf(n)), n];
    if (state.get(n) === "done") return null;
    state.set(n, "open");
    path.push(n);
    for (const m of next.get(n) ?? []) {
      const c = visit(m);
      if (c) return c;
    }
    path.pop();
    state.set(n, "done");
    return null;
  };
  for (const op of ops) {
    const c = visit(opName(op));
    if (c) return c;
  }
  return null;
}

const node = (k: string) => k.replace(/[^A-Za-z0-9]/g, "_");

/** 図（Mermaid）：左に材料、右に演算（名前・版・段・数の名前）。users は演算ごとの使っている所（ファイル）。 */
export function wpeMermaid(ops: readonly Op<string>[] = OPS, users: Record<string, string[]> = {}): string {
  const used = new Set(wpeEdges(ops).map((e) => e.from));
  const lines = ["flowchart LR", "  subgraph 材料"];
  for (const [k, label] of Object.entries(MATERIALS)) if (used.has(`m:${k}`)) lines.push(`    ${node(`m:${k}`)}["${label}<br><code>${k}</code>"]`);
  lines.push("  end");
  for (const stage of [1, 2, 3] as const) {
    const xs = ops.filter((o) => o.stage === stage);
    if (!xs.length) continue;
    lines.push(`  subgraph 段${stage}`);
    for (const o of xs) {
      const ps = Object.keys(o.params);
      lines.push(`    ${node(opName(o))}["${o.label}<br><code>${opName(o)}</code> ${o.grain}${ps.length ? `<br><small>数：${ps.join("・")}</small>` : ""}"]`);
    }
    lines.push("  end");
  }
  const recipes = ops === OPS ? RECIPES : [];
  if (recipes.length) {
    lines.push("  subgraph 組み合わせ");
    for (const r of recipes) lines.push(`    ${node(recipeName(r))}["${r.label}<br><code>${recipeName(r)}</code>"]`);
    lines.push("  end");
  }
  const files = [...new Set(Object.values(users).flat())].sort();
  if (files.length) {
    lines.push("  subgraph 使っている所");
    for (const f of files) lines.push(`    ${node(`f:${f}`)}["<code>${f}</code>"]`);
    lines.push("  end");
  }
  for (const e of wpeEdges(ops)) lines.push(`  ${node(e.from)} --> ${node(e.to)}`);
  for (const [op, fs] of Object.entries(users)) for (const f of fs) lines.push(`  ${node(op)} -.-> ${node(`f:${f}`)}`);
  return lines.join("\n");
}
