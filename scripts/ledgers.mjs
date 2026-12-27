// 見張りの表（一覧）を、今のコードに合わせてまとめて直す。
//
//   npm run ledgers            直してから、確かめまで行う
//   npm run ledgers -- --check 直さず、確かめだけ
//
// 機械で直すのは、答えが 1 つに決まる物だけ：消えた場所を外す・減った数を下げる・ファイルを移しただけの場所のわけを引き継ぐ・
// コードから作る文書を作り直す。増えた物・新しい物は、わけが空か「（増えた：」の印の付いた形で載せる。印とわけは人が書く
// （書くまで、ふだんの試験が落ちる。決まりは test/support/ratchetWhy.ts の rewriteList）。
//
// 意味や答えの記録（MEANING）は、ここでは書き直さない。落ちたら、その変更で答えを変えてよいかを先に確かめる。
// 新しい合図（*_WRITE）を足したら、LISTS か MEANING に載せる（載せ忘れは test/ledgers.test.ts が落とす）。
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** まとめて直す一覧。env は、その試験を書き直しで回す合図。 */
export const LISTS = [
  { test: "test/numbers/rounding.test.ts", env: { NUMBERS_WRITE: "1" }, file: "test/numbers/rounding-sites.json" },
  { test: "test/ui/no-value-literal.test.ts", env: { NOVALUE_WRITE: "1" }, file: "test/ui/no-value-literal.json" },
  { test: "test/ui/hardcode.test.ts", env: { HARDCODE_WRITE: "down" }, file: "test/ui/hardcode-budget.json" },
  { test: "test/wpe/calc-sites.test.ts", env: { WPE_WRITE: "1" }, file: "test/wpe/calc-sites.json" },
  { test: "test/wpe/routes.test.ts", env: { WPE_WRITE: "1" }, file: "test/wpe/api-routes.json" },
  { test: "test/wpe/front.test.ts", env: { WPE_WRITE: "1" }, file: "test/wpe/outbound-front.json" },
  { test: "test/wpe/contracts.test.ts", env: { WPE_WRITE: "1" }, file: "test/wpe/outbound.json" },
  { test: "test/wpe/thresholds-watch.test.ts", env: { WPE_WRITE: "1" }, file: "test/wpe/threshold-sites.json" },
  { test: "test/wpe/front-imports.test.ts", env: { FRONT_IMPORTS_WRITE: "1" }, file: "test/wpe/front-imports.json" },
  { test: "test/structure/file-size.test.ts", env: { FILESIZE_WRITE: "1" }, file: "test/structure/file-size.json" },
  { test: "test/structure/structure.test.ts", env: { STRUCTURE_WRITE: "1" }, file: "test/structure/baseline.json" },
  { test: "test/data/core-map.test.ts", env: { CORE_MAP_WRITE: "1" }, file: "docs/core-map.md" },
  { test: "test/wpe/kinds.test.ts", env: { WPE_MAP_WRITE: "1" }, file: "docs/wpe-kinds.md" },
  { test: "test/data/time-bands.test.ts", env: { TIME_BANDS_WRITE: "1" }, file: "docs/time-bands.md" },
  { test: "test/data/data-holdings.test.ts", env: { HOLDINGS_WRITE: "1" }, file: "docs/data-holdings.md" },
  { test: "test/data/watch-list.test.ts", env: { WATCH_LIST_WRITE: "1" }, file: "docs/watch-list.md" },
  { test: "test/research/destinations.test.ts", env: { RESEARCH_LIST_WRITE: "1" }, file: "docs/research-list.md" },
];

/** 書き直すと意味や答えが変わる記録。まとめては直さない。 */
export const MEANING = [
  { test: "test/wpe/thresholds.test.ts", env: "WPE_WRITE", what: "判定条件（しきい値）の記録" },
  { test: "test/wpe/wpe-map.test.ts", env: "WPE_MAP_WRITE", what: "WPE の図と、演算の答えの記録（npm run wpe-map）" },
  { test: "test/wpe/reference.test.ts", env: "WPE_MAP_WRITE", what: "基準の答えの記録（npm run wpe-map）" },
  { test: "test/wpe/recipe-golden.test.ts", env: "WPE_MAP_WRITE", what: "組み合わせの答えの記録（npm run wpe-map）" },
  { test: "test/words/rain-shape.test.ts", env: "WPE_MAP_WRITE", what: "雨の降り方の文の表（npm run wpe-map）" },
  { test: "test/words/maxRun-scenarios.test.ts", env: "WPE_MAP_WRITE", what: "最高気温の続きの文の表（npm run wpe-map）" },
  { test: "test/data/day-flow.test.ts", env: "WPE_MAP_WRITE", what: "流れの状態の表（npm run wpe-map）" },
  { test: "test/data/rule-versions.test.ts", env: "RULES_WRITE", what: "決まりの版の記録" },
  { test: "test/data/sky-baseline.test.ts", env: "SKY_BASELINE_WRITE", what: "空色の固定の事例" },
  { test: "test/data/air-standards.test.ts", env: "AIR_WRITE", what: "空気の基準値の文と数の記録" },
  { test: "test/quality/protection-map.test.ts", env: "PROTECT_WRITE", what: "守られ方の地図（守りの無い大きいファイルを増やさない）" },
];

