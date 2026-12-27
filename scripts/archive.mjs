// 原本の控え（GitHub の非公開リポジトリ、worker/src/offsite.ts が毎晩置く tar）を読む道具（2026-12-25 渡辺さん「倉庫の活用方法」）。
// 読むだけ：控えにも本番（R2・D1）にも書かない。GitHub へは `gh api` の GET だけを使い、鍵はこの道具では扱わない。
//
//   npm run archive -- list [--from 2026-12-01] [--to 2026-12-07]        どの日に何があるか（日本時間の、物の日付で）
//   npm run archive -- check                                             一覧（docs/data-holdings.md）の期間と、控えの実物を照らす
//   npm run archive -- files 2026-11-27 [--kind chart,amedas]            その日のファイルの一覧
//   npm run archive -- get 2026-11-27 --kind chart,amedas --out /tmp/x   取り出す（sha256 を確かめてから書く）
//   npm run archive -- restore --out /tmp/r2                             全部を R2 の置き場所の形に戻す（手順は docs/archive.md）
//
// 取り出す先に git の作業場所（記事用のリポジトリなど）は使えない。解説資料（tanki・shukan）は一般に出さない補助資料なので、
// 名指しで --kind に書いたときだけ取り出す。
// 目録は tar の頭（manifest.json）だけを読んで作り、手元（~/.cache/weather-note-archive）に覚える。
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

/** 種類：名前・記録の表（worker/src/r2Tables.ts と同じ顔ぶれ。test/archive-tool.test.ts が確かめる）・置き場所の頭・説明。docs は一般に出さない補助資料。 */
export const KINDS = [
  { id: "forecast", table: "archive_copies", prefix: "telegrams/forecast/", name: "予報の電文（府県・週間・概況）" },
  { id: "warning", table: "archive_copies", prefix: "telegrams/warning/", name: "警報・注意報の電文" },
  { id: "outlook", table: "warning_outlook_telegrams", prefix: "telegrams/warning-outlook/", name: "警報の見通しの電文" },
  { id: "typhoon", table: "archive_copies", prefix: "telegrams/typhoon/", name: "台風の電文" },
  { id: "longrange", table: "longrange_telegrams", prefix: "telegrams/longrange/", name: "長い先の予報の電文" },
  { id: "chart", table: "wxchart_saved", prefix: "wxchart/quick/", name: "実況天気図" },
  { id: "chart-forecast", table: "wxchart_saved", prefix: "wxchart/forecast/", name: "予想天気図（出した日）" },
  { id: "radar", table: "radar_saved", prefix: "radar/hrpns/", name: "雨雲レーダー" },
  { id: "rain", table: "radar_saved", prefix: "radar/rasrf/", name: "解析雨量" },
  { id: "rain-forecast", table: "rain_forecast_saved", prefix: "radar-fc/rasrf/", name: "今後の雨の予測（出した日）" },
  { id: "satellite", table: "satellite_saved", prefix: "satellite/", name: "ひまわりの雲の画像" },
  { id: "amedas", table: "amedas_saved", prefix: "amedas/point/", name: "アメダスの10分ごとの観測" },
  { id: "model", table: "miss_saved", prefix: "miss/model/", name: "モデル4つの予報の中身" },
  { id: "ensemble", table: "miss_saved", prefix: "miss/ensemble/", name: "アンサンブル（何十本もの予報の1本ずつ）" },
  { id: "wind", table: "miss_saved", prefix: "miss/wind/", name: "高知の上空の風" },
  { id: "tanki", table: "miss_saved", prefix: "miss/tanki/", name: "短期予報解説資料", docs: true },
  { id: "shukan", table: "miss_saved", prefix: "miss/shukan/", name: "週間天気予報解説資料", docs: true },
];
export const kindOfKey = (key) => KINDS.find((k) => key.startsWith(k.prefix)) ?? null;

