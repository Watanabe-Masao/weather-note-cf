// 守られ方の地図（段1-M8）。ファイルごとに「誤りが止まる量」を機械で数え、所（比べ・1日 …）の点と、
// 全体の中央値を出す。12/9 の全体レビュー（Project「全体レビュー_2026-12-10_ノーマークの洗い出し」）の地図のうち、
// 機械で数えられる量だけを組み直したもの。エージェントの判断で数えた量・わざと壊す確かめ・群分けは使わない。
//
// 使い方：
//   node scripts/protection-map.mjs [root] [--history <ref>]   root の木を数えて JSON を出す（--history は変更・直しの回数も）
// 試験（test/quality/protection-map.test.ts）は同じ関数を今の木に当て、所の点が下がらないかを見張る。
//
// 重み（12/11 20:51 渡辺さん、測る前に決めた）：
//   守られ方 = 2·log2(1+直に読む試験) + 2·log2(1+変種を含む試験) + 見張りの一覧に載る数(0〜3) + log2(1+e2e の行) + WPE の入口(0/1)
//   所の点 = その所のファイルの守られ方を行数で重み付けした平均
//   全体の中央値 = 全ファイルの守られ方の、行数で重み付けした中央値（1 行ごとの中央値）
//   所が届いた ＝ 所の点が全体の中央値以上で、かつ所の中に守られ方 0 のファイルが無い（12/11 20:56 渡辺さん A。
//   平均だけでは、点の高い小さなファイルが守りの無い部品を打ち消すため）
// 「変種を含む試験」は、下の言葉で拾ったおおよその数（言葉の一覧は 12/11 に固定。増やすときは版を上げる）。
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative, resolve, basename, extname } from "node:path";
import { execFileSync } from "node:child_process";

export const VERSION = 1;
export const SCOPE = ["src", "shared", "worker/src"];
export const VARIANT_WORDS = ["欠け", "欠測", "読み込み中", "失敗", "うるう", "2/29", "02-29", "取得時刻", "途中", "月末", "null"];
export const WATCH_LISTS = ["test/wpe/calc-sites.json", "test/wpe/threshold-sites.json", "test/numbers/rounding-sites.json"];
export const E2E_FILE = "e2e/e2e.py";
export const FIX_WORDS = /直|修正|不具合|バグ|fix/; // 直しの回数（コミットの題）。12/9 の数と ±1 で合う言葉（PR に差を記録）

// 所ごとのファイル（12/11 に決めた。決める所を外へ出す PR は、新しいファイルをここへ足す）
export const AREAS = {
  // 12/12 渡辺さん A：管理者だけの言い回しの見比べ（SummaryCompare）と試しの板（HistoryCompareBoard）は比べの画面でないので外し、
  // 差の 1 文・比較日のまとめの文・その入力・並べ方を足した。InsightList は 1 日の画面でも使う（まずは比べの所にだけ入れる）。
  比べ: ["src/ui/HourCompare.tsx", "src/ui/CompareBoard.tsx", "src/ui/CompareSummary.tsx", "src/compare.ts", "src/hourCompareRead.ts", "src/compareBoardRead.ts", "src/compareSummaryRead.ts", "src/ui/chartDiff.ts", "shared/insights/pair.ts", "src/data/insightInput.ts", "src/ui/InsightList.tsx", "src/insightListRead.ts"],
  "1日": ["src/ui/DayDetail.tsx", "src/ui/DaySummaryCard.tsx", "src/ui/DayGlance.tsx", "src/ui/TodaySplit.tsx", "src/dayDetail.ts", "src/daySummaryLines.ts"],
};

const walk = (root, dir, out) => {
  const abs = join(root, dir);
  if (!existsSync(abs)) return out;
  for (const name of readdirSync(abs).sort()) {
    const rel = `${dir}/${name}`;
    if (statSync(join(root, rel)).isDirectory()) walk(root, rel, out);
    else out.push(rel);
  }
  return out;
};

/** 数える対象：src・shared・worker/src の .ts・.tsx（型の宣言 .d.ts は除く） */
export const scopeFiles = (root) =>
  SCOPE.flatMap((d) => walk(root, d, [])).filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith(".d.ts"));

