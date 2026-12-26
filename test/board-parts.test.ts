// 「比べる」「日ごと」の画面の部品は、最初に読む JS に入れない（src/ui/boardParts.ts を後から読む、12/25 構造の見直し）。
// 大きさの上限（scripts/bundle-budget.mjs）だけだと、小さい部品が 1 つ戻っても余白の中に隠れるので、読み込みの線で見る。
import { describe, expect, it } from "vitest";
import { appGraph, buildGraph, type Graph } from "./structure/graph";

const BOARD = "src/ui/boardParts.ts";

/** 入口から、後から読む線を通らずに届くファイル（＝最初に読む JS）。 */
function firstLoad(g: Pick<Graph, "edges">, entry: string): Set<string> {
  const seen = new Set([entry]);
  for (const f of seen) for (const e of g.edges) if (e.from === f && e.kind === "runtime" && !e.lazy) seen.add(e.to);
  return seen;
}

describe("比べる・日ごとの部品は、後から読む", () => {
  it("boardParts とその部品は、最初に読む JS から届かない", () => {
    const g = appGraph();
    const parts = g.edges.filter((e) => e.from === BOARD && e.kind === "runtime").map((e) => e.to);
    expect(parts.length).toBeGreaterThanOrEqual(6);
    const first = firstLoad(g, "src/main.tsx");
    expect(first.has("src/App.tsx")).toBe(true);
    // 日ごとの概要の札（GlanceTiles）と項目の表（metricById）も parts から使う。WPE の公開の入口は項目の表だけが読む（12/26、合わせて約 100kB）。
    expect(parts).toEqual(expect.arrayContaining(["src/ui/DayGlance.tsx", "src/metrics.ts"]));
    expect([...first].filter((f) => f === "shared/wpe/public.ts"), "名前と単位だけなら src/metricNames.ts を使う").toEqual([]);
    expect([BOARD, ...parts].filter((f) => first.has(f)), "App などから直に読まず、useBoardParts（src/ui/lazyScreens.tsx）の parts から使う").toEqual([]);
  });
  it("直に読む線が 1 本でも戻れば見つかる（偽のファイルで）", () => {
    const files: Record<string, string> = {
      "src/main.tsx": `import { a } from "./a"; import type { T } from "./t"; export const l = () => import("./later");`,
      "src/a.ts": `export { b as a } from "./b";`,
      "src/b.ts": "export const b = 1;",
      "src/t.ts": "export type T = 1;",
      "src/later.ts": "export const x = 1;",
    };
    expect([...firstLoad(buildGraph(Object.keys(files), (p) => files[p]!), "src/main.tsx")].sort()).toEqual(["src/a.ts", "src/b.ts", "src/main.tsx"]);
  });
});
