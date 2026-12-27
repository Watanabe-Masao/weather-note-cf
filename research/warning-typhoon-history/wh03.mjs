// WH-03 (2026-12-28): 高知地方気象台「警報・注意報発表状況」（月ごとの PDF）と、倉庫の控えの警報の電文を照らす。
// 発表日時（分まで）× 種類で両方向に突き合わせ、合った行は市町村の数（発表・継続・解除）も比べる。
//
//   curl -o 2026_11.pdf https://www.data.jma.go.jp/kochi/kochinokishou/chukeihou/2026_11.pdf   （空のフォルダで）
//   npm run archive -- get <日> --kind warning --out <先>                                       （日ごと）
//   node research/warning-typhoon-history/wh03.mjs <PDF> <先> <電文のある最初の日時> [最後の日時]
//
// 日時は 2026-11-10T00:00 の形（日本時間）。読むだけで、外へは出ない。pdftotext が要る。
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

const [pdf, dir, from, to = "9999"] = process.argv.slice(2);
if (!from) {
  console.error("使い方: node wh03.mjs <PDF> <電文のフォルダ> <最初の日時> [最後の日時]");
  process.exit(2);
}
const tally = (s) => `発表${s.発表 ?? 0} 継続${s.継続 ?? 0} 解除${s.解除 ?? 0}${s.ほか ? ` ほか${s.ほか}` : ""}`;
const add = (o, k, n = 1) => (o[k] = (o[k] ?? 0) + n);

// PDF：1行 ＝ 発表日時 × 種類 × 市町村の印。日時の無い行は、すぐ上の日時の続き。
const text = execFileSync("pdftotext", ["-layout", pdf, "-"], { maxBuffer: 1 << 26 }).toString();
const ym = /(\d{4})年（[^）]*）\s*(\d{1,2})月/.exec(text.slice(0, 200).normalize("NFKC").replace(/[()]/g, (c) => (c === "(" ? "（" : "）")));
if (!ym) throw new Error("PDF の年月が読めない");
const MARK = { "●": "発表", "○": "継続", "◯": "継続", 解: "解除", "▼": "ほか", "■": "ほか", "◆": "ほか" };
const rows = new Map();
const unread = [];
const torn = []; // 警報が重なる月は印の行がちぎれる（2026-06）。日時と種類だけ照らし、市町村の数は比べない
let loose = 0; // どの行の物か決められない印の行
let at = "";
let alone = false; // 日時だけの行（次の行に種類が来る）
let open = null; // 警報の行は、名前だけの行の次に印だけの行が来る
const put = (name, body) => {
  const marks = {};
  for (const c of body.replace(/\s/g, "")) add(marks, MARK[c]);
  const key = `${at} ${name}`;
  if (rows.has(key)) unread.push(`同じ行が2つ: ${key}`);
  if (!body) torn.push(key);
  rows.set(key, marks);
};
for (const line of text.split("特別警報・危険警報・警報・注意報発表状況（河川")[0].split("\n")) {
  if (!line.trim()) continue;
  const d = /(\d{1,2})月\s*(\d{1,2})日\s+(\d{1,2})時\s*(\d{2})分/.exec(line);
  const n = /(?:^|\s)((?:レベル[０-９\d])?[^\s●○◯▼◆■解：]+(?:注意報|警報))(?:\s+([●○◯▼◆■解\s]+))?$/.exec(line);
  const only = /^[●○◯▼◆■解\s]+$/.test(line);
  if (alone && !n) unread.push(`種類が無い: ${at}`);
  if (open && !only) put(open, "");
  if (d) at = `${ym[1]}-${ym[2].padStart(2, "0")}-${d[2].padStart(2, "0")}T${d[3].padStart(2, "0")}:${d[4]}`;
  if (only && open) put(open, line);
  else if (n?.[2]?.trim() && at) put(n[1], n[2]);
  else if (only) loose++;
  alone = Boolean(d && !n);
  open = n && at && !n[2]?.trim() ? n[1] : null;
}
if (open) put(open, "");