const jst = (y, mo, d, h, mi, shift) => new Date(Date.UTC(+y, +mo - 1, +d, +h + shift, +mi)).toISOString().slice(0, 16);
/** ファイルの物の時刻（日本時間の "2026-11-27T09:00"。電文と予想天気図は出した時刻）。読めなければ null。 */
export function timeOfKey(key) {
  const k = kindOfKey(key)?.id;
  const rest = key.slice(kindOfKey(key)?.prefix.length ?? 0);
  if (k === "amedas") {
    const m = /\/(\d{4})(\d\d)(\d\d)_(\d\d)\./.exec(rest);
    return m && jst(m[1], m[2], m[3], m[4], 0, 0);
  }
  if (k === "wind") return /-(\d{4}-\d\d-\d\d)\./.exec(rest)?.[1].concat("T00:00") ?? null;
  if (k === "model" || k === "ensemble" || k === "tanki" || k === "shukan") {
    const m = /\/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/.exec(rest);
    return m && jst(m[1], m[2], m[3], m[4], m[5], 0);
  }
  // ほかの名前の時刻は UTC（気象庁の名前のまま）。
  const m = /(?:\/|SPAS_COLOR_)(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)/.exec(rest);
  return m && jst(m[1], m[2], m[3], m[4], m[5], 9);
}

// ---- tar ----
const text = (b, at, len) => b.subarray(at, at + len).toString("utf8").replace(/\0.*$/s, "");
const sizeOf = (b, at) => parseInt(text(b, at + 124, 12).trim() || "0", 8);

/** tar の頭から manifest.json を読む。足りなければ、要る長さ（数）を返す。 */
export function manifestOf(head) {
  if (text(head, 0, 100) !== "manifest.json") throw new Error("控えの tar の形ではない（先頭が manifest.json でない）");
  const need = 512 + sizeOf(head, 0);
  return head.length < need ? need : JSON.parse(head.subarray(512, need).toString("utf8"));
}

const sha = (b) => createHash("sha256").update(b).digest("hex");
/** manifest の sha256 は、電文とアメダスは gzip をほどいた中身の、ほかは置いたファイルそのものの値。 */
export function intact(data, sha256) {
  if (sha(data) === sha256) return true;
  if (data[0] !== 0x1f || data[1] !== 0x8b) return false;
  try {
    return sha(gunzipSync(data)) === sha256;
  } catch {
    return false;
  }
}

/** 1つの tar のファイル：名前は manifest の正しい名前で（12/25 までの tar は、予想天気図の名前の最後の1字が切れている）。合わなければ投げる。 */
export function filesOfTar(buf) {
  const man = manifestOf(buf);
  const got = [];
  for (let at = 0; at + 512 <= buf.length && buf[at] !== 0; ) {
    const size = sizeOf(buf, at);
    const type = String.fromCharCode(buf[at + 156]);
    if (type !== "x") got.push({ name: [text(buf, at + 345, 155), text(buf, at, 100)].filter(Boolean).join("/"), data: buf.subarray(at + 512, at + 512 + size) });
    at += 512 + Math.ceil(size / 512) * 512;
  }
  got.shift(); // manifest.json
  if (got.length !== man.files.length) throw new Error(`${man.day} ${man.part}/${man.parts}：ファイルの数が目録とちがう（${got.length}／${man.files.length}）`);
  return man.files.map((f, i) => {
    if (!/^\w[\w./-]*$/.test(f.key) || f.key.includes("..")) throw new Error(`名前がおかしい：${f.key}`);
    if (!intact(got[i].data, f.sha256)) throw new Error(`中身が目録とちがう：${f.key}`);
    return { ...f, data: got[i].data };
  });
}

// ---- GitHub（読むだけ） ----
const REPO = () => JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8").match(/"ARCHIVE_REPO":\s*("[^"]+")/)[1]);
const gh = (args) =>
  new Promise((ok, no) =>
    execFile("gh", ["api", ...args], { encoding: "buffer", maxBuffer: 200 * 1024 * 1024 }, (e, out, err) => (e ? no(new Error(`控えを読めない：${String(err).trim().slice(0, 200) || e.message}`)) : ok(out))),
  );
