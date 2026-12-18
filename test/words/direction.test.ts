// 依存の向き（言葉の成立条件の共通仕様 第 3 版 1 章、判断 1 の条件）：事実と保証の正本（shared/wpe・shared/claims・shared/x1）は
// 言葉の層（shared/words）を import しない。言葉の層は正本を読むだけ。
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
// from つきの import・export、副作用だけの import "x"、動的な import("x")。
const IMPORT = /(?:import|export)[^"'`;]*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;
const importsOf = (src: string) => [...src.matchAll(IMPORT)].map((m) => m[1] ?? m[2] ?? m[3]!);

describe("言葉の層への逆向きの依存が無い", () => {
  for (const dir of ["shared/wpe", "shared/claims", "shared/x1"]) {
    it(`${dir} は shared/words を読まない`, () => {
      const bad = files(dir).flatMap((f) => importsOf(readFileSync(f, "utf8")).filter((s) => /(^|\/)words\//.test(s)).map((s) => `${f} → ${s}`));
      expect(bad).toEqual([]);
    });
  }
  it("shared/words は期間の集計の入口（publicPeriod）・期間との比べの主張（periodLow）を値として読まない（R6-06：型だけはよい）", () => {
    const VALUE_IMPORT = /^import\s+(?!type\b)[^"']*from\s*["']([^"']+)["']/gm;
    const bad = files("shared/words").flatMap((f) =>
      [...readFileSync(f, "utf8").matchAll(VALUE_IMPORT)].map((m) => m[1]!).filter((s) => /publicPeriod|periodLow|wpe\/registry|wpe\/ops\//.test(s)).map((s) => `${f} → ${s}`),
    );
    expect(bad).toEqual([]);
  });
  it("見張りが働く（偽の import を見つける）", () => {
    expect(importsOf(`import { x } from "../words/verdict";`)).toEqual(["../words/verdict"]);
    expect(importsOf(`const m = import("../../shared/words/range");`)).toEqual(["../../shared/words/range"]);
    expect(importsOf(`import "../words/verdict";`)).toEqual(["../words/verdict"]);
  });
});