// 電文：Ｒ０６（VPWW55〜61）は種類ごと、VPWW53 は発表日時ごとに1通。
const files = readdirSync(dir, { recursive: true }).filter((f) => /_VPWW\d\d_390000\.xml\.gz$/.test(f));
const r06 = new Map();
const v53 = new Map();
let r06Files = 0;
for (const f of files) {
  const xml = gunzipSync(readFileSync(join(dir, f))).toString();
  const time = /<ReportDateTime>([^<]{16})/.exec(xml)[1];
  const kinds = new Map();
  const cities = /<Warning type="気象警報・注意報（市町村等）">([\s\S]*?)<\/Warning>/.exec(xml)?.[1] ?? "";
  for (const [, item] of cities.matchAll(/<Item>([\s\S]*?)<\/Item>/g)) {
    for (const [, kind] of item.matchAll(/<Kind>([\s\S]*?)<\/Kind>/g)) {
      const name = /<Name>([^<]+)</.exec(kind)?.[1];
      const status = /<Status>([^<]+)</.exec(kind)?.[1];
      if (!name || !status) continue; // 「発表警報・注意報はなし」には名前が無い
      if (!kinds.has(name)) kinds.set(name, {});
      add(kinds.get(name), ["発表", "継続", "解除"].includes(status) ? status : "ほか");
    }
  }
  if (/_VPWW53_/.test(f)) {
    v53.set(time, kinds);
    continue;
  }
  r06Files++;
  for (const [name, marks] of kinds) r06.set(`${time} ${name}`, marks);
}

const inRange = (k) => k.slice(0, 16) >= from && k.slice(0, 16) <= to;
const want = [...rows].filter(([k]) => inRange(k));
const have = [...r06].filter(([k]) => inRange(k));
const times = [...new Set(want.map(([k]) => k.slice(0, 16)))];
// VPWW53 は Ｒ０６ の1分あとの発表日時になることがある（11/22 04:33 と 04:34 など）ので、2分までは同じ発表とみる。
const minutes = (t) => Date.parse(`${t}:00Z`) / 60000;
const near = (t, all) => all.some((x) => Math.abs(minutes(x) - minutes(t)) <= 2);
const list = (title, a) => console.log(`${title}: ${a.length}${a.map((x) => `\n  ${x}`).join("")}`);
console.log(`PDF ${ym[1]}-${ym[2]}: 全部で ${rows.size} 行。照らす期間 ${from}〜${to}: ${want.length} 行、発表日時 ${times.length}`);
console.log(`電文: Ｒ０６ ${r06Files} 通（日時×種類 ${r06.size}、期間内 ${have.length}）、VPWW53 ${v53.size} 通`);
list("PDF で読めなかった行", unread);
list(`印がちぎれて市町村を読めない行（持ち主の決まらない印の行 ${loose}）`, torn);
list("PDF にあって Ｒ０６ の電文に無い", want.filter(([k]) => !r06.has(k)).map(([k]) => k));
list("Ｒ０６ の電文にあって PDF に無い", have.filter(([k]) => !rows.has(k)).map(([k, m]) => `${k} ${tally(m)}`));
const both = want.filter(([k]) => r06.has(k));
console.log(`両方にある: ${both.length}`);
list("市町村の数が違う", both.filter(([k, m]) => !torn.includes(k) && tally(m) !== tally(r06.get(k))).map(([k, m]) => `${k} PDF ${tally(m)} ／ 電文 ${tally(r06.get(k))}`));
list("PDF の発表日時に VPWW53 が無い", times.filter((t) => !near(t, [...v53.keys()])));
// 残りは、変わりが無くても1日4回（5・11・17・23時の少し前）出る分。PDF には載らないので、ここでは照らせない。
const extra = [...v53.keys()].filter((t) => inRange(t) && !near(t, times));
const regular = extra.filter((t) => /T(04|10|16|22):5[789]$/.test(t));
console.log(`VPWW53 だけの発表日時: ${extra.length}（うち定時 ${regular.length}）`);
list("定時でも PDF でもない VPWW53", extra.filter((t) => !regular.includes(t)).sort());
