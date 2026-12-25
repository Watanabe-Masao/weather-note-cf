// 後から読む画面の css は、その画面を開いたときにしか届かない。別の画面の css にしかない class を使うと、先にそちらを開いていないかぎり形が付かない。
// 12/25 渡辺さんの iPhone の録画：暦の「もっと知る」の読みものへの入口は、形が今日のページの todayAnswer.css にしか無く、暦だけを開くと 1 行に伸びて横へはみ出した。
import { globSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { describe, expect, it } from "vitest";

type Files = Map<string, string>;
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const cssClasses = (css: string) => new Set([...strip(css).matchAll(/\.([a-zA-Z][\w-]+)/g)].map((m) => m[1]!));
/** className に書いた語（文字の中だけ。式の中の変数の名前は拾わない）。 */
const usedClasses = (src: string) =>
  new Set([...src.matchAll(/className=(?:"([^"]*)"|\{([^}]*)\})/g)].flatMap((m) => (m[1] !== undefined ? [m[1]] : [...m[2]!.matchAll(/["`']([^"`']*)["`']/g)].map((q) => q[1]!))).flatMap((s) => s.match(/[a-zA-Z][\w-]+/g) ?? []));

function resolve(files: Files, from: string, spec: string): string | null {
  if (!spec.startsWith(".")) return null;
  const at = normalize(join(dirname(from), spec));
  return ["", ".tsx", ".ts", "/index.ts", "/index.tsx"].map((e) => at + e).find((p) => files.has(p)) ?? null;
}

/** 入口（main と、後から読む画面）ごとに、一緒に届かない css の class を使う所。 */
export function strays(files: Files, main: string): string[] {
  const statics = new Map<string, string[]>();
  const roots = new Set<string>();
  for (const [f, text] of files) {
    const find = (re: RegExp) => [...text.matchAll(re)].map((m) => resolve(files, f, m[1]!)).filter((p): p is string => p !== null);
    if (f.endsWith(".css")) {
      statics.set(f, find(/^@import "([^"]+)";/gm));
      continue;
    }
    statics.set(f, find(/^(?:import|export)\s(?!type\b)[^;]*?"([^"]+)";?$/gm));
    for (const p of find(/\bimport\("([^"]+)"\)/g)) roots.add(p);
  }
  const reach = (root: string) => {
    const seen = new Set<string>();
    const todo = [root];
    for (let f = todo.pop(); f; f = todo.pop()) if (!seen.has(f)) (seen.add(f), todo.push(...(statics.get(f) ?? [])));
    return seen;
  };
  const first = reach(main);
  const all = [...files.keys()].filter((f) => f.endsWith(".css"));
  const classes = new Map(all.map((c) => [c, cssClasses(files.get(c)!)]));
  const out = new Set<string>();
  for (const root of [main, ...roots]) {
    const here = reach(root);
    const got = all.filter((c) => here.has(c) || first.has(c));
    for (const f of here) {
      if (f.endsWith(".css")) continue;
      for (const k of usedClasses(files.get(f)!)) {
        if (got.some((c) => classes.get(c)!.has(k))) continue;
        const other = all.filter((c) => classes.get(c)!.has(k));
        if (other.length) out.add(`${f} の .${k}（${other.join("・")} にしか無い。${root} を開いただけでは届かない）`);
      }
    }
  }
  return [...out].sort();
}

const read = (): Files => new Map(globSync("src/**/*.{ts,tsx,css}").filter((f) => statSync(f).isFile()).map((f) => [normalize(f), readFileSync(f, "utf8")]));

describe("拾う道具が読めること（反証の試験）", () => {
  const app = (book: string): Files =>
    new Map([
      ["src/main.tsx", 'import "./styles.css";\nconst A = () => import("./Today");\nconst B = () => import("./Book");'],
      ["src/styles.css", '@import "./styles/kit.css"; /* 部品 */'],
      ["src/styles/kit.css", ".btn { color: red; }"],
      ["src/Today.tsx", 'import "./today.css";\nexport const T = () => <p className="entry" />;'],
      ["src/today.css", "/* .ghost */ .entry { display: flex; }"],
      ["src/Book.tsx", book],
    ]);
  it("別の画面の css にしか無い class を使うと拾う", () => {
    expect(strays(app('export const B = () => <p className="btn entry" />;'), "src/main.tsx").map((s) => s.split("（")[0])).toEqual(["src/Book.tsx の .entry"]);
  });
  it("css を自分でも読めば拾わない。どこにも形の無い class も拾わない", () => {
    expect(strays(app('import "./today.css";\nexport const B = () => <p className="btn entry ghost" />;'), "src/main.tsx")).toEqual([]);
  });
});

it("どの画面も、使う class の css が一緒に届く（src 全部）", () => {
  const files = read();
  expect(files.size).toBeGreaterThan(300); // 読む所を間違えて 0 件で通らない
  expect(strays(files, "src/main.tsx"), "その css を使う側でも import する。2 画面で使う形は、小さな css に分ける（例 src/reading/readEntry.css）").toEqual([]);
});
