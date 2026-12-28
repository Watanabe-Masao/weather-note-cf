// 計算した値の表（2026-12-28 渡辺さん：「自分なら先に計算した値を保管しておきますけどね」「アプリの共通のデータとしして扱うべきもの」、
// 札「この形で足す」）。高知の 1 日を 1 行に、観測から計算した値を D1 に残す。読む側（画面・札・記事）は計算しない。
//   feels … 体感温度（一般の式、shared/feelsLike.ts）。1 時間ごと 24 個。2016-01 から
//   dew   … 露点、vapor … 水蒸気圧（shared/vapor.ts）。10 分ごと 144 個。2021-11 から
//   missing … 値の無い時刻と、そのわけ（無い値を 0 や近くの値で埋めない）
//   conditions … 計算の条件（風速計の高さ・10 m の風に直した割合）、version … 式の版、source … どこから読んだか
// 1 時間ごとの露点と蒸気圧は、気象庁の発表値があるので、ここには入れない。肌感（β、端末の計算）は、ここには入れない。
//
// 取り方：
//   - 過去の月は、倉庫（weather-note-archive）の棚 obs-hourly・obs-10min の月ごとの tar から。気象庁へは取りに行かない。1 回の起動で 1 か月。
//   - 棚にまだ無い日（今月と先月）は、気象庁の頁から。きのうの分を先に、次に古くなった日の計算し直し、残りで抜けた日を新しい順に。
//     1 日（日本時間）に JMA_PAGES_PER_DAY 頁まで。失敗した取得も数える。
//   - 気象庁から読んだ行は、日が FIXED_AFTER_DAYS 日前になったら、もう一度読んで確定させる（final）。棚から読んだ行は、初めから確定。
// 出典：気象庁（過去の気象データ検索）を加工。
import { anemometerHeightOn } from "../../shared/availability";
import { addDays, daysOfMonth, jstHour, jstToday } from "../../shared/dates";
import { FEELS_LIKE_VERSION, feelsLikeOf, WIND_EXPONENT, windTo10 } from "../../shared/feelsLike";
import { FIXED_AFTER_DAYS } from "../../shared/fixed";
import { roundJma } from "../../shared/numbers";
import type { Station } from "../../shared/types";
import { dewPointOf, vaporPressureOf } from "../../shared/vapor";
import type { Db } from "./accounts/types";
import { numericCell, parseTable, tableUrl } from "./jma-tables";
import { type ArchiveEnv, GitHubStore, offsiteConfigured } from "./offsite";
import { doneOnce } from "./once";
import { gunzip, sha256 } from "./r2Files";
import { retryingFetch } from "./retry";

