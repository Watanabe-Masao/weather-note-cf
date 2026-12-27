// 研究の「行き先」（research/*/README.md の表）と、作った物の「棚卸し」（scripts/stocktake.mjs）を読み、一覧と、見る日が来た物を出す。
//
//   npm run research            日付のある物を、近い順に出す
//   npm run research -- --due   見る日が来た物だけ（日本時間の今日まで）。無ければ「ありません」
//   npm run research -- --due 2027-03-01   その日のつもりで出す
//
// 書き方の決まりは research/README.md の「行き先の書き方」。形の検査と、一覧 docs/research-list.md を作るのは
// test/research/destinations.test.ts（npm run ledgers）。研究は、日が過ぎただけでは検査を落とさない。棚卸しは2週間過ぎたら落とす。
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readStocks, stockDoc } from "./stocktake.mjs";

const HEADING = "## 行き先";
const COLUMNS = ["問い", "今の答え", "行き先", "次に見る日", "その日に決めること"];
/** 終わり方は3つだけ。 */
export const ENDS = ["使った", "やめた", "待つ"];

const isDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

/** README 1つの表を読む。形の合わない所は problems に、直し方の分かる言葉で入れる。 */
export function readTable(folder, text, exists = existsSync) {
  const rows = [];
  const problems = [];
  const bad = (what) => problems.push(`research/${folder}/README.md：${what}`);
  const lines = text.split("\n");
  const at = lines.findIndex((l) => l.trim() === HEADING);
  const rest = at < 0 ? [] : lines.slice(at + 1);
  const next = rest.findIndex((l) => /^#{1,2} /.test(l));
  const table = (next < 0 ? rest : rest.slice(0, next)).filter((l) => l.trim().startsWith("|"));
  if (table.length < 3 || cells(table[0]).join() !== COLUMNS.join()) {
    bad(`「${HEADING}」の表（${COLUMNS.join("・")}）が無い`);
    return { rows, problems };
  }
  for (const line of table.slice(2)) {
    const c = cells(line);
    if (c.length !== COLUMNS.length) {
      bad(`欄が${COLUMNS.length}つでない行：${line.slice(0, 40)}`);
      continue;
    }
    const [question, answer, to, when, decide] = c;
    const end = ENDS.find((e) => to.startsWith(`${e}：`) && to.length > e.length + 1);
    const [, date = "", put = "0"] = /^(\d{4}-\d\d-\d\d)(?:（延ばした(\d+)回）)?$/.exec(when) ?? [];
    if (!end) bad(`「${question}」の行き先が、${ENDS.map((e) => `「${e}：…」`).join("")}のどれでもない`);
    if (!isDate(date) && (end === "待つ" || !["", "—"].includes(when))) bad(`「${question}」の次に見る日が、日付（2027-03-01 の形）でない`);
    if (end === "使った") {
      const files = [...to.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
      if (!files.length) bad(`「${question}」に、使った先のファイルが書かれていない`);
      for (const f of files) if (!exists(f)) bad(`「${question}」の使った先が無い：${f}`);
    }
    rows.push({ folder, question, answer, to, end, date, put: Number(put), decide });
  }
  return { rows, problems };
}

/** research/ の全部のフォルダを読む。README の無いフォルダも、行き先が無い物として出す。 */
export function readAll(root = "research") {
  const folders = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  const read = folders.map((f) => {
    const file = join(root, f, "README.md");
    return readTable(f, existsSync(file) ? readFileSync(file, "utf8") : "");
  });
  return { folders, rows: read.flatMap((r) => r.rows), problems: read.flatMap((r) => r.problems) };
}

/** 次に見る日のある物を、近い順に。 */
export const dated = (rows) => rows.filter((r) => r.date).sort((a, b) => a.date.localeCompare(b.date) || (a.folder ?? a.doc).localeCompare(b.folder ?? b.doc));
/** 見る日が来た物（その日を含む）。 */
export const due = (rows, today) => dated(rows).filter((r) => r.date <= today);

/** docs/research-list.md の中身。今日の日付に左右される物は入れない（日が過ぎただけで落ちないように）。 */
export function listDoc({ folders, rows }, stocks) {
  const link = (f) => `[${f}](../research/${f}/README.md)`;
  const n = (e) => rows.filter((r) => r.end === e).length;
  return [
    "# 見る日の一覧：研究の行き先と、作った物の棚卸し",
    "",
    "前半は、`research/` の各 README の「行き先」の表から、道具が作った物です。ここは手で直さず、README を直して `npm run ledgers` を回します。後半は「作った物の棚卸し」です。書き方は [research/README.md](../research/README.md) にあります。",
    "",
    `フォルダ ${folders.length}個、問い ${rows.length}個（${ENDS.map((e) => `${e} ${n(e)}`).join("・")}）。`,
    "",
    "## 次に見る日のある物（近い順）",
    "",
    "| 次に見る日 | 研究 | 問い | その日に決めること |",
    "|---|---|---|---|",
    ...dated(rows).map((r) => `| ${r.date}${r.put ? `（延ばした${r.put}回）` : ""} | ${link(r.folder)} | ${r.question} | ${r.decide} |`),
    "",
    "## 全部",
    "",
    "| 研究 | 問い | 今の答え | 行き先 |",
    "|---|---|---|---|",
    ...rows.map((r) => `| ${link(r.folder)} | ${r.question} | ${r.answer} | ${r.to} |`),
    "",
    stockDoc(stocks),
  ].join("\n");
}

function main(argv) {
  const { rows, problems: broken } = readAll();
  const stocks = readStocks();
  const problems = [...broken, ...stocks.problems];
  for (const p of problems) console.error(p);
  if (problems.length) process.exitCode = 1;
  const i = argv.indexOf("--due");
  const today = i >= 0 ? (argv[i + 1] ?? new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)) : null;
  if (today && !isDate(today)) throw new Error(`日付は 2027-03-01 の形で：${today}`);
  const show = today ? due(rows, today) : dated(rows);
  if (!show.length) console.log(today ? `${today} までに見る研究はありません。` : "見る日のある研究はありません。");
  for (const r of show) {
    console.log(`${r.date}  ${r.folder}：${r.question}\n  今：${r.answer}\n  ${r.to}\n  決めること：${r.decide}${r.put >= 2 ? `\n  ${r.put}回延ばした。「やめる」も選択肢に入れて聞く` : ""}`);
  }
  const look = today ? due(stocks.rows, today) : dated(stocks.rows);
  console.log(look.length ? "\n作った物の棚卸し" : `\n${today ? `${today} までに` : ""}棚卸しする物はありません。`);
  for (const r of look) console.log(`${r.date}  ${r.what}（${r.doc}）\n  今：${r.now}\n  問い：${r.ask}${r.put >= 2 ? `\n  もう延ばせない。区分を決める` : ""}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
