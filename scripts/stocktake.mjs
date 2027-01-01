// 作った物（正本の文書・仕組み）の「棚卸し」の表を読む。書き方の決まりは docs/thread-rules.md「作った物の棚卸し」。
//
// 出すのは scripts/research.mjs（npm run research -- --due）、形の検査と一覧は test/research/stocktake.test.ts。
// 見る日が来た物は .github/workflows/stocktake.yml が毎日ここを呼び（node scripts/stocktake.mjs [2027-01-11]）、issue で知らせる。無ければ何も出さない。
// 対象は、ここが機械で拾う。拾った物は、どれかの表に載るか、下の OUT にわけを書くまで検査が落ちる。
// 見る日から GRACE 日過ぎても見ていない物も落とす（見直す時期だけを強制する。必要かどうかは、機械では決めない）。
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const HEADING = "## 棚卸し";
export const COLUMNS = ["見る物", "今の区分", "次に見る日", "その日の問い"];
/** この文字数以上の手書きの文書は、棚卸しの日を持つ。 */
export const BIG = 5000;
/** 見る日から、検査が落ちるまでの日数。 */
export const GRACE = 14;
/** 延ばしてよい回数。 */
export const PUT_OFF = 2;
/** 棚卸しをまだしていない物。 */
export const UNSEEN = "まだ見ていない";
/** 見たあとの区分。 */
export const KINDS = ["必要", "まだ言えない", "直す", "代わりがある", "やめる"];
/** 「必要」と断定するときの証拠：あとから誰でも開ける物。 */
const PROOF = /#\d+|決 \d{4}-\d\d-\d\d-\d{4}|`[^`]+`/;
/** 文書そのものを指す行の名前。 */
export const SELF = "この文書";

/** 機械で拾うが、棚卸しの対象にしない物と、そのわけ。載せるのは、これから先の作業を縛り続ける物だけ。 */
export const OUT = {
  "README.md": "今の作りの説明。作りを変えるときに直す",
  "docs/data-map.md": "今の作りの説明。作りを変えるときに直す",
  "docs/model-map.md": "今の作りの説明。作りを変えるときに直す",
  "docs/archive.md": "1つの道具・画面の使い方。その仕事をするときに直す",
  "docs/event-banner.md": "1つの道具・画面の使い方。その仕事をするときに直す",
  "docs/forecast-history.md": "1つの道具・画面の使い方。その仕事をするときに直す",
  "test/__snapshots__": "試験が使う記録",
  "test/fixtures": "試験が使う見本のデータ",
  "test/support": "試験が使う道具",
  "test/data": "計算と画面の試験。確かめる相手と一緒に直す",
  "test/ids": "計算と画面の試験。確かめる相手と一緒に直す",
  "test/insights": "計算と画面の試験。確かめる相手と一緒に直す",
  "test/reading": "計算と画面の試験。確かめる相手と一緒に直す",
  "test/ui": "計算と画面の試験。確かめる相手と一緒に直す",
  "test/words": "計算と画面の試験。確かめる相手と一緒に直す",
  "test/x1": "計算と画面の試験。確かめる相手と一緒に直す",
  ".github/workflows/typhoon-tracks.yml": "月に1回データを取るだけで、作業を止めない",
  ".github/workflows/holidays.yml": "週に1回データを照らすだけで、作業を止めない",
};

const isDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
const paths = (text) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);

/** 道具が全部を作る文書か（頭の8行に、そう書いてある）。 */
export const isGenerated = (text) => /手で直(さない|しません)|道具が作った/.test(text.split("\n").slice(0, 8).join("\n"));

/** 文書1つの表を読む。表が無ければ rows は空。形の合わない所は problems に、直し方の分かる言葉で入れる。 */
export function readStock(doc, text, exists = existsSync) {
  const rows = [];
  const problems = [];
  const bad = (what) => problems.push(`${doc}：${what}`);
  const lines = text.split("\n");
  const at = lines.findIndex((l) => l.trim() === HEADING);
  if (at < 0) return { rows, problems };
  const rest = lines.slice(at + 1);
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
    const [what, now, when, ask] = c;
    const [, kind = "", seen = "", why = ""] = /^(.+?)（(\d{4}-\d\d-\d\d)）：(.+)$/.exec(now) ?? [];
    if (now !== UNSEEN && !(KINDS.includes(kind) && isDate(seen))) bad(`「${what}」の今の区分が、「${UNSEEN}」でも「${KINDS.join("・")}（見た日）：わけ」でもない`);
    if (kind === "必要" && !PROOF.test(why)) bad(`「${what}」を「必要」とする証拠（PR・issue の番号、決定の番号、場所のどれか）が無い`);
    if (kind === "代わりがある" && !paths(why).some((f) => exists(f))) bad(`「${what}」の代わりの物が、書かれていないか、無い`);
    const [, date = "", put = "0"] = /^(\d{4}-\d\d-\d\d)(?:（延ばした(\d+)回）)?$/.exec(when) ?? [];
    if (!isDate(date)) bad(`「${what}」の次に見る日が、日付（2027-03-01 の形）でない`);
    if (Number(put) > PUT_OFF) bad(`「${what}」を延ばせるのは${PUT_OFF}回まで。棚卸しをして、区分を決める`);
    if (!ask || ask === "—") bad(`「${what}」に、その日の問いが無い`);
    const covers = [...(what.startsWith(SELF) ? [doc] : []), ...paths(what)];
    if (!covers.length) bad(`「${what}」に、場所（\`…\`）が書かれていない`);
    for (const f of covers) if (!exists(f)) bad(`「${what}」の場所が無い：${f}`);
    rows.push({ doc, what, now, kind: kind || UNSEEN, date, put: Number(put), ask, covers });
  }
  return { rows, problems };
}

