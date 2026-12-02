// 警報の見通しの電文を残す（2026-12-02、工程表 wpe-21、下調べ #710）：高知県の
//   気象警報・注意報時系列情報（Ｒ０６）VPWP50（3時間ごとの危険度と量、5・11・17・23時と臨時）
//   早期注意情報（明後日まで）VPFD61・警報級の可能性（明後日以降）VPFW60
//   早期注意情報（明日まで）VPFD60（移行措置で並行して出ている間。警報の電文と同じく、新旧が出ている間は両方残す）
// 予報は、出たときに残さないと後から取り戻せない（一覧は約7日で消える）。読み取りは後（parser = 0：まだ読んでいない）。
//
// 4種類とも定時の一覧（regular）だけに載る。予報の電文（forecastArchive.ts）と同じ一覧を、同じやり方で読む：
// ふだんは短い一覧（約10時間）、初めて・読めなかった間のあと・取り残しがある間は長い一覧（約7日）。
// VPWP50 は1通 約1MB（gzip で約25KB）あるので、原本は gzip して R2 に置き、読み戻してハッシュを確かめてから、
// D1 には索引（id・種類・発表時刻・取得時刻・ハッシュ・大きさ・R2 の場所）だけを置く（XML を D1 に入れると年 約1.4GB で上限の案を超える）。
// 1回に取るのは数通だけ（定時処理の外への取得の数が限られる）。残りは次の回に。出典：気象庁（防災情報XML）。

import type { Db } from "./accounts";
import { feedEntries, telegramId, type FeedEntry } from "./typhoonArchive";
import { doneOnce } from "./once";
import { type Bucket, gunzip, gzip, telegramKey } from "./r2Archive";
import { retryingFetch } from "./retry";

