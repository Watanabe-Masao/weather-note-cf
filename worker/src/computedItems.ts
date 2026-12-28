// 計算して保存する値の表（2026-12-28 渡辺さん：「自分なら先に計算した値を保管しておきますけどね」「アプリの共通のデータとしして扱うべきもの」、
// 札「この形で進める」、外部レビュー R3「ここだけ直せば作ってよい」）。高知の、値 1 つの 1 日分を 1 行に、観測から計算した値を D1 に残す。
// 何を残すかは台帳（shared/computedItems.ts）で決め、読む側（画面・札・記事）は計算しない。
//   vals … 値の並び（1 時間ごと 24 個・10 分ごと 144 個。無い時刻は null で、0 や近くの値で埋めない）、missing … 値の無い時刻と、そのわけ
//   conditions … 計算の条件（風速計の高さ・10 m の風に直した割合）、version … 使った式の版（台帳の versionOf）
//   source … どこから読んだか、source_revision … 元の観測の版（棚は tar の名前、気象庁の頁は使った値の印）。観測が訂正されると変わる
//   final … 確定した観測から計算したか（「今後訂正されない」ではない）
//
// 取り方：
//   - 過去の月は、倉庫（weather-note-archive）の棚 obs-hourly・obs-10min の月ごとの tar から。気象庁へは取りに行かない。1 回の起動で 1 か月。
//     済んだ月は、どの版の式とどの tar から作ったかを computed_item_months に残す。式の版が違う月と、棚に新しい tar が入った月（1 日 1 回見る）を計算し直す。
//   - 棚にまだ無い日（今月と先月）は、気象庁の頁から。きのうの分を先に、次に古くなった日の計算し直し、残りで抜けた日を新しい順に。
//     1 日（日本時間）に JMA_PAGES_PER_DAY 頁まで。失敗した取得も数える。
//   - 気象庁から読んだ行は、日が FIXED_AFTER_DAYS 日前になったら、もう一度読んで確定させる（final）。その月が棚に入ったら、棚の値で置き換える。
//   - 書き換えるのは、式の版・観測の版・確定のどれかが変わった行だけ。
// 前の表 computed_days（1 日 1 行、12/28 の夕方まで）は、もう書かない。新しい表を照らし終わるまで D1 に残す（消す前に渡辺さんに聞く）。
// 出典：気象庁（過去の気象データ検索）を加工。
import { anemometerHeightOn } from "../../shared/availability";
import { COMPUTED_ITEM_IDS, COMPUTED_ITEMS, type ComputedItemId, versionOf } from "../../shared/computedItems";
import { addDays, daysOfMonth, jstHour, jstToday } from "../../shared/dates";
import { at10m, readFeelHour, utciOf } from "../../shared/feelHour";
import { feelsLikeOf, WIND_EXPONENT, windTo10 } from "../../shared/feelsLike";
import { FIXED_AFTER_DAYS } from "../../shared/fixed";
import { roundJma } from "../../shared/numbers";
import type { Station, WeatherRow } from "../../shared/types";
import { dewPointOf, vaporPressureOf } from "../../shared/vapor";
import type { Db } from "./accounts/types";
import { numericCell, parseTable, tableUrl } from "./jma-tables";
import { type ArchiveEnv, GitHubStore, offsiteConfigured } from "./offsite";
import { doneOnce } from "./once";
import { gunzip, sha256 } from "./r2Files";
import { retryingFetch } from "./retry";