/** 対象を分ける：docs は { 場所: 中身 }、gear は仕組みの場所。 */
export function sortTargets(docs, gear) {
  const names = Object.keys(docs);
  const made = names.filter((d) => isGenerated(docs[d]));
  const hand = names.filter((d) => !made.includes(d));
  const long = hand.filter((d) => [...docs[d]].length >= BIG);
  const found = [...long, ...gear];
  return { made, big: long.filter((d) => !(d in OUT)), small: hand.filter((d) => !long.includes(d)), gear: gear.filter((g) => !(g in OUT)), out: found.filter((g) => g in OUT) };
}

/** 表に載っていない対象。 */
export function missing({ big, gear }, rows) {
  const covered = new Set(rows.flatMap((r) => r.covers));
  return [
    ...big.filter((d) => !covered.has(d)).map((d) => `${d}：${BIG}字以上の手書きの文書なのに、「${HEADING}」の表に「${SELF}」の行が無い。1行足すか、作業を縛らない文書なら、わけを scripts/stocktake.mjs の OUT に書く（docs/thread-rules.md「作った物の棚卸し」）`),
    ...gear.filter((g) => !covered.has(g)).map((g) => `${g}：どの文書の「${HEADING}」の表にも無い。説明のある文書の表に1行足すか、対象外のわけを scripts/stocktake.mjs の OUT に書く`),
  ];
}

/** 見る日から GRACE 日過ぎた物（その日を含む）。 */
export const overdue = (rows, today) => rows.filter((r) => Date.parse(today) - Date.parse(r.date) >= GRACE * 864e5).map((r) => `${r.doc}：「${r.what}」の棚卸しの日（${r.date}）から${GRACE}日過ぎた。棚卸しをするか、日付を延ばす（docs/thread-rules.md「作った物の棚卸し」）`);

/** 見る日が来た物の知らせ（issue の中身）。無ければ空。今日の日付は入れない（中身が変わった日だけ、もう一度知らせるため）。 */
export function noticeDoc(rows, today) {
  const come = rows.filter((r) => r.date <= today);
  if (!come.length) return "";
  const stop = (date) => new Date(Date.parse(date) + GRACE * 864e5).toISOString().slice(0, 10);
  return [
    `棚卸しの日が来た物が${come.length}つあります。表の右端の日までは、どの PR も止まりません。`,
    "",
    "| 見る日 | 見る物 | 書いてある文書 | その日の問い | この日から検査が落ちる |",
    "|---|---|---|---|---|",
    ...come.map((r) => `| ${r.date} | ${r.what} | \`${r.doc}\` | ${r.ask} | ${stop(r.date)} |`),
    "",
    "棚卸しをして、文書の「棚卸し」の表の区分と次に見る日を直すと、この issue は次の朝に閉じます。やり方は `docs/thread-rules.md` の「作った物の棚卸し」にあります。",
    "",
  ].join("\n");
}

export function readStocks() {
  const files = ["README.md", ...readdirSync("docs").filter((f) => f.endsWith(".md")).sort().map((f) => `docs/${f}`)];
  const docs = Object.fromEntries(files.map((f) => [f, readFileSync(f, "utf8")]));
  const flows = ".github/workflows";
  const gear = [
    ...readdirSync("test", { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => `test/${e.name}`),
    ...readdirSync(flows).map((f) => join(flows, f)).filter((f) => /^ {2}schedule:/m.test(readFileSync(f, "utf8"))),
  ].sort();
  const read = files.map((f) => readStock(f, docs[f]));
  const rows = read.flatMap((r) => r.rows).sort((a, b) => a.date.localeCompare(b.date) || a.doc.localeCompare(b.doc));
  const targets = sortTargets(docs, gear);
  return { rows, targets, problems: [...read.flatMap((r) => r.problems), ...missing(targets, rows)] };
}

/** 一覧（docs/research-list.md）の、作った物の節。文字数や今日の日付など、すぐ変わる物は入れない。 */
export function stockDoc({ rows, targets }) {
  const link = (d) => `[${d.replace("docs/", "")}](${d.startsWith("docs/") ? d.slice(5) : `../${d}`})`;
  const kinds = [UNSEEN, ...KINDS].map((k) => `${k} ${rows.filter((r) => r.kind === k).length}`).join("・");
  return [
    "## 作った物の棚卸し（近い順）",
    "",
    `正本の文書と仕組みの「棚卸し」の表から集めました。${rows.length}行（${kinds}）。書き方は [thread-rules.md](thread-rules.md) の「作った物の棚卸し」にあります。`,
    "",
    "| 次に見る日 | 見る物 | 書いてある文書 | 今の区分 | その日の問い |",
    "|---|---|---|---|---|",
    ...rows.map((r) => `| ${r.date}${r.put ? `（延ばした${r.put}回）` : ""} | ${r.what} | ${link(r.doc)} | ${r.now} | ${r.ask} |`),
    "",
    "棚卸しの日を持たない物：",
    "",
    `- 小さい文書（${BIG}字より短い。超えたら日付が要る）：${targets.small.map(link).join("・")}`,
    `- 道具が作る文書（元のほうを見る）：${targets.made.map(link).join("・")}`,
    ...[...new Set(targets.out.map((g) => OUT[g]))].map((why) => `- ${targets.out.filter((g) => OUT[g] === why).map((g) => `\`${g}\``).join("・")}：${why}`),
    "",
  ].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const today = process.argv[2] || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  if (!isDate(today)) throw new Error(`日付は 2027-03-01 の形で：${today}`);
  process.stdout.write(noticeDoc(readStocks().rows, today));
}
