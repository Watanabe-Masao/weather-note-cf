// 画面側で気象の値をまとめて計算している場所を、構文木から数える（WPE V15-1-02・D-03、test/wpe/calcSites.ts）。
// 最初の版：数えるだけで、増えても落とさない。一覧は test/wpe/calc-sites.json（WPE_WRITE=1 npx vitest run test/wpe/calc-sites.test.ts で書く）。
// 落とすのは、構文木の読み取りが壊れたとき（D-03 の土台が動かない）だけ。一覧と違えば、違いを出力に書くだけ（ほかのスレッドの作業を止めない）。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allSites, countsOf, sitesIn, sourceFiles } from "./calcSites";

const LIST = join(__dirname, "calc-sites.json");

describe("構文木の土台（D-03）", () => {
  it("src のすべてのファイルを rolldown の parseAst で読める", () => {
    const bad: string[] = [];
    for (const f of sourceFiles()) {
      try {
        sitesIn(f);
      } catch (e) {
        bad.push(`${f}: ${String(e).slice(0, 120)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("数える形を見分ける（reduce・Math.max(...x)・名前の呼び出し）。広げない Math.max は数えない", () => {
    const s = sitesIn(
      "x.ts",
      ["const a = xs.reduce((t, v) => t + v, 0);", "const b = Math.max(...xs);", "const c = Math.max(1, 2);", "const d = mean(xs);", "const e = other(xs);"].join("\n"),
    );
    expect(s.map((x) => `${x.line}:${x.kind}:${x.name}`)).toEqual(["1:reduce:reduce", "2:extreme:Math.max", "4:helper:mean"]);
  });
});

describe("画面側の計算の場所の一覧（まだ予算にしない）", () => {
  const now = countsOf(allSites());
  if (process.env.WPE_WRITE) it("一覧を書く", () => writeFileSync(LIST, JSON.stringify(now, null, 2) + "\n"));
  it("一覧（calc-sites.json）と違えば、違いを書く（落とさない）", () => {
    const listed: Record<string, Record<string, number>> = existsSync(LIST) ? JSON.parse(readFileSync(LIST, "utf8")) : {};
    const files = new Set([...Object.keys(now), ...Object.keys(listed)]);
    const diff = [...files].flatMap((f) => {
      const a = JSON.stringify(listed[f] ?? {});
      const b = JSON.stringify(now[f] ?? {});
      return a === b ? [] : [`${f}: ${a} → ${b}`];
    });
    if (diff.length) console.warn(`画面側の計算の場所が一覧と違う（WPE_WRITE=1 で書き直す）：\n${diff.join("\n")}`);
    expect(Object.keys(now).length).toBeGreaterThan(0);
  });
});