const IMPORT_RE = /(?:import|export)\s[^"'`;]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|import\s*["']([^"']+)["']/g;

/** 試験のファイルから読んでいる、対象のファイル（相対の import を解いたもの） */
const importsOf = (root, file, text, known) => {
  const out = new Set();
  for (const m of text.matchAll(IMPORT_RE)) {
    const spec = m[1] ?? m[2] ?? m[3];
    if (!spec || !spec.startsWith(".")) continue;
    const base = relative(root, resolve(root, dirname(file), spec)).split("\\").join("/");
    for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`, base.replace(/\.js$/, ".ts")]) {
      if (known.has(cand)) {
        out.add(cand);
        break;
      }
    }
  }
  return out;
};

/** 試験の数：it( と test( の呼び出し（it.each なども 1 つ）。変種は、その呼び出しから次の呼び出しまでに言葉があるもの */
const countTests = (text) => {
  const re = /(?<![\w.$])(?:it|test)(?:\.(?:each|only|skip|concurrent|todo|fails)\b[^(]*)?\s*\(/g;
  const starts = [...text.matchAll(re)].map((m) => m.index);
  let variant = 0;
  starts.forEach((s, i) => {
    const seg = text.slice(s, starts[i + 1] ?? text.length);
    if (VARIANT_WORDS.some((w) => seg.includes(w))) variant++;
  });
  return { tests: starts.length, variant };
};

const kebab = (name) => name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();

export const score = (r) =>
  2 * Math.log2(1 + r.tests) + 2 * Math.log2(1 + r.variant) + r.watch + Math.log2(1 + r.e2e) + (r.wpe ? 1 : 0);

/** 行数で重み付けした中央値（1 行ごとの中央値） */
export const weightedMedian = (rows) => {
  const sorted = [...rows].sort((a, b) => a.score - b.score || a.file.localeCompare(b.file));
  const total = sorted.reduce((s, r) => s + r.lines, 0);
  let acc = 0;
  for (const r of sorted) {
    acc += r.lines;
    if (acc * 2 >= total) return r.score;
  }
  return 0;
};

export const areaScore = (rows, files) => {
  const by = new Map(rows.map((r) => [r.file, r]));
  const got = files.map((f) => by.get(f)).filter(Boolean);
  const lines = got.reduce((s, r) => s + r.lines, 0);
  const value = lines ? Math.round((got.reduce((s, r) => s + r.score * r.lines, 0) / lines) * 1000) / 1000 : null;
  return { files: got.length, missing: files.filter((f) => !by.has(f)), lines, score: value, zero: got.filter((r) => r.score === 0).map((r) => r.file) };
};

/** 所が届いたか：点が中央値以上で、守られ方 0 のファイルが無い */
export const reached = (area, median) => area.score != null && area.score >= median && area.zero.length === 0 && area.missing.length === 0;

/** 見張る数：守りの無い大きなファイル（守られ方 0 で 200 行以上）の数。12/9 の地図の「群 2」に当たる目安 */
export const BIG_LINES = 200;
export const bigUnprotected = (rows) => rows.filter((r) => r.score === 0 && r.lines >= BIG_LINES).map((r) => r.file);

export function buildMap(root) {
  const files = scopeFiles(root);
  const known = new Set(files);
  const rows = new Map(files.map((f) => {
    const text = readFileSync(join(root, f), "utf8");
    return [f, { file: f, lines: text.split("\n").length - (text.endsWith("\n") ? 1 : 0), tests: 0, variant: 0, watch: 0, e2e: 0, wpe: f.startsWith("shared/wpe/") }];
  }));
  // 直に読む試験
  for (const t of walk(root, "test", []).filter((f) => f.endsWith(".test.ts"))) {
    const text = readFileSync(join(root, t), "utf8");
    const { tests, variant } = countTests(text);
    for (const f of importsOf(root, t, text, known)) {
      const r = rows.get(f);
      r.tests += tests;
      r.variant += variant;
    }
  }
  // 見張りの一覧
  for (const list of WATCH_LISTS) {
    if (!existsSync(join(root, list))) continue;
    const paths = new Set(Object.keys(JSON.parse(readFileSync(join(root, list), "utf8"))).map((k) => k.split("#")[0]));
    for (const p of paths) if (rows.has(p)) rows.get(p).watch++;
  }
  // e2e：名前をハイフン区切りの小文字にしたものを含む行の数
  const e2e = existsSync(join(root, E2E_FILE)) ? readFileSync(join(root, E2E_FILE), "utf8").split("\n") : [];
  for (const r of rows.values()) {
    const k = kebab(basename(r.file, extname(r.file)));
    r.e2e = e2e.filter((l) => l.includes(k)).length;
  }
  // WPE の入口を読んでいるか
  for (const r of rows.values()) {
    if (r.wpe) continue;
    const text = readFileSync(join(root, r.file), "utf8");
    for (const m of text.matchAll(IMPORT_RE)) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (spec?.startsWith(".") && relative(root, resolve(root, dirname(r.file), spec)).split("\\").join("/").startsWith("shared/wpe")) r.wpe = true;
    }
  }
  const list = [...rows.values()].map((r) => ({ ...r, score: Math.round(score(r) * 1000) / 1000 }));
  const median = weightedMedian(list);
  const areas = Object.fromEntries(Object.entries(AREAS).map(([k, fs]) => {
    const a = areaScore(list, fs);
    return [k, { ...a, reached: reached(a, median) }];
  }));
  return { version: VERSION, files: list.length, median, areas, bigUnprotected: bigUnprotected(list), rows: list };
}

/** 変更・直しの回数（マージを除くコミット）。git の履歴が要るので、試験では使わない */
export function history(repo, ref, file) {
  const subj = execFileSync("git", ["-C", repo, "log", "--no-merges", "--format=%s", ref, "--", file], { encoding: "utf8" }).split("\n").filter(Boolean);
  return { changes: subj.length, fixes: subj.filter((s) => FIX_WORDS.test(s)).length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const hi = args.indexOf("--history");
  const ref = hi >= 0 ? args[hi + 1] : null;
  const root = args.find((a, i) => !a.startsWith("--") && i !== hi + 1) ?? ".";
  const map = buildMap(root);
  if (ref) for (const r of map.rows) Object.assign(r, history(root, ref, r.file));
  process.stdout.write(`${JSON.stringify(map, null, 1)}\n`);
}
