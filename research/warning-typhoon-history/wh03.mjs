// WH-03: 高知地方気象台「警報・注意報発表状況」（月ごとの PDF）と、倉庫の控えの警報の電文を照らす。
// PDF の罫線から行と列を決め、発表日時 × 種類 × 34市町村の1マスずつを、両方向に突き合わせる。
//
//   curl -o 2026_12.pdf https://www.data.jma.go.jp/kochi/kochinokishou/chukeihou/2026_12.pdf   （空のフォルダで）
//   npm run archive -- get <日> --kind warning --out <先>                                       （日ごと）
//   node research/warning-typhoon-history/wh03.mjs <PDF> [<先> [最初の日時 [最後の日時]]]
//
// 日時は 2026-11-10T00:00 の形（日本時間）。書かなければその月の全部。<先> を書かなければ PDF の読み取りだけ。
// 読むだけで、外へは出ない。pdftotext と pdftoppm が要る。
// 終わりの番号：0＝差も読めない所も無い、1＝どちらかがある、2＝使い方か PDF の形が違う。
//
// 2026-12-28 に作り直した。前の版は字の並びから読んでいて、日時の欄が2行にまたがる警報の行を1つ前の日時に
// 付けていた（2026-08 の 8/16 20:35）。市町村も数しか比べていなかった（外部レビュー WH3-01〜04）。
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

const [pdf, dir, fromArg, toArg] = process.argv.slice(2);
const stop = (why) => {
  console.error(why);
  process.exit(2);
};
if (!pdf) stop("使い方: node wh03.mjs <PDF> [<電文のフォルダ> [最初の日時 [最後の日時]]]");
const run = (cmd, args) => execFileSync(cmd, args, { maxBuffer: 1 << 28 });
const CITIES = 34;
const DPI = 200;
const K = DPI / 72;
const MARKS = "●○◯解▼■◆";
// 梼原町は、PDF が「梼」、電文が「檮」。
const nameOf = (s) => s.normalize("NFKC").replace(/\s/g, "").replace("檮", "梼");
const pad = (s) => s.padStart(2, "0");

// ---- PDF ----
// 字と位置。1語に印が並ぶ（●●●●●）ので、1字ずつに割る。
const pages = run("pdftotext", ["-bbox", pdf, "-"])
  .toString()
  .split("<page ")
  .slice(1)
  .map((p) =>
    [...p.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)</g)].map((m) => {
      const [x0, y0, x1, y1] = m.slice(1, 5).map(Number);
      return { x0, x1, x: (x0 + x1) / 2, y: (y0 + y1) / 2, t: m[5] };
    }),
  );
const ym = /(\d{4})年\(.*?\)(\d{1,2})月/.exec(nameOf((pages[0] ?? []).slice(0, 12).map((w) => w.t).join("")));
if (!ym) stop("PDF の年月が読めない");
const month = `${ym[1]}-${pad(ym[2])}`;

/** その頁の絵（白黒、罫線と「印の有無」を見るため）。 */
function picture(n) {
  const b = run("pdftoppm", ["-gray", "-r", String(DPI), "-f", String(n), "-l", String(n), pdf]);
  const head = /^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(b.subarray(0, 40).toString("latin1"));
  const w = Number(head[1]);
  const at = (x, y) => b[head[0].length + y * w + x] < 150;
  return { w, h: Number(head[2]), at };
}
/** 黒い線の位置（続く画素は1本にまとめる）。pt で返す。 */
function lines(from, to, isDark) {
  const out = [];
  let start = -1;
  for (let i = Math.round(from * K); i <= Math.round(to * K) + 1; i++) {
    const dark = i <= Math.round(to * K) && isDark(i);
    if (dark && start < 0) start = i;
    if (!dark && start >= 0) {
      out.push((start + i - 1) / 2 / K);
      start = -1;
    }
  }
  return out;
}
const share = (a, b, f) => {
  let n = 0;
  for (let i = a; i <= b; i++) if (f(i)) n++;
  return n / (b - a + 1);
};