export function githubSource(call = gh, repo = REPO()) {
  const at = (id) => `repos/${repo}/releases/assets/${id}`;
  const octet = ["-H", "Accept: application/octet-stream"];
  const pages = async (path) => {
    const out = [];
    for (let page = 1; ; page++) {
      const rows = JSON.parse(String(await call([`${path}?per_page=100&page=${page}`])));
      out.push(...rows);
      if (rows.length < 100) return out;
    }
  };
  const tars = (list) => list.filter((a) => a.name.endsWith(".tar") && a.state === "uploaded").map((a) => ({ id: a.id, name: a.name, size: a.size, downloads: a.download_count ?? 0 })).sort((a, b) => (a.name < b.name ? -1 : 1));
  return {
    /** 置いてある tar の一覧（月ごとのリリースから）。 */
    async assets() {
      const months = (await pages(`repos/${repo}/releases`)).filter((r) => /^archive-\d{4}-\d\d$/.test(r.tag_name));
      const lists = await Promise.all(months.map((r) => pages(`repos/${repo}/releases/${r.id}/assets`)));
      return tars(lists.flat());
    },
    /** 1つのリリースの tar（棚の道具 scripts/shelf.mjs が使う）。リリースが無ければ null。 */
    async assetsOf(tag) {
      const r = (await pages(`repos/${repo}/releases`)).find((x) => x.tag_name === tag);
      return r ? tars(await pages(`repos/${repo}/releases/${r.id}/assets`)) : null;
    },
    /** リリースに置いたばかりの1つ（count は、それを入れた数）。一覧は置いた順なので、最後の頁だけを読む（途中で切れた物で1頁ずれることがあり、無ければ次の頁も見る）。見つからなければ null。 */
    async added(tag, name, count) {
      const { id } = JSON.parse(String(await call([`repos/${repo}/releases/tags/${tag}`])));
      const last = Math.ceil(count / 100);
      for (const page of [last, last + 1]) {
        const hit = tars(JSON.parse(String(await call([`repos/${repo}/releases/${id}/assets?per_page=100&page=${page}`])))).find((a) => a.name === name);
        if (hit) return hit;
      }
      return null;
    },
    /** 送る途中で切れて、中身の無いまま名前だけ残った物（GitHub の state が uploaded でない）。リリースが無ければ空。 */
    async halves(tag) {
      const r = (await pages(`repos/${repo}/releases`)).find((x) => x.tag_name === tag);
      return r ? (await pages(`repos/${repo}/releases/${r.id}/assets`)).filter((a) => a.state !== "uploaded").map((a) => ({ id: a.id, name: a.name })) : [];
    },
    head: (a, n) => call([...octet, "-H", `Range: bytes=0-${n - 1}`, at(a.id)]),
    whole: (a) => call([...octet, at(a.id)]),
  };
}

async function pool(list, n, f) {
  const out = new Array(list.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const k = i++; out[k] = await f(list[k]); } }));
  return out;
}

const HEAD = 128 * 1024;
/** 全部の tar の目録。1度読んだ tar は変わらない（置いたファイルは置き換えない）ので、手元に覚える。 */
export async function catalog(source, cache) {
  mkdirSync(cache, { recursive: true });
  return pool(await source.assets(), 8, async (a) => {
    const kept = join(cache, `${a.id}.json`);
    if (existsSync(kept)) return { asset: a, manifest: JSON.parse(readFileSync(kept, "utf8")) };
    let m = manifestOf(await source.head(a, HEAD));
    if (typeof m === "number") m = manifestOf(await source.head(a, m));
    writeFileSync(`${kept}.part`, JSON.stringify(m));
    renameSync(`${kept}.part`, kept);
    return { asset: a, manifest: m };
  });
}
/** 目録を1ファイルずつに（同じ物が2度置かれていても1つに）。 */
export function entriesOf(cat) {
  const out = new Map();
  for (const { asset, manifest } of cat) for (const f of manifest.files) out.set(f.key, { key: f.key, bytes: f.bytes, kind: kindOfKey(f.key)?.id ?? "?", at: timeOfKey(f.key), asset });
  return [...out.values()].sort((a, b) => `${a.kind} ${a.at} ${a.key}`.localeCompare(`${b.kind} ${b.at} ${b.key}`));
}