export const WARNING_OUTLOOK_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS warning_outlook_telegrams (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    office TEXT NOT NULL,
    url TEXT NOT NULL,
    issued_at TEXT,
    fetched_at TEXT NOT NULL,
    hash TEXT NOT NULL,
    xml_bytes INTEGER NOT NULL,
    gz_bytes INTEGER NOT NULL,
    r2_key TEXT NOT NULL,
    parsed TEXT,
    parser INTEGER NOT NULL DEFAULT 0
  )`,
  "CREATE INDEX IF NOT EXISTS warning_outlook_telegrams_office ON warning_outlook_telegrams (office, kind, issued_at)",
  `CREATE TABLE IF NOT EXISTS warning_outlook_fetch_log (
    at TEXT PRIMARY KEY,
    feed TEXT NOT NULL,
    ok INTEGER NOT NULL,
    entries INTEGER NOT NULL,
    wanted INTEGER NOT NULL,
    added INTEGER NOT NULL,
    left_over INTEGER NOT NULL,
    error TEXT
  )`,
];

export const OUTLOOK_FEED_SHORT = "https://www.data.jma.go.jp/developer/xml/feed/regular.xml";
export const OUTLOOK_FEED_LONG = "https://www.data.jma.go.jp/developer/xml/feed/regular_l.xml";
const SHORT_REACH_MS = 8 * 3_600_000;
const LOG_DAYS = 400;
/** 1回に取る数（1通に、取る・R2 に置く・読み戻す の3つの外への取得を使う）。 */
export const OUTLOOK_PER_RUN = 6;
/** 残す種類。 */
export const OUTLOOK_KINDS = ["VPWP50", "VPFD61", "VPFW60", "VPFD60"] as const;
/** 残す予報区：高知県。 */
export const OUTLOOK_OFFICE = "390000";
/** R2 の場所の頭（telegrams/<source>/<yyyy-mm>/<id>.xml.gz）。 */
export const OUTLOOK_SOURCE = "warning-outlook";

const kindOf = (url: string) => /_(VP[A-Z]{2}\d\d)_/.exec(url)?.[1] ?? "";
const officeOfUrl = (url: string) => /_(\d{6})\.xml$/.exec(url)?.[1] ?? "";
const issuedOf = (xml: string) => /<ReportDateTime>([^<]+)<\/ReportDateTime>/.exec(xml)?.[1] ?? null;
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (b: Uint8Array<ArrayBuffer>) => hex(await crypto.subtle.digest("SHA-256", b));

type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
// 一時的な失敗（5xx・429・接続の切れ）は、待ちを延ばしながら3回まで（retry.ts）。
const defaultFetch: Fetcher = retryingFetch(20_000);

const done = new WeakSet<Db>();
export function ensureWarningOutlookSchema(db: Db): Promise<void> {
  return doneOnce(done, db, async () => {
    for (const q of WARNING_OUTLOOK_SCHEMA) await db.prepare(q).run();
  });
}

/** 一覧の中の、残す電文（高知県の4種類）。 */
export const outlookWanted = (entries: readonly FeedEntry[]) =>
  entries.filter((e) => (OUTLOOK_KINDS as readonly string[]).includes(kindOf(e.url)) && officeOfUrl(e.url) === OUTLOOK_OFFICE);

/** 定時処理の1回：定時の一覧を読み、まだ残していない電文を R2 に置いて索引を書き、回の結果を残す。 */
export async function collectWarningOutlook(db: Db, bucket: Bucket | undefined, now = Date.now(), get: Fetcher = defaultFetch): Promise<{ added: number; leftOver: number; ok: boolean; feed: string }> {
  await ensureWarningOutlookSchema(db);
  const at = new Date(now).toISOString();
  const lastOk = await db.prepare("SELECT at FROM warning_outlook_fetch_log WHERE ok = 1 ORDER BY at DESC LIMIT 1").first<{ at: string }>();
  const owing = await db.prepare("SELECT left_over FROM warning_outlook_fetch_log ORDER BY at DESC LIMIT 1").first<{ left_over: number }>();
  const feed = !lastOk || now - Date.parse(lastOk.at) > SHORT_REACH_MS || (owing?.left_over ?? 0) > 0 ? OUTLOOK_FEED_LONG : OUTLOOK_FEED_SHORT;
  const log = (ok: boolean, entries: number, wanted: number, added: number, leftOver: number, error: string | null) =>
    db
      .prepare("INSERT OR REPLACE INTO warning_outlook_fetch_log (at, feed, ok, entries, wanted, added, left_over, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(at, feed === OUTLOOK_FEED_LONG ? "long" : "short", ok ? 1 : 0, entries, wanted, added, leftOver, error)
      .run();
  if (!bucket) {
    await log(false, 0, 0, 0, 0, "R2 (ARCHIVE) が無い");
    return { added: 0, leftOver: 0, ok: false, feed };
  }
  let entries: FeedEntry[];
  try {
    const r = await get(feed);
    if (!r.ok) throw new Error(`feed HTTP ${r.status}`);
    entries = feedEntries(await r.text());
    if (!entries.length) throw new Error("feed: no entries");
  } catch (e) {
    await log(false, 0, 0, 0, 0, String(e).slice(0, 300));
    return { added: 0, leftOver: 0, ok: false, feed };
  }
  const wanted = outlookWanted(entries);
  const fresh: FeedEntry[] = [];
  for (const e of wanted) if (!(await db.prepare("SELECT 1 FROM warning_outlook_telegrams WHERE id = ?").bind(telegramId(e.url)).first())) fresh.push(e);
  // 新しい物から：長い取り残しは、今日から過去へ取り戻す。
  fresh.sort((a, b) => (a.updated < b.updated ? 1 : -1));
  let added = 0;
  let failed: string | null = null;
  for (const e of fresh.slice(0, OUTLOOK_PER_RUN)) {
    const id = telegramId(e.url);
    try {
      const r = await get(e.url);
      if (!r.ok) throw new Error(`${id}: HTTP ${r.status}`);
      const xml = await r.text();
      // 電文でない頁（200 で返った間違いの頁 …）は残さない：失敗として、次の回にやり直す。
      if (!xml.includes("<Report")) throw new Error(`${id}: not a telegram`);
      const raw = new TextEncoder().encode(xml) as Uint8Array<ArrayBuffer>;
      const hash = await sha256(raw);
      const zipped = await gzip(raw);
      const issued = issuedOf(xml);
      const key = telegramKey(OUTLOOK_SOURCE, id, issued);
      await bucket.put(key, zipped, { httpMetadata: { contentType: "application/gzip" }, customMetadata: { sha256: hash, kind: kindOf(e.url), fetchedAt: at } });
      // 読み戻して、ほどいて、ハッシュが同じときだけ残したことにする（r2Archive.ts と同じ確かめ方）。
      const back = await bucket.get(key);
      if (!back) throw new Error(`${id}: R2 に置いた物が読めない`);
      const again = await gunzip(new Uint8Array(await back.arrayBuffer()) as Uint8Array<ArrayBuffer>);
      if ((await sha256(again)) !== hash) throw new Error(`${id}: R2 から読み戻した物のハッシュが違う`);
      await db
        .prepare("INSERT OR IGNORE INTO warning_outlook_telegrams (id, kind, office, url, issued_at, fetched_at, hash, xml_bytes, gz_bytes, r2_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(id, kindOf(e.url), officeOfUrl(e.url), e.url, issued, at, hash, raw.byteLength, zipped.byteLength, key)
        .run();
      added++;
    } catch (err) {
      failed = String(err).slice(0, 300);
    }
  }
  const leftOver = Math.max(0, fresh.length - OUTLOOK_PER_RUN);
  await log(!failed, entries.length, wanted.length, added, leftOver, failed);
  await db.prepare("DELETE FROM warning_outlook_fetch_log WHERE at < ?").bind(new Date(now - LOG_DAYS * 86_400_000).toISOString()).run();
  return { added, leftOver, ok: !failed, feed };
}

/** 見張り（/api/health）に出す数：残した通数と大きさ（種類ごと、直近30日）・最後にうまくいった回・24時間の失敗。 */
export async function warningOutlookHealth(db: Db, now = Date.now()) {
  await ensureWarningOutlookSchema(db);
  const since = new Date(now - 30 * 86_400_000).toISOString();
  const kinds = (
    await db
      .prepare("SELECT kind, COUNT(*) AS n, SUM(gz_bytes) AS gz, MAX(gz_bytes) AS gzMax, MAX(issued_at) AS latest FROM warning_outlook_telegrams WHERE fetched_at >= ? GROUP BY kind ORDER BY kind")
      .bind(since)
      .all<{ kind: string; n: number; gz: number; gzMax: number; latest: string | null }>()
  ).results;
  const lastOk = (await db.prepare("SELECT at FROM warning_outlook_fetch_log WHERE ok = 1 ORDER BY at DESC LIMIT 1").first<{ at: string }>())?.at ?? null;
  const failures = (await db.prepare("SELECT COUNT(*) AS n FROM warning_outlook_fetch_log WHERE ok = 0 AND at >= ?").bind(new Date(now - 86_400_000).toISOString()).first<{ n: number }>())?.n ?? 0;
  return { last30Days: kinds, lastOk, fetchFailuresLastDay: failures };
}