const rows = new Map(); // 「日時 種類」→ { 市町村: 印 }
const unread = [];
let cols = null;
let names = null;
for (const [i, words] of pages.entries()) {
  const where = `${i + 1}頁`;
  const pic = picture(i + 1);
  const title = words.find((w) => w.t.includes("注警報名称"));
  if (title) {
    // 縦の線：見出しの高さで見る。日時・種類・34市町村で 37本。
    const y0 = Math.round((title.y - 12) * K);
    const y1 = Math.round((title.y + 12) * K);
    cols = lines(0, (pic.w - 1) / K, (x) => share(y0, y1, (y) => pic.at(x, y)) > 0.97);
    if (cols.length !== CITIES + 3) stop(`${where}: 縦の線が ${cols.length} 本（${CITIES + 3} のはず）。PDF の形が変わったかもしれない`);
  }
  if (!cols) stop(`${where}: 見出しが無い`);
  const bottom = words.find((w) => w.t.startsWith("特別警報・危険警報"))?.y ?? pic.h / K - 1; // 河川の表は別（照らさない）
  const across = (c) =>
    lines(0, bottom, (y) => share(Math.round((cols[c] + 2) * K), Math.round((cols[c + 1] - 2) * K), (x) => pic.at(x, y)) > 0.97);
  let dates = across(0);
  let kinds = across(1);
  const chars = words.flatMap((w) => [...w.t].map((c, j, a) => ({ c, y: w.y, x: w.x0 + ((w.x1 - w.x0) / a.length) * (j + 0.5) })));
  const inside = (list, x0, x1, y0, y1) => list.filter((w) => w.x > x0 && w.x < x1 && w.y > y0 && w.y < y1);
  if (title) {
    const top = Math.max(...kinds.filter((y) => y < title.y));
    const under = Math.min(...kinds.filter((y) => y > title.y));
    names = Array.from({ length: CITIES }, (_, c) =>
      inside(chars, cols[c + 2], cols[c + 3], top, under)
        .sort((a, b) => a.y - b.y)
        .map((w) => nameOf(w.c))
        .join(""),
    );
    dates = dates.filter((y) => y > under - 1);
    kinds = kinds.filter((y) => y > under - 1);
  }
  for (let r = 0; r + 1 < kinds.length; r++) {
    const [y0, y1] = [kinds[r], kinds[r + 1]];
    const mid = (y0 + y1) / 2;
    const kind = nameOf(inside(words, cols[1], cols[2], y0, y1).map((w) => w.t).join(""));
    // 日時の欄は、同じ電文の警報と注意報で2〜3行にまたがる。罫線のある範囲で読む。
    const d0 = Math.max(...dates.filter((y) => y < mid));
    const d1 = Math.min(...dates.filter((y) => y > mid));
    const d = /^(\d{1,2})月(\d{1,2})日(\d{1,2})時(\d{2})分$/.exec(nameOf(inside(words, cols[0], cols[1], d0, d1).map((w) => w.t).join("")));
    if (!kind && !d && !inside(chars, cols[2], cols.at(-1), y0, y1).length) continue; // 空の行
    if (!d || Number(d[1]) !== Number(ym[2]) || !/(注意報|警報)$/.test(kind)) {
      unread.push(`${where} ${r + 1}行目: 日時か種類が読めない（${kind || "種類なし"}）`);
      continue;
    }
    const key = `${month}-${pad(d[2])}T${pad(d[3])}:${d[4]} ${kind}`;
    const cells = {};
    for (let c = 0; c < CITIES; c++) {
      const [x0, x1] = [cols[c + 2], cols[c + 3]];
      const found = inside(chars, x0, x1, y0, y1);
      // 字が取れなくても、絵に何か描いてあれば「空」とはしない。
      let ink = false;
      for (let y = Math.ceil((y0 + 1.5) * K); !ink && y < (y1 - 1.5) * K; y++) for (let x = Math.ceil((x0 + 1.5) * K); x < (x1 - 1.5) * K; x++) if (pic.at(x, y)) ink = true;
      if (!found.length && !ink) continue;
      if (found.length === 1 && ink && MARKS.includes(found[0].c)) cells[names[c]] = found[0].c.replace("◯", "○");
      else unread.push(`${key} ${names[c]}: 印が読めない（字「${found.map((w) => w.c).join("")}」）`);
    }
    if (rows.has(key)) unread.push(`同じ行が2つ: ${key}`);
    rows.set(key, cells);
  }
}
if (new Set(names).size !== CITIES || names.some((n) => !/[市町村]$/.test(n))) stop(`市町村の名前が読めない: ${names.join(" ")}`);

const list = (title, a) => console.log(`${title}: ${a.length}${a.map((x) => `\n  ${x}`).join("")}`);
const count = (all) => {
  const n = {};
  for (const m of all.flatMap((c) => Object.values(c))) n[m] = (n[m] ?? 0) + 1;
  return Object.entries(n).map(([m, k]) => `${m}${k}`).join(" ");
};
console.log(`PDF ${month}: ${rows.size} 行、発表日時 ${new Set([...rows.keys()].map((k) => k.slice(0, 16))).size}、印 ${count([...rows.values()])}`);
list("PDF で読めなかった所", unread);
if (!dir) process.exit(unread.length ? 1 : 0);

// ---- 電文 ----
// PDF の凡例：■ 特別警報からの切替、◆ 危険警報からの切替、▼ 警報から注意報。知らない状態は、そのまま出して差にする。
const markOf = (status) =>
  ({ 発表: "●", 継続: "○", 解除: "解" })[status] ??
  (/^特別警報から/.test(status) ? "■" : /^危険警報から/.test(status) ? "◆" : status === "警報から注意報" ? "▼" : `「${status}」`);