/** 取り出す先：git の作業場所の中には置かない（公開のリポジトリや記事用の置き場に、原本を紛れ込ませない）。 */
export function safeOut(dir) {
  let at = resolve(dir);
  while (!existsSync(at)) at = dirname(at);
  for (let p = realpathSync(at); ; p = dirname(p)) {
    if (existsSync(join(p, ".git"))) throw new Error(`git の作業場所の中には取り出せない：${p}`);
    if (p === dirname(p)) break;
  }
  return resolve(dir);
}

/** 選んだファイルを、確かめてから R2 の置き場所の形で書く。 */
export async function extract(source, entries, out) {
  const want = new Set(entries.map((e) => e.key));
  const assets = [...new Map(entries.map((e) => [e.asset.id, e.asset])).values()];
  let files = 0;
  let bytes = 0;
  const rows = [];
  await pool(assets, 4, async (a) => {
    const buf = await source.whole(a);
    if (buf.length !== a.size) throw new Error(`${a.name}：大きさがちがう（${buf.length}／${a.size}）`);
    for (const f of filesOfTar(buf)) {
      if (!want.delete(f.key)) continue;
      const to = join(out, f.key);
      mkdirSync(dirname(to), { recursive: true });
      writeFileSync(to, f.data);
      rows.push({ key: f.key, table: f.table, bytes: f.data.length, sha256: f.sha256 });
      files++;
      bytes += f.data.length;
    }
  });
  if (want.size) throw new Error(`目録にあるのに取り出せなかった：${want.size}件（${[...want][0]} …）`);
  return { files, bytes, rows };
}

const DAY = /^\d{4}-\d\d-\d\d$/;
export function args(argv) {
  const [cmd, ...rest] = argv;
  const o = { cmd, day: null, kind: null, from: null, to: null, out: null };
  for (let i = 0; i < rest.length; i++) {
    const m = /^--(kind|from|to|out)$/.exec(rest[i]);
    if (m) o[m[1]] = rest[++i] ?? "";
    else if (DAY.test(rest[i]) && !o.day) o.day = rest[i];
    else throw new Error(`分からない指定：${rest[i]}`);
  }
  for (const k of ["from", "to"]) if (o[k] != null && !DAY.test(o[k])) throw new Error(`--${k} は 2026-12-01 の形で`);
  if (o.kind != null) {
    o.kind = o.kind.split(",").filter(Boolean);
    const bad = o.kind.filter((k) => !KINDS.some((x) => x.id === k));
    if (bad.length || !o.kind.length) throw new Error(`--kind は次から：${KINDS.map((k) => k.id).join(" ")}`);
  }
  if ((cmd === "files" || cmd === "get") && !o.day) throw new Error("日を 2026-11-27 の形で");
  if ((cmd === "get" || cmd === "restore") && !o.out) throw new Error("--out に取り出す先を");
  return o;
}

const nextDay = (d) => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);
/**
 * 一覧（shared/dataHoldings.ts）の期間と、控えの実物の目録のずれ。返すのは、ずれの文の並び（無ければ空）。
 * 始まりの日・途中の抜け・終わり（きのうの分は、控えが今夜置くまで無いことがあるので1日待つ）を見る。出たときだけの物は、始まりの日だけ。
 */