export const COMPUTED_ITEMS_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS computed_items (
    station TEXT NOT NULL,
    item TEXT NOT NULL,
    date TEXT NOT NULL,
    vals TEXT NOT NULL,
    missing TEXT NOT NULL,
    conditions TEXT NOT NULL,
    version TEXT NOT NULL,
    source TEXT NOT NULL,
    source_revision TEXT NOT NULL,
    final INTEGER NOT NULL,
    computed_at TEXT NOT NULL,
    PRIMARY KEY (station, item, date)
  )`,
  `CREATE TABLE IF NOT EXISTS computed_item_months (
    station TEXT NOT NULL,
    month TEXT NOT NULL,
    versions TEXT NOT NULL,
    revision TEXT NOT NULL,
    computed_at TEXT NOT NULL,
    PRIMARY KEY (station, month)
  )`,
  `CREATE TABLE IF NOT EXISTS computed_items_fetch_log (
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
export const STATION = "47893";
/** 1 時間ごとの棚・10 分ごとの棚の始まり（台帳の「いつから」）。 */
const HOUR_FIRST_DAY = COMPUTED_ITEMS["utci.open"].since;
const TEN_FIRST_DAY = COMPUTED_ITEMS["dew.10min"].since;
/** その日に計算する値。 */
const itemsOn = (date: string) => COMPUTED_ITEM_IDS.filter((id) => date >= COMPUTED_ITEMS[id].since);
/** その月を作った式の版（月の初めの日で見る。台帳の「いつから」は月の初め）。 */
const versionsOf = (month: string) => itemsOn(`${month}-01`).map((id) => `${id}=${versionOf(id)}`).join(", ");
/** 気象庁の頁を 1 日（日本時間）に読む数の上限（12/28 の案で渡辺さんに見せた数）。 */
export const JMA_PAGES_PER_DAY = 4;
/** きのうの分を取りに行き始める時（日本時間）。夜中は表がまだそろわない。 */
const FROM_HOUR = 6;
const RETRY_DAY_MS = 3 * 3_600_000;
const RETRY_MONTH_MS = 24 * 3_600_000;
/** 棚に新しい版の tar が入っていないかを見る間隔と、その記録の名前。 */
const REVISION_EVERY_MS = 24 * 3_600_000;
const REVISION_SPAN = "revisions";

const done = new WeakSet<Db>();
export function ensureComputedItemsSchema(db: Db): Promise<void> {
  return doneOnce(done, db, async () => {
    for (const q of COMPUTED_ITEMS_SCHEMA) await db.prepare(q).run();
  });
}

// ---- 計算 -------------------------------------------------------------------------------------

type Num = number | null;
/** 値の無いわけ：無い項目の名前。range は、値はあるが式に入れられない（湿度が 0% 以下など）。 */
export type Lack = "temp" | "humidity" | "wind" | "sun" | "rain" | "range";
export interface ItemDay {
  item: ComputedItemId;
  vals: Num[];
  /** 値の無い時刻（1 時間ごとは「5」＝5 時、10 分ごとは「05:10」）と、そのわけ。 */
  missing: Record<string, Lack>;
  conditions: { windHeight?: number; windTo10?: number; windExponent?: number };
}
/** 1 日分の値と、計算に使った観測の値（気象庁の頁が訂正されたかを見る印の元）。 */
export interface ComputedDay {
  items: ItemDay[];
  used: { hour: string; ten: string | null };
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

const HOURS = Array.from({ length: 24 }, (_, i) => i + 1);
/** その日の頁か（気象庁は、無い日に別の日や空の頁を返すことがある）。 */
function mustBeDay(html: string, date: string): void {
  const [y, m, d] = date.split("-").map(Number);
  if (!html.includes(`${y}年${m}月${d}日`)) throw new Error(`${date} の頁ではない`);
}

const USED = ["temp", "humidity", "wind", "rain", "sun"] as const;
/** 1 日分の計算。ten は 10 分ごとの頁（TEN_FIRST_DAY より前の日は null）。 */
export function computeDay(date: string, hourly: string, ten: string | null): ComputedDay {
  mustBeDay(hourly, date);
  const rows = parseTable(hourly, true);
  if (rows.map((r) => r.n).join() !== HOURS.join()) throw new Error(`1時間ごとの行が ${rows.length}（1〜24 時の 24 のはず）`);
  const { height } = anemometerHeightOn(date);
  const wind = { windHeight: height, windTo10: Math.round(windTo10(height) * 1000) / 1000, windExponent: WIND_EXPONENT };
  const made = (item: ComputedItemId, conditions: ItemDay["conditions"] = {}): ItemDay => ({ item, vals: [], missing: {}, conditions });
  const [bom, wind10, openWarm, shadeWarm, open, shade] = [made("feels.bom", wind), made("wind.10m", wind), made("sunwarm.open"), made("sunwarm.shade"), made("utci.open", wind), made("utci.shade", wind)];
  const put = (day: ItemDay, at: string, v: number | Lack, digits: number) => {
    if (typeof v !== "number") day.missing[at] = v;
    day.vals.push(typeof v === "number" ? roundJma(v, digits) : null);
  };
  for (const r of rows) {
    const at = String(r.n);
    const [t, h, v] = (["temp", "humidity", "wind"] as const).map((f) => (typeof r[f] === "number" && r.quality[f] !== "insufficient" ? (r[f] as number) : null));
    put(wind10, at, v === null ? "wind" : at10m({ v, height }), 2);
    put(bom, at, t === null ? "temp" : h === null ? "humidity" : v === null ? "wind" : feelsLikeOf(t, h, at10m({ v, height })), 1);
    const hour = readFeelHour({ ...r, date, type: "actual" } as unknown as WeatherRow, STATION);
    const ok = typeof hour === "object";
    put(openWarm, at, ok ? hour.sun.onSun : hour, 2);
    put(shadeWarm, at, ok ? hour.sun.onShade : hour, 2);
    put(open, at, ok ? utciOf(hour, "sun") : hour, 2);
    put(shade, at, ok ? utciOf(hour, "shade") : hour, 2);
  }
  const items = [bom, wind10, openWarm, shadeWarm, open, shade];
  const hour = JSON.stringify(rows.map((r) => USED.map((k) => r.raw[k])));
  if (ten === null) return { items, used: { hour, ten: null } };
  mustBeDay(ten, date);
  const [dew, vapor] = [made("dew.10min"), made("vapor.10min")];
  const tens = readTenPage(ten);
  for (const r of tens) {
    const td = r.temp === null || r.humidity === null ? null : dewPointOf(r.temp, r.humidity);
    const lack: Lack = r.temp === null ? "temp" : r.humidity === null ? "humidity" : "range";
    put(dew, r.time, td ?? lack, 1);
    put(vapor, r.time, td === null ? lack : vaporPressureOf(r.temp as number, r.humidity as number), 1);
  }
  return { items: [...items, dew, vapor], used: { hour, ten: JSON.stringify(tens) } };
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
type Asset = { id: string; name: string };
export function newestOf(assets: readonly Asset[], month: string): Asset | null {
  const got = assets.flatMap((a) => {
    const m = /^(\d{4}-\d\d)(?:_r(\d+))?\.tar$/.exec(a.name);
    return m && m[1] === month ? [{ a, r: +(m[2] ?? 1) }] : [];
  });
  return got.sort((a, b) => b.r - a.r)[0]?.a ?? null;
}

/** 棚の 1 か月：日付 → 頁の文。中身は manifest.json の sha256 と照らす。 */
async function shelfMonth(reader: ShelfReader, shelf: string, month: string, asset: Asset): Promise<Map<string, string>> {
  const files = untar(await reader.download(asset.id));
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

type Source = "shelf" | "jma";
interface SavedDay {
  date: string;
  c: ComputedDay;
  revision: { hour: string; ten: string };
}
/** 何日分でも 1 つの文で入れる。変わらない行（式の版・観測の版・確定が同じ）は書き換えない。 */
const save = (db: Db, days: readonly SavedDay[], source: Source, final: boolean, at: string) =>
  db
    .prepare(
      `INSERT INTO computed_items (station, item, date, vals, missing, conditions, version, source, source_revision, final, computed_at)
       SELECT ?1, json_extract(value, '$.item'), json_extract(value, '$.date'), json_extract(value, '$.vals'), json_extract(value, '$.missing'), json_extract(value, '$.conditions'),
         json_extract(value, '$.version'), ?2, json_extract(value, '$.revision'), ?3, ?4 FROM json_each(?5) WHERE true
       ON CONFLICT (station, item, date) DO UPDATE SET vals = excluded.vals, missing = excluded.missing, conditions = excluded.conditions, version = excluded.version, source = excluded.source,
         source_revision = excluded.source_revision, final = excluded.final, computed_at = excluded.computed_at
       WHERE version <> excluded.version OR source_revision <> excluded.source_revision OR final <> excluded.final`,
    )
    .bind(
      STATION, source, final ? 1 : 0, at,
      JSON.stringify(
        days.flatMap(({ date, c, revision }) =>
          c.items.map((x) => ({ item: x.item, date, vals: JSON.stringify(x.vals), missing: JSON.stringify(x.missing), conditions: JSON.stringify(x.conditions), version: versionOf(x.item), revision: revision[COMPUTED_ITEMS[x.item].step] })),
        ),
      ),
    )
    .run();
const log = (db: Db, at: string, span: string, ok: boolean, pages: number, error: string | null) =>
  db.prepare("INSERT OR REPLACE INTO computed_items_fetch_log (at, station, span, ok, pages, error) VALUES (?, ?, ?, ?, ?, ?)").bind(at, STATION, span, ok ? 1 : 0, pages, error).run();
const why = (e: unknown) => String(e instanceof Error ? e.message : e).slice(0, 300);

/** 棚から作る月（終わった月だけ、新しい順）。made は、済んだ月 → 作ったときの式の版。版の違う月は、済んでいない。 */
export function monthsLeft(made: ReadonlyMap<string, string>, today: string): string[] {
  const out: string[] = [];
  for (let m = addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7); m >= HOUR_FIRST_DAY.slice(0, 7); m = addDays(`${m}-01`, -1).slice(0, 7)) if (made.get(m) !== versionsOf(m)) out.push(m);
  return out;
}

const hasTen = (month: string) => month >= TEN_FIRST_DAY.slice(0, 7);
/** 2 つの棚の、その月のいちばん新しい tar。どちらかがまだ無ければ null。 */
function assetsOf(shelves: { hour: readonly Asset[]; ten: readonly Asset[] }, month: string): { hour: Asset; ten: Asset | null } | null {
  const [hour, ten] = [newestOf(shelves.hour, month), hasTen(month) ? newestOf(shelves.ten, month) : null];
  return hour && (ten || !hasTen(month)) ? { hour, ten } : null;
}
const revisionOf = (a: { hour: Asset; ten: Asset | null }) => ({ hour: `obs-hourly/${a.hour.name}`, ten: a.ten ? `obs-10min/${a.ten.name}` : "" });
const revisionText = (a: { hour: Asset; ten: Asset | null }) => Object.values(revisionOf(a)).filter(Boolean).join(", ");

async function fromShelf(db: Db, reader: ShelfReader, now: number, at: string, today: string): Promise<string | null> {
  const made = (await db.prepare("SELECT month, versions, revision FROM computed_item_months WHERE station = ?").bind(STATION).all<{ month: string; versions: string; revision: string }>()).results;
  const tried = await db.prepare("SELECT span, MAX(at) AS t FROM computed_items_fetch_log WHERE station = ? AND at >= ? AND (ok = 0 AND length(span) = 7 OR span = ?) GROUP BY span").bind(STATION, new Date(now - Math.max(RETRY_MONTH_MS, REVISION_EVERY_MS)).toISOString(), REVISION_SPAN).all<{ span: string; t: string }>();
  const recent = new Set(tried.results.map((r) => r.span));
  const left = monthsLeft(new Map(made.map((r) => [r.month, r.versions])), today).find((m) => !recent.has(m));
  if (!left && recent.has(REVISION_SPAN)) return null;
  let month = left ?? REVISION_SPAN;
  try {
    const shelves = { hour: await reader.assets("shelf-obs-hourly"), ten: await reader.assets("shelf-obs-10min") };
    if (!left) {
      // 式の版は全部済み：棚の tar が、作ったときの物より新しくなった月を探す
      const changed = made.map((r) => r.month).sort().reverse().find((m) => {
        const a = assetsOf(shelves, m);
        return a && !recent.has(m) && revisionText(a) !== made.find((r) => r.month === m)?.revision;
      });
      if (!changed) {
        await log(db, at, REVISION_SPAN, true, 0, null);
        return null;
      }
      month = changed;
    }
    const assets = assetsOf(shelves, month);
    if (!assets) throw new Error("棚にまだ無い");
    const hourly = await shelfMonth(reader, "obs-hourly", month, assets.hour);
    const ten = assets.ten && (await shelfMonth(reader, "obs-10min", month, assets.ten));
    // 全部の日を計算できてから入れる（1 日でも読めない月は、わけを残して入れない）
    const days = daysOfMonth(month).map((date) => {
      const h = hourly.get(date);
      const t = ten ? ten.get(date) : null;
      if (h === undefined || t === undefined) throw new Error(`${date} が棚に無い`);
      return { date, c: computeDay(date, h, t), revision: revisionOf(assets) };
    });
    await save(db, days, "shelf", true, at);
    await db.prepare("INSERT OR REPLACE INTO computed_item_months (station, month, versions, revision, computed_at) VALUES (?, ?, ?, ?, ?)").bind(STATION, month, versionsOf(month), revisionText(assets), at).run();
    await log(db, at, month, true, 0, null);
    return month;
  } catch (e) {
    await log(db, at, month, false, 0, why(e));
    return null;
  }
}

/** 使った値の印（気象庁の頁が訂正されると変わる）。 */
const markOf = async (used: string | null) => (used === null ? "" : `jma/${(await sha256(used)).slice(0, 12)}`);

async function fromJma(db: Db, station: Station, now: number, at: string, today: string, get: Get): Promise<string | null> {
  if (jstHour(now) < FROM_HOUR) return null;
  // 日本時間のきょうの 0 時から、今までに読んだ頁の数
  const from = new Date(Date.parse(`${today}T00:00:00+09:00`)).toISOString();
  const used = (await db.prepare("SELECT COALESCE(SUM(pages), 0) AS n FROM computed_items_fetch_log WHERE station = ? AND at >= ?").bind(STATION, from).first<{ n: number }>())?.n ?? 0;
  if (used + 2 > JMA_PAGES_PER_DAY) return null;
  // 見るのは先月の 1 日から（それより前は棚が受け持つ）
  const start = `${addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7)}-01`;
  const have = new Map<string, Map<string, { version: string; final: number }>>();
  // 値の名前で引く（表の鍵の並びが station・item・date なので、日付だけで引くと全部の行を読む）
  for (const r of (await db.prepare("SELECT item, date, final, version FROM computed_items WHERE station = ? AND item IN (SELECT value FROM json_each(?)) AND date >= ?").bind(STATION, JSON.stringify(COMPUTED_ITEM_IDS), start).all<{ item: string; date: string; final: number; version: string }>()).results)
    have.set(r.date, (have.get(r.date) ?? new Map()).set(r.item, r));
  const tried = await db.prepare("SELECT span, MAX(at) AS t FROM computed_items_fetch_log WHERE station = ? AND ok = 0 AND length(span) = 10 AND at >= ? GROUP BY span").bind(STATION, new Date(now - RETRY_DAY_MS).toISOString()).all<{ span: string; t: string }>();
  const waiting = new Set(tried.results.map((r) => r.span));
  const settled = addDays(today, -FIXED_AFTER_DAYS);
  const lacking = (d: string) => itemsOn(d).some((id) => have.get(d)?.get(id)?.version !== versionOf(id));
  const open = (d: string) => [...(have.get(d)?.values() ?? [])].some((r) => !r.final);
  const yesterday = addDays(today, -1);
  const days: string[] = [];
  for (let d = yesterday; d >= start; d = addDays(d, -1)) days.push(d);
  const order = [...(lacking(yesterday) ? [yesterday] : []), ...days.filter((d) => !lacking(d) && open(d) && d <= settled), ...days.filter((d) => d !== yesterday && lacking(d))];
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
    await save(db, [{ date, c, revision: { hour: await markOf(c.used.hour), ten: await markOf(c.used.ten) } }], "jma", date <= settled, at);
    await log(db, at, date, true, pages, null);
    return date;
  } catch (e) {
    await log(db, at, date, false, pages, why(e));
    return null;
  }
}

/** 定時処理の 1 回：気象庁から 1 日分まで、棚から 1 か月分まで。 */
export async function collectComputedItems(db: Db, env: ArchiveEnv, stations: readonly Station[], now = Date.now(), get: Get = defaultGet, reader?: ShelfReader): Promise<{ day: string | null; month: string | null }> {
  await ensureComputedItemsSchema(db);
  const station = stations.find((s) => s.blockNo === STATION);
  if (!station) return { day: null, month: null };
  const at = new Date(now).toISOString();
  const today = jstToday(now);
  const day = await fromJma(db, station, now, at, today, get);
  const shelf = reader ?? (offsiteConfigured(env) ? new GitHubStore(env as Required<ArchiveEnv>) : null);
  return { day, month: shelf ? await fromShelf(db, shelf, now, at, today) : null };
}

// ---- 読む -------------------------------------------------------------------------------------

export interface ComputedItemRow extends ItemDay {
  date: string;
  source: Source;
  sourceRevision: string;
  final: boolean;
  computedAt: string;
}
/** 1 回で読める日数の上限。 */
export const COMPUTED_DAYS_MAX = 62;
/**
 * 画面・札・記事へ：from から to までの、頼まれた値。台帳の説明（名前・単位・できないこと・版）を必ず一緒に返す。
 * まだ計算していない日と、古い版の式で計算したままの行は入らない（新しい版の値として渡さない）。
 */
export async function computedItemsOf(db: Db, items: readonly ComputedItemId[], from: string, to: string) {
  await ensureComputedItemsSchema(db);
  const versions = Object.fromEntries(items.map((id) => [id, versionOf(id)]));
  const r = await db.prepare("SELECT * FROM computed_items WHERE station = ? AND item IN (SELECT value FROM json_each(?)) AND date BETWEEN ? AND ? ORDER BY date, item").bind(STATION, JSON.stringify(items), from, to)
    .all<Record<"date" | "item" | "vals" | "missing" | "conditions" | "version" | "source" | "source_revision" | "computed_at", string> & { final: number }>();
  const rows: ComputedItemRow[] = r.results.filter((x) => x.version === versions[x.item]).map((x) => ({
    item: x.item as ComputedItemId, date: x.date, vals: JSON.parse(x.vals), missing: JSON.parse(x.missing), conditions: JSON.parse(x.conditions),
    source: x.source as Source, sourceRevision: x.source_revision, final: x.final === 1, computedAt: x.computed_at,
  }));
  return { v: 1, station: STATION, items: Object.fromEntries(items.map((id) => { const { name, unit, step, since, cannot } = COMPUTED_ITEMS[id]; return [id, { name, unit, step, since, cannot, version: versions[id] }]; })), rows };
}