export const COMPUTED_DAYS_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS computed_days (
    station TEXT NOT NULL,
    date TEXT NOT NULL,
    feels TEXT NOT NULL,
    dew TEXT,
    vapor TEXT,
    missing TEXT NOT NULL,
    conditions TEXT NOT NULL,
    version INTEGER NOT NULL,
    source TEXT NOT NULL,
    final INTEGER NOT NULL,
    computed_at TEXT NOT NULL,
    PRIMARY KEY (station, date)
  )`,
  `CREATE TABLE IF NOT EXISTS computed_days_fetch_log (
    at TEXT NOT NULL,
    station TEXT NOT NULL,
    span TEXT NOT NULL,
    ok INTEGER NOT NULL,
    pages INTEGER NOT NULL,
    error TEXT,
    PRIMARY KEY (at, station, span)
  )`,
];

/** 今は高知だけ。 */
const STATION = "47893";
/** 1 時間ごとの棚・10 分ごとの棚の始まり。 */
export const FEELS_FIRST_DAY = "2016-01-01";
export const TEN_FIRST_DAY = "2021-11-01";
/** 気象庁の頁を 1 日（日本時間）に読む数の上限（12/28 の案で渡辺さんに見せた数）。 */
export const JMA_PAGES_PER_DAY = 4;
/** きのうの分を取りに行き始める時（日本時間）。夜中は表がまだそろわない。 */
const FROM_HOUR = 6;
const RETRY_DAY_MS = 3 * 3_600_000;
const RETRY_MONTH_MS = 24 * 3_600_000;

const done = new WeakSet<Db>();
export function ensureComputedDaysSchema(db: Db): Promise<void> {
  return doneOnce(done, db, async () => {
    for (const q of COMPUTED_DAYS_SCHEMA) await db.prepare(q).run();
  });
}

// ---- 計算 -------------------------------------------------------------------------------------

type Num = number | null;
/** 値の無いわけ：無い項目の名前。range は、値はあるが式に入れられない（湿度が 0% 以下など）。 */
type Lack = "temp" | "humidity" | "wind" | "range";
export interface ComputedDay {
  feels: Num[];
  dew: Num[] | null;
  vapor: Num[] | null;
  /** 値の無い時刻（feels は「5」＝5 時、dew・vapor は「05:10」）と、そのわけ。無い側は書かない。 */
  missing: { feels?: Record<string, Lack>; ten?: Record<string, Lack> };
  conditions: { windHeight: number; windTo10: number; windExponent: number };
}

/** マスの字。印の前の空白も取る（10 分ごとの頁は「24.3 )」と書く。残すと、知らない書き方として値を捨てる）。 */
const text = (s: string) => s.replace(/<[^>]*>|&nbsp;|\s/g, "");
const TEN_HEAD = "時分,気圧(hPa),降水量(mm),気温(℃),相対湿度(％),風向・風速(m/s),日照時間(分),現地,海面,平均,風向,最大瞬間,風向";
/** 10 分ごとの頁から、時刻・気温・湿度。見出しが知っている形でなければ断る（列がずれたまま計算しない）。資料不足（]）の値は使わない。 */
export function readTenPage(html: string): { time: string; temp: Num; humidity: Num }[] {
  const rows = [...html.slice(html.indexOf("data2_s")).matchAll(/<tr[\s\S]*?<\/tr>/g)].map((r) => [...r[0].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => text(c[1])));
  if (rows.slice(0, 2).flat().join() !== TEN_HEAD) throw new Error("10分ごとの表の見出しが変わった");
  const num = (raw: string, k: string): Num => {
    const c = numericCell(raw, k);
    return c.quality === "insufficient" ? null : c.value;
  };
  const out = rows.filter((r) => /^\d\d:\d\d$/.test(r[0]) && r.length === 11).map((r) => ({ time: r[0], temp: num(r[4], "temp"), humidity: num(r[5], "humidity") }));
  if (out.length !== 144) throw new Error(`10分ごとの行が ${out.length}（144 のはず）`);
  return out;
}

/** その日の頁か（気象庁は、無い日に別の日や空の頁を返すことがある）。 */
function mustBeDay(html: string, date: string): void {
  const [y, m, d] = date.split("-").map(Number);
  if (!html.includes(`${y}年${m}月${d}日`)) throw new Error(`${date} の頁ではない`);
}

/** 1 日分の計算。ten は 10 分ごとの頁（TEN_FIRST_DAY より前の日は null）。 */
export function computeDay(date: string, hourly: string, ten: string | null): ComputedDay {
  mustBeDay(hourly, date);
  const rows = parseTable(hourly, true);
  if (rows.length !== 24) throw new Error(`1時間ごとの行が ${rows.length}（24 のはず）`);
  const { height } = anemometerHeightOn(date);
  const k = windTo10(height);
  const missing: ComputedDay["missing"] = {};
  const feels = rows.map((r) => {
    const [t, h, v] = (["temp", "humidity", "wind"] as const).map((f) => (typeof r[f] === "number" && r.quality[f] !== "insufficient" ? (r[f] as number) : null));
    const lack: Lack | null = t === null ? "temp" : h === null ? "humidity" : v === null ? "wind" : null;
    if (t !== null && h !== null && v !== null) return feelsLikeOf(t, h, v * k);
    if (lack) (missing.feels ??= {})[String(r.n)] = lack;
    return null;
  });
  const conditions = { windHeight: height, windTo10: Math.round(k * 1000) / 1000, windExponent: WIND_EXPONENT };
  if (ten === null) return { feels, dew: null, vapor: null, missing, conditions };
  mustBeDay(ten, date);
  const dew: Num[] = [];
  const vapor: Num[] = [];
  for (const r of readTenPage(ten)) {
    const td = r.temp === null || r.humidity === null ? null : dewPointOf(r.temp, r.humidity);
    if (td === null) (missing.ten ??= {})[r.time] = r.temp === null ? "temp" : r.humidity === null ? "humidity" : "range";
    dew.push(td === null ? null : roundJma(td, 1));
    vapor.push(td === null ? null : roundJma(vaporPressureOf(r.temp as number, r.humidity as number), 1));
  }
  return { feels, dew, vapor, missing, conditions };
}

// ---- 倉庫の棚 ---------------------------------------------------------------------------------

/** 棚の tar をほどく（ふつうのファイルだけ）。 */
export function untar(b: Uint8Array): Map<string, Uint8Array<ArrayBuffer>> {
  const word = (at: number, n: number) => new TextDecoder().decode(b.subarray(at, at + n)).split("\0")[0];
  const out = new Map<string, Uint8Array<ArrayBuffer>>();
  for (let at = 0; at + 512 <= b.length && b[at] !== 0; ) {
    const size = parseInt(word(at + 124, 12), 8);
    if (!Number.isFinite(size) || at + 512 + size > b.length) throw new Error("棚の tar が途中で切れている");
    const prefix = word(at + 345, 155);
    if (word(at + 156, 1) === "0" || word(at + 156, 1) === "") out.set((prefix ? `${prefix}/` : "") + word(at, 100), b.slice(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

/** 棚を読む口（試験では差し替える）。 */
export interface ShelfReader {
  assets(tag: string): Promise<{ id: string; name: string }[]>;
  download(id: string): Promise<Uint8Array>;
}

/** その月の tar の名前から、いちばん新しい物（取り直した物は `2026-11_r2.tar`）。 */
export function newestOf(assets: readonly { id: string; name: string }[], month: string): string | null {
  const got = assets.flatMap((a) => {
    const m = /^(\d{4}-\d\d)(?:_r(\d+))?\.tar$/.exec(a.name);
    return m && m[1] === month ? [{ id: a.id, r: +(m[2] ?? 1) }] : [];
  });
  return got.sort((a, b) => b.r - a.r)[0]?.id ?? null;
}

/** 棚の 1 か月：日付 → 頁の文。中身は manifest.json の sha256 と照らす。棚にその月が無ければ null。 */
async function shelfMonth(reader: ShelfReader, shelf: string, month: string): Promise<Map<string, string> | null> {
  const id = newestOf(await reader.assets(`shelf-${shelf}`), month);
  if (!id) return null;
  const files = untar(await reader.download(id));
  const manifest = JSON.parse(new TextDecoder().decode(files.get("manifest.json") ?? new Uint8Array())) as { files: { key: string; sha256: string }[] };
  const out = new Map<string, string>();
  for (const f of manifest.files) {
    const zipped = files.get(f.key);
    if (!zipped) throw new Error(`棚 ${shelf} ${month}：${f.key} が無い`);
    const body = await gunzip(zipped);
    if ((await sha256(body)) !== f.sha256) throw new Error(`棚 ${shelf} ${month}：${f.key} の中身が、置いた時と違う`);
    out.set(/(\d{4}-\d\d-\d\d)\.html\.gz$/.exec(f.key)?.[1] ?? f.key, new TextDecoder().decode(body));
  }
  return out;
}

// ---- 定時の 1 回 ------------------------------------------------------------------------------

export type Get = (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
const defaultGet: Get = retryingFetch(25_000);

const save = (db: Db, date: string, c: ComputedDay, source: "shelf" | "jma", final: boolean, at: string) =>
  db
    .prepare("INSERT OR REPLACE INTO computed_days (station, date, feels, dew, vapor, missing, conditions, version, source, final, computed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(STATION, date, JSON.stringify(c.feels), c.dew && JSON.stringify(c.dew), c.vapor && JSON.stringify(c.vapor), JSON.stringify(c.missing), JSON.stringify(c.conditions), FEELS_LIKE_VERSION, source, final ? 1 : 0, at)
    .run();
const log = (db: Db, at: string, span: string, ok: boolean, pages: number, error: string | null) =>
  db.prepare("INSERT OR REPLACE INTO computed_days_fetch_log (at, station, span, ok, pages, error) VALUES (?, ?, ?, ?, ?, ?)").bind(at, STATION, span, ok ? 1 : 0, pages, error).run();
const why = (e: unknown) => String(e instanceof Error ? e.message : e).slice(0, 300);

/** 計算し終わっていない月（終わった月だけ、新しい順）。棚に無い月は、試すたびに記録が残り、1 日あけて試し直す。 */
export function monthsLeft(have: ReadonlyMap<string, number>, today: string): string[] {
  const out: string[] = [];
  for (let m = addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7); m >= FEELS_FIRST_DAY.slice(0, 7); m = addDays(`${m}-01`, -1).slice(0, 7)) if ((have.get(m) ?? 0) < daysOfMonth(m).length) out.push(m);
  return out;
}

async function fromShelf(db: Db, reader: ShelfReader, now: number, at: string, today: string): Promise<string | null> {
  const rows = await db.prepare("SELECT substr(date, 1, 7) AS m, COUNT(*) AS n FROM computed_days WHERE station = ? AND version = ? AND final = 1 GROUP BY m").bind(STATION, FEELS_LIKE_VERSION).all<{ m: string; n: number }>();
  const tried = await db.prepare("SELECT span, MAX(at) AS t FROM computed_days_fetch_log WHERE station = ? AND ok = 0 AND length(span) = 7 GROUP BY span").bind(STATION).all<{ span: string; t: string }>();
  const failedAt = new Map(tried.results.map((r) => [r.span, Date.parse(r.t)]));
  const month = monthsLeft(new Map(rows.results.map((r) => [r.m, r.n])), today).find((m) => now - (failedAt.get(m) ?? 0) >= RETRY_MONTH_MS);
  if (!month) return null;
  try {
    const hourly = await shelfMonth(reader, "obs-hourly", month);
    const ten = month >= TEN_FIRST_DAY.slice(0, 7) ? await shelfMonth(reader, "obs-10min", month) : new Map<string, string>();
    if (!hourly || !ten) throw new Error("棚にまだ無い");
    // 全部の日を計算できてから入れる（1 日でも読めない月は、わけを残して入れない）
    const days = daysOfMonth(month).map((date) => {
      const h = hourly.get(date);
      const t = date >= TEN_FIRST_DAY ? ten.get(date) : null;
      if (h === undefined || t === undefined) throw new Error(`${date} が棚に無い`);
      return { date, c: computeDay(date, h, t) };
    });
    for (const d of days) await save(db, d.date, d.c, "shelf", true, at);
    await log(db, at, month, true, 0, null);
    return month;
  } catch (e) {
    await log(db, at, month, false, 0, why(e));
    return null;
  }
}

async function fromJma(db: Db, station: Station, now: number, at: string, today: string, get: Get): Promise<string | null> {
  if (jstHour(now) < FROM_HOUR) return null;
  // 日本時間のきょうの 0 時から、今までに読んだ頁の数
  const from = new Date(Date.parse(`${today}T00:00:00+09:00`)).toISOString();
  const used = (await db.prepare("SELECT COALESCE(SUM(pages), 0) AS n FROM computed_days_fetch_log WHERE station = ? AND at >= ?").bind(STATION, from).first<{ n: number }>())?.n ?? 0;
  if (used + 2 > JMA_PAGES_PER_DAY) return null;
  // 見るのは先月の 1 日から（それより前は棚が受け持つ）
  const start = `${addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7)}-01`;
  const have = new Map((await db.prepare("SELECT date, final, version FROM computed_days WHERE station = ? AND date >= ?").bind(STATION, start).all<{ date: string; final: number; version: number }>()).results.map((r) => [r.date, r]));
  const tried = await db.prepare("SELECT span, MAX(at) AS t FROM computed_days_fetch_log WHERE station = ? AND ok = 0 AND length(span) = 10 AND at >= ? GROUP BY span").bind(STATION, new Date(now - RETRY_DAY_MS).toISOString()).all<{ span: string; t: string }>();
  const waiting = new Set(tried.results.map((r) => r.span));
  const settled = addDays(today, -FIXED_AFTER_DAYS);
  const lacking = (d: string) => have.get(d)?.version !== FEELS_LIKE_VERSION;
  const yesterday = addDays(today, -1);
  const days: string[] = [];
  for (let d = yesterday; d >= start; d = addDays(d, -1)) days.push(d);
  const order = [...(lacking(yesterday) ? [yesterday] : []), ...days.filter((d) => !lacking(d) && !have.get(d)?.final && d <= settled), ...days.filter((d) => d !== yesterday && lacking(d))];
  const date = order.find((d) => !waiting.has(d));
  if (!date) return null;
  let pages = 0;
  const page = async (url: string) => {
    pages++;
    const r = await get(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.text();
  };
  try {
    const url = tableUrl(station, +date.slice(0, 4), +date.slice(5, 7), +date.slice(8));
    const hourly = await page(url);
    const c = computeDay(date, hourly, await page(url.replace("/hourly_s1", "/10min_s1")));
    await save(db, date, c, "jma", date <= settled, at);
    await log(db, at, date, true, pages, null);
    return date;
  } catch (e) {
    await log(db, at, date, false, pages, why(e));
    return null;
  }
}

/** 定時処理の 1 回：気象庁から 1 日分まで、棚から 1 か月分まで。 */
export async function collectComputedDays(db: Db, env: ArchiveEnv, stations: readonly Station[], now = Date.now(), get: Get = defaultGet, reader?: ShelfReader): Promise<{ day: string | null; month: string | null }> {
  await ensureComputedDaysSchema(db);
  const station = stations.find((s) => s.blockNo === STATION);
  if (!station) return { day: null, month: null };
  const at = new Date(now).toISOString();
  const today = jstToday(now);
  const day = await fromJma(db, station, now, at, today, get);
  const shelf = reader ?? (offsiteConfigured(env) ? new GitHubStore(env as Required<ArchiveEnv>) : null);
  return { day, month: shelf ? await fromShelf(db, shelf, now, at, today) : null };
}

// ---- 読む -------------------------------------------------------------------------------------

export interface ComputedDayRow extends ComputedDay {
  date: string;
  version: number;
  source: "shelf" | "jma";
  final: boolean;
  computedAt: string;
}
/** 1 回で読める日数の上限。 */
export const COMPUTED_DAYS_MAX = 62;
/** 画面・札・記事へ：from から to までの、保存した日。無い日は入らない（まだ計算していない）。 */
export async function computedDaysOf(db: Db, station: string, from: string, to: string): Promise<{ v: 1; station: string; days: ComputedDayRow[] }> {
  await ensureComputedDaysSchema(db);
  const r = await db.prepare("SELECT * FROM computed_days WHERE station = ? AND date BETWEEN ? AND ? ORDER BY date").bind(station, from, to).all<Record<"date" | "feels" | "missing" | "conditions" | "source" | "computed_at", string> & { dew: string | null; vapor: string | null; version: number; final: number }>();
  return {
    v: 1,
    station,
    days: r.results.map((x) => ({
      date: x.date, feels: JSON.parse(x.feels), dew: x.dew && JSON.parse(x.dew), vapor: x.vapor && JSON.parse(x.vapor), missing: JSON.parse(x.missing), conditions: JSON.parse(x.conditions),
      version: x.version, source: x.source as "shelf" | "jma", final: x.final === 1, computedAt: x.computed_at,
    })),
  };
}
