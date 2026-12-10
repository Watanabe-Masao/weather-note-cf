// 最初に読む JS の大きさの見張り（scripts/bundle-budget.mjs、改善レビュー 12/10 R-03）の、読み方と比べ方。
// 本物の大きさは check の vite build のあとに scripts/bundle-budget.mjs が測る（ここでは build しない）。
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { initialScripts, measure, overBudget } from "../scripts/bundle-budget.mjs";
import budget from "../scripts/bundle-budget.json";

describe("最初に読む JS の大きさの見張り", () => {
  it("index.html から、入口の script と modulepreload を 1 回ずつ拾う（CSS や後から読む塊は拾わない）", () => {
    const html = `<script type="module" crossorigin src="/assets/index-a.js"></script>
      <link rel="modulepreload" crossorigin href="/assets/b.js"><link rel="modulepreload" href="/assets/b.js">
      <link rel="stylesheet" href="/assets/index.css">`;
    expect(initialScripts(html)).toEqual(["/assets/index-a.js", "/assets/b.js"]);
    // 属性の順が違っても拾う
    expect(initialScripts(`<script src="/assets/x.js" type="module"></script><link href="/assets/y.js" rel="modulepreload">`)).toEqual(["/assets/x.js", "/assets/y.js"]);
  });
  it("入口を 1 つも拾えなければ落とす（0kB で通さない）", () => {
    expect(overBudget({ files: [], min: 0, gzip: 0 }, { minKB: 10, gzipKB: 10 })).toHaveLength(1);
  });
  it("合計を測り、上限を超えたら言う（min と gzip を別に）", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-"));
    mkdirSync(join(dir, "assets"));
    writeFileSync(join(dir, "index.html"), `<script type="module" src="/assets/a.js"></script><link rel="modulepreload" href="/assets/b.js">`);
    writeFileSync(join(dir, "assets/a.js"), "x".repeat(3000));
    writeFileSync(join(dir, "assets/b.js"), "y".repeat(2000));
    const m = measure(dir);
    expect(m.min).toBe(5000);
    expect(overBudget(m, { minKB: 4, gzipKB: 100 })).toHaveLength(1);
    expect(overBudget(m, { minKB: 10, gzipKB: 100 })).toEqual([]);
  });
  it("上限には理由が書いてある", () => {
    expect(budget.minKB).toBeGreaterThan(0);
    expect(budget.gzipKB).toBeGreaterThan(0);
    expect(budget.why.length).toBeGreaterThan(10);
  });
});