/** 直したあとに回す確かめ：上の一覧と、わざと壊す一覧の壊す所・新しいファイルの置き場所。 */
const CHECKS = [...LISTS.map((l) => l.test), "test/quality/ledger-finds.test.ts", "test/wpe/breaks-fresh.test.ts", "test/layers/layers.test.ts", "test/quality/sentences.test.ts"];

const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : /\.(tsx?|js)$/.test(e.name) ? [join(d, e.name)] : []));
const count = (text, s) => text.split(s).length - 1;

/**
 * わざと壊す一覧の、壊す所が動いた物。その文字が別のファイルにちょうど 1 か所あれば、候補として返す。
 * 書き直しはしない：守りも一緒に移ったかは、読んで決める（docs/thread-rules.md「道を移したら、守りも移す」）。
 */
export function movedFinds(items, files) {
  return items
    .filter((m) => m.find && count(files[m.file] ?? "", m.find) !== 1)
    .map((m) => {
      const hits = Object.keys(files).filter((f) => f !== m.file && count(files[f], m.find) > 0);
      return { ...m, to: hits.length === 1 && count(files[hits[0]], m.find) === 1 ? hits[0] : null };
    });
}

function findItems() {
  const dir = "test/quality/rules";
  const rules = readdirSync(dir)
    .filter((f) => f.endsWith(".json") && !f.endsWith(".result.json"))
    .flatMap((f) => (JSON.parse(readFileSync(join(dir, f), "utf8")).rules ?? []).flatMap((r) => (r.mutations ?? []).map((m) => ({ list: join(dir, f), id: m.id, file: m.file, find: m.find }))));
  const wpe = JSON.parse(readFileSync("test/wpe/breaks.json", "utf8")).breaks.map((b) => ({ list: "test/wpe/breaks.json", id: b.id, file: b.file, find: b.from }));
  return [...rules, ...wpe];
}

function vitest(tests, env = {}) {
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/_WRITE$/.test(k)));
  const r = spawnSync("npx", ["vitest", "run", "--silent=true", ...tests], { encoding: "utf8", env: { ...clean, ...env }, maxBuffer: 1 << 28 });
  // 書き直しの回は、わけが空の所で落ちてよい。試験が 1 つも回らなかったときは「直す物が無い」と見せない。
  if (!/Test Files .*\d/.test(r.stdout ?? "")) throw new Error(`試験を回せませんでした：\n${r.stdout}\n${r.stderr}`);
  return r;
}

/** 書き直しで動いた所（名前 → 前 → 後）。一覧の値は数か { n } か { lines }。 */
function changes(before, after) {
  const num = (v) => (typeof v === "number" ? v : (v?.n ?? v?.lines));
  if (Array.isArray(before) || typeof before !== "object") return [];
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return keys.filter((k) => num(before[k]) !== num(after[k])).map((k) => `${k}：${num(before[k]) ?? "なし"} → ${num(after[k]) ?? "なし"}`);
}

function main() {
  const read = (f) => (existsSync(f) ? readFileSync(f, "utf8") : "");
  if (!process.argv.includes("--check")) {
    // 同じ合図の物はまとめて 1 回で回す（合図は、一覧の試験だけに渡る）
    const groups = Map.groupBy(LISTS, (l) => JSON.stringify(l.env));
    const before = Object.fromEntries(LISTS.map((l) => [l.file, read(l.file)]));
    for (const [env, ls] of groups) vitest(ls.map((l) => l.test), JSON.parse(env));
    const changed = LISTS.filter((l) => read(l.file) !== before[l.file]);
    console.log(changed.length ? "直した表：" : "直す表はありませんでした。");
    for (const l of changed) {
      console.log(`  ${l.file}`);
      if (l.file.endsWith(".json")) for (const c of changes(JSON.parse(before[l.file] || "{}"), JSON.parse(read(l.file))).slice(0, 20)) console.log(`    ${c}`);
    }
  }
  const files = Object.fromEntries(["src", "shared", "worker/src"].flatMap(walk).map((f) => [f, readFileSync(f, "utf8")]));
  const moved = movedFinds(findItems().filter((m) => m.file in files || !existsSync(m.file)), files);
  if (moved.length) {
    console.log("\nわざと壊す一覧の、壊す所が動いています（守りも一緒に移ったかを読んで、手で直す）：");
    for (const m of moved) console.log(`  ${m.list} ${m.id}：${m.file} → ${m.to ?? "見つからない（文字が変わったか、消えた）"}`);
  }
  const r = vitest(CHECKS);
  if (r.status === 0) return console.log("\n確かめ：全部通りました。");
  const out = `${r.stdout}\n${r.stderr}`;
  const at = out.indexOf("Failed Tests");
  console.log(`\n確かめ：人が直す所が残っています（わけを書く・新しいファイルの置き場所を決める など）。\n${at < 0 ? out : out.slice(out.lastIndexOf("\n", at))}`);
  process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
