// 決まりの小さな版の見張り（12/15 意味の鍵の再審査 MK-07・T26。データの形の版の見張り scripts/check-data-shape.mjs と同じ考え方）。
// 同じ版の期待を書き換えると、試験（test/data/rule-versions.test.ts）は通ってしまう。だから PR のとき、ベース（main）の
// test/data/rule-versions.json と比べる：ベースにある「決まり@版」の行を書き換えた・消したら止める（意味を変えたなら版を上げて新しい行を足す）。
// 使い方：node scripts/check-rule-versions.mjs <ベースの ref>（例 origin/main）。ベースが読めなければ何もしない（main への push など）。
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** ベースの記録と今の記録を比べ、問題の文を返す。 */
export function problemsOf(before, after) {
  const out = [];
  for (const k of Object.keys(before)) {
    if (!(k in after)) out.push(`${k} の行が消えています。前の版の記録は消しません。`);
    else if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) out.push(`${k} の期待が書き換えられています。意味を変えたなら版を上げ、新しい版の行を足してください。`);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const base = process.argv[2];
  const FILE = "test/data/rule-versions.json";
  let before = null;
  try {
    before = base ? execFileSync("git", ["show", `${base}:${FILE}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }) : null;
  } catch {
    before = null;
  }
  if (!before) {
    console.log("決まりの版：ベースの記録が読めないので比べません");
    process.exit(0);
  }
  const problems = problemsOf(JSON.parse(before), JSON.parse(readFileSync(FILE, "utf8")));
  if (problems.length) {
    for (const p of problems) console.error(`✗ ${p}`);
    process.exit(1);
  }
  console.log("決まりの版：前の版の記録は変わっていません");
}