const odd = []; // 訂正・取消・通常でない物・読めない物・同じ発表が2通
const r06 = new Map();
const v53 = new Map();
const from = fromArg ?? `${month}-01T00:00`;
const to = toArg ?? `${month}-31T23:59`;
const inRange = (k) => k.slice(0, 16) >= from && k.slice(0, 16) <= to;
let files = 0;
for (const f of readdirSync(dir, { recursive: true }).filter((f) => /_VPWW(5[35-9]|6[01])_390000\.xml\.gz$/.test(f)).sort()) {
  const xml = gunzipSync(readFileSync(join(dir, f))).toString();
  const id = f.split("/").at(-1);
  const time = /<ReportDateTime>(\d{4}-\d\d-\d\dT\d\d:\d\d):\d\d\+09:00</.exec(xml)?.[1];
  if (!time || !xml.trimEnd().endsWith("</Report>")) {
    odd.push(`${id}: 読めない`);
    continue;
  }
  if (!inRange(time)) continue;
  files++;
  const type = /<InfoType>([^<]*)</.exec(xml)?.[1];
  const status = /<Control>[\s\S]*?<Status>([^<]*)</.exec(xml)?.[1];
  if (type !== "発表" || status !== "通常") odd.push(`${id}: ${time} ${status}・${type}`);
  if (status !== "通常") continue;
  if (/_VPWW53_/.test(f)) {
    v53.set(time, id);
    continue;
  }
  const cities = /<Warning type="気象警報・注意報（市町村等）">([\s\S]*?)<\/Warning>/.exec(xml)?.[1] ?? "";
  const own = new Map();
  const seen = new Set();
  for (const [, item] of cities.matchAll(/<Item>([\s\S]*?)<\/Item>/g)) {
    const city = nameOf(/<Area>\s*<Name>([^<]+)</.exec(item)?.[1] ?? "");
    seen.add(city);
    for (const [, kind] of item.matchAll(/<Kind>([\s\S]*?)<\/Kind>/g)) {
      const name = /^\s*<Name>([^<]+)</.exec(kind)?.[1];
      const s = /<Status>([^<]+)</.exec(kind)?.[1];
      if (!name || !s) continue; // 「発表警報・注意報はなし」には名前が無い
      const key = `${time} ${nameOf(name)}`;
      if (!own.has(key)) own.set(key, {});
      own.get(key)[city] = markOf(s);
    }
  }
  if (seen.size !== CITIES || names.some((n) => !seen.has(n))) odd.push(`${id}: 市町村が PDF の34と合わない（${seen.size}）`);
  for (const [key, cells] of own) {
    if (r06.has(key)) odd.push(`${id}: ${key} が2通ある（訂正か出し直し）。あとの物で照らす`);
    r06.set(key, cells);
  }
}

// ---- 照らす ----
const want = [...rows].filter(([k]) => inRange(k));
const times = [...new Set(want.map(([k]) => k.slice(0, 16)))];
const none = want.filter(([k]) => !r06.has(k)).map(([k]) => k);
const extra = [...r06.keys()].filter((k) => !rows.has(k)).sort();
const both = want.filter(([k]) => r06.has(k));
const cellDiff = both.flatMap(([k, c]) => names.filter((n) => c[n] !== r06.get(k)[n]).map((n) => `${k} ${n}: PDF ${c[n] ?? "空"} ／ 電文 ${r06.get(k)[n] ?? "空"}`));
console.log(`照らす期間 ${from}〜${to}: PDF ${want.length} 行（発表日時 ${times.length}）、電文 ${files} 通（Ｒ０６ の日時×種類 ${r06.size}、VPWW53 ${v53.size}）`);
list("気をつける電文", odd);
list("PDF にあって Ｒ０６ の電文に無い", none);
list("Ｒ０６ の電文にあって PDF に無い", extra);
console.log(`両方にある: ${both.length} 行、比べたマス ${both.length * CITIES}（印のあるマス ${both.reduce((n, [, c]) => n + Object.keys(c).length, 0)}: ${count(both.map(([, c]) => c))}）`);
list("印の違うマス", cellDiff);

// VPWW53：Ｒ０６ の1分あとになることがある（11/22 04:33 と 04:34）。同じ1通を2つの発表には使わない。
const minutes = (t) => Date.parse(`${t}:00Z`) / 60000;
const left = new Set([...v53.keys()].sort());
const no53 = [];
for (const t of times) {
  const hit = [...left].find((x) => minutes(x) - minutes(t) >= 0 && minutes(x) - minutes(t) <= 2);
  if (hit) left.delete(hit);
  else no53.push(t);
}
list("PDF の発表日時に VPWW53 が無い", no53);

// 残りは、発表が続いている間に出る定時の分（5・11・17・23時の少し前）。どの枠に出るかの決まりは分かっていない
// （2026-11 は、注意報が続いていても出ない枠があった）ので、抜けていてもここでは分からない。数だけ出す。
const regular = [...left].filter((t) => /T(04|10|16|22):5[789]$/.test(t));
console.log(`定時の VPWW53（PDF に載らない。抜けは分からない）: ${regular.length}`);
const stray = [...left].filter((t) => !regular.includes(t));
list("どれにも当てはまらない VPWW53", stray);
process.exit([unread, odd, none, extra, cellDiff, no53, stray].some((a) => a.length) ? 1 : 0);