export function gapsOf(entries, { HOLDINGS, endOf }, today) {
  const out = [];
  const days = new Map(KINDS.map((k) => [k.id, new Set()]));
  for (const e of entries) if (e.at) days.get(e.kind)?.add(e.at.slice(0, 10));
  const seen = new Set();
  for (const h of HOLDINGS)
    for (const s of h.spans) {
      if (s.at !== "archive" || seen.has(s.id)) continue;
      seen.add(s.id);
      const have = [...days.get(s.id)].sort();
      if (have[0] !== s.from) out.push(`${s.id}：始まりが一覧は ${s.from}、控えは ${have[0] ?? "無い"}`);
      if (h.sometimes) continue;
      const end = endOf(s.until, new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10));
      const lost = [];
      for (let d = s.from; d <= end; d = nextDay(d)) if (!days.get(s.id).has(d)) lost.push(d);
      if (lost.length) out.push(`${s.id}：控えに無い日 ${lost.length}（${lost.slice(0, 5).join("・")}${lost.length > 5 ? " …" : ""}）`);
    }
  return out;
}

const mb = (n) => `${(n / 1_048_576).toFixed(1)}MB`;
export async function run(argv, { source = githubSource(), cache = join(homedir(), ".cache", "weather-note-archive"), log = console.log, now = Date.now() } = {}) {
  const o = args(argv);
  if (!["list", "check", "files", "get", "restore"].includes(o.cmd)) throw new Error("使い方：list / check / files <日> / get <日> --out <先> / restore --out <先>（docs/archive.md）");
  const out = o.out && safeOut(o.out);
  if (o.cmd === "restore" && existsSync(out) && readdirSync(out).length) throw new Error("restore の先は空の場所に");
  const all = entriesOf(await catalog(source, cache));
  if (o.cmd === "restore") {
    const r = await extract(source, all, out);
    writeFileSync(join(out, "restore.json"), JSON.stringify(r.rows.sort((a, b) => (a.key < b.key ? -1 : 1))));
    log(`${r.files}件・${mb(r.bytes)} を戻した。中身はすべて目録の sha256 と一致。一覧は restore.json。`);
    return r;
  }
  if (o.cmd === "check") {
    const { load } = await import("./shelf.mjs");
    const gaps = gapsOf(all, await load(new URL("../shared/dataHoldings.ts", import.meta.url)), new Date(now + 9 * 36e5).toISOString().slice(0, 10));
    for (const g of gaps) log(g);
    if (gaps.length) process.exitCode = 1;
    else log("一覧（docs/data-holdings.md）の期間と、控えの実物は同じ。");
    return gaps;
  }
  const picked = all.filter((e) => !o.kind || o.kind.includes(e.kind));
  if (o.cmd === "list") {
    const days = new Map();
    for (const e of picked) {
      const d = e.at?.slice(0, 10) ?? "日付不明";
      if ((o.from && d < o.from) || (o.to && d > o.to)) continue;
      const row = days.get(d) ?? {};
      row[e.kind] = (row[e.kind] ?? 0) + 1;
      days.set(d, row);
    }
    for (const d of [...days.keys()].sort()) log(`${d}  ${[...KINDS.map((k) => k.id), "?"].filter((k) => days.get(d)[k]).map((k) => `${k}:${days.get(d)[k]}`).join(" ")}`);
    return days;
  }
  const mine = picked.filter((e) => e.at?.startsWith(o.day));
  if (o.cmd === "files") {
    for (const e of mine) log(`${e.at}  ${e.kind}  ${e.key}  ${e.bytes}`);
    if (!mine.length) log("控えに無い。");
    return mine;
  }
  const docs = new Set(KINDS.filter((k) => k.docs).map((k) => k.id));
  const take = mine.filter((e) => o.kind || !docs.has(e.kind));
  const r = await extract(source, take, out);
  log(`${r.files}件・${mb(r.bytes)} を ${out} に取り出した。`);
  if (take.length < mine.length) log(`解説資料 ${mine.length - take.length}件は取り出していない（調べるときだけ --kind tanki,shukan で）。`);
  if (take.some((e) => docs.has(e.kind))) log("解説資料は調べるためだけに使い、画面・記事・公開の場所に載せない。");
  return r;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
