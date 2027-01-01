// 祝日の一覧（shared/holidays.ts の表）を、内閣府の CSV と照らして作り直す（2027-01-01 渡辺さん「カレンダーとしての取得から始めます」）。
// 使い方：node scripts/holidays.mjs <syukujitsu.csv> [--write]
//   知らせる事があれば、その文（Markdown）を出す。無ければ何も出さない。--write で shared/holidays.ts の表だけを書き換える。
//   CSV が読めない・形が違うときは、何も書き換えずに落ちる（読めなかった物を「変わりなし」としない）。
// 週に1回 .github/workflows/holidays.yml が呼ぶ。出典：内閣府「国民の祝日」。
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const SOURCE = "https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html";
const FILE = fileURLToPath(new URL("../shared/holidays.ts", import.meta.url));
const HEAD = "国民の祝日・休日月日,国民の祝日・休日名称";
const OPEN = "export const HOLIDAYS: Readonly<Record<string, string>> = {\n";
const CLOSE = "};\n";

/** CSV（Shift_JIS）→ [日付, 名前] の並び。形の違う行が1つでもあれば落ちる。 */
export function parseCsv(bytes) {
  const [head, ...lines] = new TextDecoder("shift_jis", { fatal: true }).decode(bytes).trimEnd().split(/\r?\n/);
  if (head !== HEAD) throw new Error(`見出しが違う：${head.slice(0, 60)}`);
  const out = lines.map((line) => {
    const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2}),([^,"\\]+)$/.exec(line);
    const day = m && `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    const t = day ? Date.parse(`${day}T00:00:00Z`) : NaN;
    if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== day) throw new Error(`読めない行：${line.slice(0, 60)}`);
    return [day, m[4].trim()];
  });
  out.forEach(([day], i) => {
    if (i > 0 && day <= out[i - 1][0]) throw new Error(`日付の順が違う：${day}`);
  });
  // 一覧は 1955 年から毎年ある。途中で切れた物・年の抜けた物を、祝日が消えたと読まない。
  const years = new Set(out.map(([day]) => +day.slice(0, 4)));
  const last = Math.max(...years);
  for (let y = 1955; y <= last; y++) if (!years.has(y)) throw new Error(`${y}年が無い`);
  if (out.length === 0) throw new Error("1件も無い");
  return out;
}

/** shared/holidays.ts の表の所だけを分ける。 */
function split(text) {
  const from = text.indexOf(OPEN) + OPEN.length;
  const to = text.indexOf(CLOSE, from);
  if (from < OPEN.length || to < 0) throw new Error("shared/holidays.ts に祝日の表が見つからない");
  return { before: text.slice(0, from), body: text.slice(from, to), after: text.slice(to) };
}
export const readTable = (text) => [...split(text).body.matchAll(/^ {2}"(\d{4}-\d\d-\d\d)": "(.*)",$/gm)].map((m) => [m[1], m[2]]);
export function writeTable(text, list) {
  const { before, after } = split(text);
  return before + list.map(([day, name]) => `  ${JSON.stringify(day)}: ${JSON.stringify(name)},\n`).join("") + after;
}

/** 増えた・消えた・名前の変わった日。 */
export function diff(now, next) {
  const a = new Map(now);
  const b = new Map(next);
  return {
    added: next.filter(([d]) => !a.has(d)),
    removed: now.filter(([d]) => !b.has(d)),
    renamed: next.filter(([d, n]) => a.has(d) && a.get(d) !== n).map(([d, n]) => [d, `${a.get(d)} → ${n}`]),
  };
}

/** 来年の分は2月に載る（内閣府の説明）。3月になっても無ければ、その年を返す。 */
export function missingYear(list, today) {
  const next = +today.slice(0, 4) + 1;
  return +today.slice(5, 7) >= 3 && !list.some(([d]) => d.startsWith(`${next}-`)) ? next : null;
}

/** 知らせの文。知らせる事が無ければ空。 */
export function notice(d, missing, today) {
  const rows = [
    ...d.added.map(([day, n]) => `| 増えた | ${day} | ${n} |`),
    ...d.removed.map(([day, n]) => `| 消えた | ${day} | ${n} |`),
    ...d.renamed.map(([day, n]) => `| 名前 | ${day} | ${n} |`),
  ];
  const past = [...d.added, ...d.removed, ...d.renamed].filter(([day]) => day < today).length;
  const out = [];
  if (rows.length) {
    out.push(`内閣府の祝日の一覧が、アプリの一覧（\`shared/holidays.ts\`）と ${rows.length} 件違います。直した物を枝 \`data/holidays\` に置きました。この枝から PR を出してください。`);
    if (past) out.push(`**過ぎた日が ${past} 件変わっています。** ふだんは起きないので、内閣府のページで確かめてから入れてください。`);
    out.push(["| 変わり方 | 日付 | 名前 |", "|---|---|---|", ...rows].join("\n"));
  }
  if (missing) out.push(`${missing}年の祝日が、内閣府の一覧にまだありません（ふだんは2月に載ります）。ページの場所や形が変わっていないかを確かめてください。`);
  return out.length ? `${out.join("\n\n")}\n\n出典：[内閣府「国民の祝日」](${SOURCE})\n` : "";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [csv, flag] = process.argv.slice(2);
  const next = parseCsv(readFileSync(csv));
  const text = readFileSync(FILE, "utf8");
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  process.stdout.write(notice(diff(readTable(text), next), missingYear(next, today), today));
  if (flag === "--write") writeFileSync(FILE, writeTable(text, next));
}
