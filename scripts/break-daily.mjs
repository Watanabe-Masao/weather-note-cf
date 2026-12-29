// 毎日の壊して確かめる確認の結果を合わせて、知らせの文を作る（.github/workflows/break-check.yml）。
//   node scripts/break-daily.mjs <結果を置いた所> <知らせを書く所>
// 気づけていない物があれば終わりの値は 1。台帳は test/quality/rules/ にある物を全部見る（workflow に足し忘れた台帳は「結果が無い」になる）。
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dailyOf, dailyReport } from "./break-check-lib.mjs";

const [dir, reportPath] = process.argv.slice(2);
const RULES = "test/quality/rules";
const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const names = readdirSync(RULES).filter((f) => f.endsWith(".json") && !f.endsWith(".result.json")).map((f) => f.slice(0, -5)).sort();
const ledgers = names.map((name) => ({ name, ledger: read(join(RULES, `${name}.json`)) }));
const results = Object.fromEntries(names.map((n) => [n, join(dir, `${n}.result.json`)]).filter(([, p]) => existsSync(p)).map(([n, p]) => [n, read(p)]));
const out = dailyOf(ledgers, results);
writeFileSync(reportPath, dailyReport(out, { sha: (process.env.GITHUB_SHA ?? "手元").slice(0, 7), url: process.env.RUN_URL ?? "" }));
process.exit(out.failed.length ? 1 : 0);
