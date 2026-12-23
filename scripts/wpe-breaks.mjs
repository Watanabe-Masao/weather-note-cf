// WPE M6 試験 D：「わざと壊すと落ちる・戻すと通る」を一覧（test/wpe/breaks.json）のとおりに確かめる（npm run wpe-breaks）。
// 1 件ずつ：元のファイルを読む → from を to に（ちょうど 1 回）→ 試験を走らせ、落ちること・expect に合う名前の試験が落ちたことを見る
// → 必ず元に戻す（失敗しても）→ もう一度走らせ、通ることを見る。最後に表を出す（PR・Phase 8 の記録に貼る）。
// PR ごとの CI には入れない（1 件ごとに試験を 2 回走らせるので重い）。一覧が今のコードに当たるか（壊す所・試験の名前）は CI で見る（test/wpe/breaks-fresh.test.ts）。
// 壊すと本当に落ちるかは、ここを回さないと分からないので、毎日 1 回、定時に全部を回す（.github/workflows/wpe-breaks.yml）。壊した差分はコミットしない：終わったら作業の木に差分が無いことも確かめる。
// 使い方：npm run wpe-breaks [-- D-02 D-05]（id を並べるとそれだけ）
//   分けて回す：-- --shard 1/4 --out 1.json。まとめる：-- --collect <結果のフォルダ> --report report.md（結果の無い id も不合格に数える）
import { execFileSync, spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { judge, report, shard } from "./wpe-breaks-lib.mjs";

const list = JSON.parse(readFileSync("test/wpe/breaks.json", "utf8")).breaks;
const { values: opt, positionals: only } = parseArgs({
  allowPositionals: true,
  options: { shard: { type: "string" }, out: { type: "string" }, collect: { type: "string" }, report: { type: "string" } },
});
const sha = execFileSync("git", ["rev-parse", "--short", "HEAD"]).toString().trim();

if (opt.collect) {
  const got = readdirSync(opt.collect).filter((f) => f.endsWith(".json")).flatMap((f) => JSON.parse(readFileSync(join(opt.collect, f), "utf8")));
  const result = judge(list, got);
  const text = report(result, { sha, url: process.env.RUN_URL ?? "" });
  if (opt.report) writeFileSync(opt.report, text);
  console.log(text);
  process.exit(result.failed.length ? 1 : 0);
}

const unknown = only.filter((id) => !list.some((b) => b.id === id));
if (unknown.length) throw new Error(`一覧に無い id：${unknown.join("、")}`);
const pick = only.length ? list.filter((b) => only.includes(b.id)) : opt.shard ? shard(list, opt.shard) : list;
// GitHub の上では、わざと落とした試験が実行のまとめや注記に「失敗」と出ないよう、子の試験には GitHub の印を渡さない。
const { GITHUB_ACTIONS: _a, GITHUB_STEP_SUMMARY: _s, ...env } = process.env;
const run = (tests) => spawnSync("npx", ["vitest", "run", ...tests], { encoding: "utf8", env: { ...env, CI: "1" } });
const failedNames = (out) => [...out.matchAll(/^\s*(?:×|✗|FAIL)\s+(.+)$/gm)].map((m) => m[1].trim());

const rows = [];
for (const b of pick) {
  const orig = readFileSync(b.file, "utf8");
  const n = orig.split(b.from).length - 1;
  if (n !== 1) {
    rows.push({ ...b, ok: false, note: `置き換える文字が ${n} 回（1 回のはず）：ソースが変わった。一覧を直す` });
    continue;
  }
  let broken;
  try {
    writeFileSync(b.file, orig.replace(b.from, b.to));
    broken = run(b.tests);
  } finally {
    writeFileSync(b.file, orig);
  }
  const names = failedNames(`${broken.stdout}\n${broken.stderr}`);
  const hit = names.filter((x) => new RegExp(b.expect).test(x));
  const restored = run(b.tests);
  const ok = broken.status !== 0 && hit.length > 0 && restored.status === 0;
  rows.push({ ...b, ok, note: `壊す：${broken.status !== 0 ? "落ちた" : "通ってしまった"}（${hit.length ? hit[0].slice(0, 90) : names[0]?.slice(0, 90) ?? "落ちた試験の名前が読めない"}）／戻す：${restored.status === 0 ? "通る" : "落ちる"}` });
}
const dirty = execFileSync("git", ["status", "--porcelain", "--", ...new Set(pick.map((b) => b.file))]).toString().trim();
console.log(`### わざと壊す（${sha}）\n\n| id | 約束を破る壊し方 | 壊した所 | 結果 | 記録 |\n|---|---|---|---|---|`);
for (const r of rows) console.log(`| ${r.id} | ${r.kind} | \`${r.file}\` | ${r.ok ? "○" : "×"} | ${r.note} |`);
if (dirty) console.log(`\n**作業の木に差分が残っている**：\n${dirty}`);
// 戻し損ねがあれば結果を残さない（後の結果が信じられない）。まとめる側が「確かめられなかった」に数える。
if (opt.out && !dirty) writeFileSync(opt.out, JSON.stringify(rows.map(({ id, ok, note }) => ({ id, ok, note }))));
const bad = rows.filter((r) => !r.ok).length;
console.log(`\n${rows.length} 件中 ${rows.length - bad} 件で、壊すと落ち、戻すと通った。`);
process.exit(bad || dirty ? 1 : 0);
