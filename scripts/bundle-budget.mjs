// 最初に読む JS の大きさの見張り（改善レビュー 12/10 R-03）。vite build のあとに走らせる。
// 最初に読むもの = dist/client/index.html の <script type="module" src> と <link rel="modulepreload">。CSS は数えない（271kB、別に見る）。
// 合計（min と gzip）が scripts/bundle-budget.json の上限を超えたら 1 で終わる（check で落ちる）。
// 上限を上げるときは、同じ PR で bundle-budget.json の why に理由を書く。下げられたら下げる（遅らせる移し替えのあと）。
//   node scripts/bundle-budget.mjs [dist/client]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/** index.html から、最初に読む JS の一覧（重ならないよう 1 回ずつ）。 */
export function initialScripts(html) {
  // 属性の順に依らずに拾う（type と src のどちらが先でもよい）
  const tags = (re) => [...html.matchAll(re)].map((m) => m[0]);
  const attr = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]+)"`))?.[1];
  const srcs = tags(/<script\b[^>]*>/g).filter((t) => attr(t, "type") === "module").map((t) => attr(t, "src")).filter(Boolean);
  const pre = tags(/<link\b[^>]*>/g).filter((t) => attr(t, "rel") === "modulepreload").map((t) => attr(t, "href")).filter(Boolean);
  return [...new Set([...srcs, ...pre])];
}

/** dist の中の最初に読む JS の大きさ（バイト）。 */
export function measure(dist) {
  const html = readFileSync(join(dist, "index.html"), "utf8");
  const files = initialScripts(html).map((u) => {
    const buf = readFileSync(join(dist, u.replace(/^\//, "")));
    return { file: u, min: buf.length, gzip: gzipSync(buf, { level: 9 }).length };
  });
  return { files, min: files.reduce((a, f) => a + f.min, 0), gzip: files.reduce((a, f) => a + f.gzip, 0) };
}

/** 上限と比べる。超えた項目の文の並び（空ならよい）。 */
export function overBudget(m, budget) {
  const out = [];
  // 入口を 1 つも拾えなければ、0kB で通さない（index.html の書き方が変わったときの見逃し。独立レビュー 12/10）
  if (m.files.length === 0) out.push("index.html から最初に読む JS を 1 つも拾えなかった（読み方を直す）");
  if (m.min > budget.minKB * 1000) out.push(`最初に読む JS（min）${(m.min / 1000).toFixed(0)}kB が上限 ${budget.minKB}kB を超えた`);
  if (m.gzip > budget.gzipKB * 1000) out.push(`最初に読む JS（gzip）${(m.gzip / 1000).toFixed(0)}kB が上限 ${budget.gzipKB}kB を超えた`);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dist = process.argv[2] ?? "dist/client";
  const budget = JSON.parse(readFileSync(new URL("./bundle-budget.json", import.meta.url), "utf8"));
  const m = measure(dist);
  for (const f of m.files) console.log(`  ${f.file}  ${(f.min / 1000).toFixed(1)}kB（gzip ${(f.gzip / 1000).toFixed(1)}kB）`);
  console.log(`最初に読む JS：${(m.min / 1000).toFixed(0)}kB（gzip ${(m.gzip / 1000).toFixed(0)}kB）／上限 ${budget.minKB}kB（gzip ${budget.gzipKB}kB）`);
  const over = overBudget(m, budget);
  if (over.length) {
    for (const o of over) console.error(`NG ${o}`);
    process.exit(1);
  }
}
