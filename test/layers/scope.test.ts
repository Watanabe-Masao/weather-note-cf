// 層の決まりの範囲（scope.ts）が、画面の増減に遅れないこと。決まりの中身（何を読んでよいか）はここでは見ない。
import { describe, expect, it } from "vitest";
import { appGraph, buildGraph } from "../structure/graph";
import { AREAS, FRAME, layerScope, type Page, PAGES, reachFrom, SEAMS, UNDECIDED_MAX } from "./scope";

const g = appGraph();
const scope = layerScope(g);
const entries = PAGES.flatMap((p) => p.entries);
const runtimeFrom = (f: string) => g.edges.filter((e) => e.from === f && e.kind === "runtime").map((e) => e.to);

describe("層の決まりの範囲は、画面の一覧と合っている", () => {
  it("画面を並べる所（main・App・app/・lazyScreens）が読む部品は、どれも PAGES（区分つき）か FRAME にある", () => {
    const shown = [...new Set(["src/main.tsx", "src/App.tsx", ...g.files.filter((f) => f.startsWith("src/app/")), "src/ui/lazyScreens.tsx"].flatMap(runtimeFrom))].filter((f) => f.endsWith(".tsx"));
    expect(shown.length).toBeGreaterThan(20);
    const missing = shown.filter((f) => !entries.includes(f) && !(f in FRAME)).sort();
    expect(missing, "新しい画面は、test/layers/scope.ts の PAGES に区分（対象・例外・対象外）を書く。区分が分からなければ渡辺さんに聞く").toEqual([]);
  });
  it("PAGES・FRAME・SEAMS のファイルは今もあり、入口は 1 回だけ出る", () => {
    const files = new Set(g.files);
    expect([...entries, ...Object.keys(FRAME), ...Object.keys(SEAMS)].filter((f) => !files.has(f))).toEqual([]);
    expect(entries.filter((f, i) => entries.indexOf(f) !== i || f in FRAME)).toEqual([]);
  });
  it("区分の決まっていない入口を増やさない（決まったら上限を下げる）", () => {
    expect(PAGES.filter((p) => p.area === "undecided").flatMap((p) => p.entries)).toHaveLength(UNDECIDED_MAX);
  });
  it("対象は今日のページだけ", () => {
    expect(PAGES.filter((p) => p.area === "target").map((p) => p.name)).toEqual(["今日"]);
  });
  it("今日のページは、対象外の画面の中身を、つなぎ目を通さずに読まない", () => {
    const today = new Set(scope.filesIn("target"));
    expect(PAGES.filter((p) => p.area === "outside").flatMap((p) => p.entries).filter((f) => today.has(f))).toEqual([]);
  });
  it("つなぎ目は、どれも今日のページから実際に届く（使わなくなった物を残さない）", () => {
    const open = reachFrom(g, PAGES.find((p) => p.area === "target")!.entries, new Set());
    expect(Object.keys(SEAMS).filter((f) => !open.has(f))).toEqual([]);
  });
  // 12/24 から、ほかの画面（いずれ移行する例外）の文も言葉の層へ移している。対象外の画面の文は入れない。
  it("言葉の層で画面に出る物は、どれも対象か、いずれ移行する画面に入る", () => {
    const words = g.files.filter((f) => f.startsWith("shared/words/"));
    expect(words.filter((f) => scope.areaOf(f) === "target").length).toBeGreaterThan(5);
    expect(words.filter((f) => ![null, "target", "later"].includes(scope.areaOf(f)))).toEqual([]);
  });
});

describe("範囲の決め方が働く（偽のファイルで）", () => {
  const files: Record<string, string> = {
    "src/Today.tsx": `import { Card } from "./cards/Card"; import type { T } from "./types"; const L = () => import("./later"); import { Open } from "./screens";`,
    "src/cards/Card.tsx": `import { mid } from "../mid"; export const Card = mid;`, // 別のフォルダの札（B17）
    "src/mid.ts": `export { w as mid } from "../shared/words/w";`, // 間に 1 ファイル（B18）
    "shared/words/w.ts": "export const w = 1;",
    "src/types.ts": "export type T = 1;",
    "src/later.ts": "export const l = 1;",
    "src/screens.tsx": `export const Open = () => import("./Book");`,
    "src/Book.tsx": `import { both } from "./both"; export const Book = both;`,
    "src/Compare.tsx": `import { mid } from "./mid"; import { both } from "./both"; export const Compare = [mid, both];`,
    "src/both.ts": "export const both = 1;",
    "src/lone.ts": "export const lone = 1;",
  };
  const page = (name: string, area: Page["area"], f: string): Page => ({ name, area, entries: [f], by: "" });
  const pages = [page("今日", "target", "src/Today.tsx"), page("比べる", "later", "src/Compare.tsx"), page("絵本", "outside", "src/Book.tsx")];
  const fake = buildGraph(Object.keys(files), (p) => files[p]!);
  const s = layerScope(fake, pages, ["src/screens.tsx"]);

  it("別のフォルダの札・間に挟んだファイル・後から読む部品も対象に入る", () => {
    expect(s.filesIn("target")).toEqual(["shared/words/w.ts", "src/Today.tsx", "src/cards/Card.tsx", "src/later.ts", "src/mid.ts"]);
  });
  it("つなぎ目で止まり、その先の画面と、つなぎ目そのものは対象に入れない", () => {
    expect([s.areaOf("src/screens.tsx"), s.areaOf("src/Book.tsx")]).toEqual([null, "outside"]);
    expect(layerScope(fake, pages, []).areaOf("src/Book.tsx")).toBe("target");
  });
  it("2 つの区分から読まれるファイルは強い方の区分にし、読む画面を全部返す", () => {
    expect([s.areaOf("src/mid.ts"), s.pagesOf("src/mid.ts")]).toEqual(["target", ["今日", "比べる"]]);
    expect([s.areaOf("src/both.ts"), s.pagesOf("src/both.ts")]).toEqual(["later", ["比べる", "絵本"]]);
    expect(AREAS).toEqual(["target", "later", "undecided", "outside"]);
  });
  it("型だけの読み込みはたどらない。どこからも届かないファイルは null", () => {
    expect([s.areaOf("src/types.ts"), s.areaOf("src/lone.ts")]).toEqual([null, null]);
  });
});
