// 警報・注意報の電文を残す (2026-11-17): JMA's warning telegrams for 高知県 (390000), kept as JMA issued
// them — 気象特別警報・警報・注意報 (VPWW53) and the new 気象警報・注意報（Ｒ０６） (VPWW55〜61: 大雨・
// 土砂・高潮・暴風・波浪・大雪・その他注意報). While both are issued both are kept; after VPWW53 ends
// (令和10年度, planned) the R06 ones go on alone. Not kept: the 時系列 (VPWP50, about 1 MB each) and
// VPWW54. Nothing from before (no import). The groundwork: research/warnings (#267). Since dt-5 (2026-12-15)
// also 指定河川洪水予報 (VXKO50〜52) and 水位周知河川の情報 (VXSU50〜59), kept the same way, not read.
// Since 2026-12-27 also 気象解説情報 (COMMENTARY: 全般・四国地方・高知県), kept the same way, not read.
//
// The same way as the forecast telegrams (forecastArchive.ts): the 随時 feed (extra) each run — the short
// one (about 10 hours), the long one (7 days) the first time, after a stretch it could not read, and while
// telegrams are owed. Each telegram is kept whole (its XML) with its id, kind, when JMA issued it (JST, as
// JMA writes it), when it was fetched (UTC), and its hash; it is read later (parser = 0: not read yet).
// A run's outcome is logged, a failed run as a gap.
//
// Warnings are not issued on a schedule, so there is no "should have come by now" watch (as for the
// forecasts): only failures to fetch are logged, and told in /api/health. A telegram that falls out of
// the long feed (7 days) is taken to be lost (whether JMA still serves it is to be checked). 出典：気象庁（防災情報XML）。

import type { Db } from "./accounts/types";
import { feedEntries, telegramId, type FeedEntry } from "./typhoonArchive";
import { doneOnce } from "./once";
import { retryingFetch } from "./retry";
import { sha256 } from "./r2Files";
import { issuedOf, kindOf, officeOfUrl } from "./telegramName";

export const WARNING_ARCHIVE_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS warning_telegrams (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    office TEXT NOT NULL,
    url TEXT NOT NULL,
    issued_at TEXT,
    fetched_at TEXT NOT NULL,
    hash TEXT NOT NULL,
    xml TEXT NOT NULL,
    parsed TEXT,
    parser INTEGER NOT NULL DEFAULT 0
  )`,
  "CREATE INDEX IF NOT EXISTS warning_telegrams_office ON warning_telegrams (office, kind, issued_at)",
  `CREATE TABLE IF NOT EXISTS warning_fetch_log (
    at TEXT PRIMARY KEY,
    feed TEXT NOT NULL,
    ok INTEGER NOT NULL,
    entries INTEGER NOT NULL,
    wanted INTEGER NOT NULL,
    added INTEGER NOT NULL,
    left_over INTEGER NOT NULL,
    error TEXT
  )`,
  // 見張り（dt-8）：高知地方気象台の洪水予報・水位周知河川なのに、末尾の番号が違って保存しなかった電文。
  // 1 通 1 回（長期の一覧には 7 日載るので、回ごとに数えると同じ 1 通を何度も数える）。400 日で消す。
  `CREATE TABLE IF NOT EXISTS warning_unkept (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    office TEXT NOT NULL,
    author TEXT NOT NULL,
    seen_at TEXT NOT NULL
  )`,
];

export const FEED_SHORT = "https://www.data.jma.go.jp/developer/xml/feed/extra.xml";
export const FEED_LONG = "https://www.data.jma.go.jp/developer/xml/feed/extra_l.xml";
/** The short feed reaches about 10 hours back (#267: 212 entries): after a gap longer than this, read the long one. */
const SHORT_REACH_MS = 8 * 3_600_000;
const LOG_DAYS = 400;
/** A run fetches at most this many telegrams (a scheduled run's subrequests are few); the rest wait for the next. */
const PER_RUN = 25;
/**
 * The kinds kept: VPWW53 and the R06 ones (VPWW55〜61); and the 随時 news of the same feed (2026-11-17,
 * research/keep-candidates): 竜巻注意情報 (VPHW50・51, now 「気象防災速報（竜巻注意）」), 記録的短時間大雨情報
 * (VPOA50) and 府県気象防災速報 (VPBS50, where VPOA50 and 顕著な大雨に関する情報 go). Each is small (about 20 KB)
 * and not kept by JMA for long. 土砂災害警戒情報 comes as VPWW56 (VXWW50 runs beside it for the change-over).
 */
export const WARNING_KINDS = [
  "VPWW53", "VPWW55", "VPWW56", "VPWW57", "VPWW58", "VPWW59", "VPWW60", "VPWW61", "VPHW50", "VPHW51", "VPOA50", "VPBS50",
  // 防災気象情報 Phase 1 (dt-5, 2026-12-15): 指定河川洪水予報 of 高知地方気象台 (JPMC) — 四万十川 VXKO50,
  // 仁淀川 VXKO51, 物部川 VXKO52 (気象庁の伝達演習のお知らせ, research/flood-forecast) — and the 水位周知河川
  // の情報 VXSU50〜59, put in ahead: JMA has not said when it starts. Kept only, not read yet.
  // A VXKO number is per prefecture (秋田 also has a VXKO51): with the office below, 高知's only.
  "VXKO50", "VXKO51", "VXKO52",
  "VXSU50", "VXSU51", "VXSU52", "VXSU53", "VXSU54", "VXSU55", "VXSU56", "VXSU57", "VXSU58", "VXSU59",
] as const;
/**
 * The offices kept: 高知県 only (2026-11-17). The VXKO ones come under the same number as the warnings of
 * the same prefecture (a 2024-07-25 feed: 秋田's VXKO and VPWW both 050000, 山形's both 060000); that
 * 高知's are 390000 too is still to be seen on the first one (dt-5).
 */
export const WARNING_OFFICES = ["390000"] as const;

/**
 * 気象解説情報（2026-12-27、予報士の視点を貯める）：大雪・大雨などのときに、なぜそうなるかと量の見込みを書いた、一般向けの
 * 公式の文。全般（気象庁）・四国地方（高松）・高知県の3つだけを、種類と番号の組で選ぶ。50番（VPZJ50 など）は同じ回の古い形なので
 * 取らない。保存だけで、画面・記事では読まない。
 */
export const COMMENTARY = ["VPZJ51_010000", "VPCJ51_370000", "VPFJ51_390000"] as const;
/** 種類を足した時刻。これより後に長い一覧（7日分）を一度も読めていなければ読む（足す前の7日分を落とさないため）。種類を足したら直す。 */
export const KINDS_ADDED_AT = "2026-12-27T01:00:00.000Z";

/** The kind in a telegram's file name: VPWW53, VXKO51 … (V and 3 letters, 2 digits; VP ones as before). */
export const isWanted = (url: string) =>
  ((WARNING_KINDS as readonly string[]).includes(kindOf(url)) && (WARNING_OFFICES as readonly string[]).includes(officeOfUrl(url))) ||
  (COMMENTARY as readonly string[]).includes(`${kindOf(url)}_${officeOfUrl(url)}`);

/** 高知地方気象台が出す、洪水予報・水位周知河川の種類（VXKO50〜52・VXSU50〜59）。 */
const KOCHI_RIVER_KINDS: readonly string[] = WARNING_KINDS.filter((k) => k.startsWith("VX"));
/**
 * 見張り（dt-8）：一覧で、高知地方気象台が出した洪水予報・水位周知河川の電文なのに、末尾の番号が
 * WARNING_OFFICES に無くて保存しないものの id。末尾の 390000 は推した番号（dt-5）なので、外れたら黙って
 * 保存されない。それに気づくため。保存の仕方（isWanted）は変えない。
 * 発表した所は entry の author の name で見る。洪水予報は河川事務所との共同発表で、name は
 * 「湯沢河川国道事務所 秋田地方気象台」の形（2024-07-25 の随時の長期一覧の写し）なので、
 * 「高知地方気象台」を含むかで見る。feedEntries（typhoonArchive.ts）は author を読まないので、ここで読む。
 */
export function kochiUnkept(atom: string): string[] {
  return [...new Set(kochiUnkeptEntries(atom).map((e) => e.id))];
}
type Unkept = { id: string; kind: string; office: string; author: string };
function kochiUnkeptEntries(atom: string): Unkept[] {
  const found: Unkept[] = [];
  for (const m of atom.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const url = /<link[^>]*href="([^"]+)"/.exec(m[1])?.[1] ?? "";
    const author = /<author>\s*<name>([^<]*)<\/name>/.exec(m[1])?.[1] ?? "";
    if (author.includes("高知地方気象台") && KOCHI_RIVER_KINDS.includes(kindOf(url)) && !isWanted(url))
      found.push({ id: telegramId(url), kind: kindOf(url), office: officeOfUrl(url), author });
  }
  return found;
}
/** 数えたものを 1 通 1 回残す。失敗しても電文の保存は止めない（見張りの書き込みで保存を悪くしない）。 */
async function noteUnkept(db: Db, atom: string, at: string, now: number): Promise<void> {
  try {
    for (const u of kochiUnkeptEntries(atom))
      await db.prepare("INSERT OR IGNORE INTO warning_unkept (id, kind, office, author, seen_at) VALUES (?, ?, ?, ?, ?)").bind(u.id, u.kind, u.office, u.author, at).run();
    await db.prepare("DELETE FROM warning_unkept WHERE seen_at < ?").bind(new Date(now - LOG_DAYS * 86_400_000).toISOString()).run();
  } catch (e) {
    console.error("weather-note: warning unkept", e);
  }
}

type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
// 一時的な失敗（5xx・429・接続の切れ）は、待ちを延ばしながら3回まで（retry.ts）。
const defaultFetch: Fetcher = retryingFetch(20_000);

const done = new WeakSet<Db>(); // 済んだ印だけを共有する（once.ts）
export function ensureWarningSchema(db: Db): Promise<void> {
  return doneOnce(done, db, async () => {
    for (const q of WARNING_ARCHIVE_SCHEMA) await db.prepare(q).run();
  });
}

/** One scheduled run: read the 随時 feed, keep 高知県's new warning telegrams, log the run. */
export async function collectWarnings(db: Db, now = Date.now(), get: Fetcher = defaultFetch): Promise<{ added: number; leftOver: number; ok: boolean; feed: string }> {
  await ensureWarningSchema(db);
  const at = new Date(now).toISOString();
  const lastOk = await db.prepare("SELECT at FROM warning_fetch_log WHERE ok = 1 ORDER BY at DESC LIMIT 1").first<{ at: string }>();
  // A run that left telegrams for the next keeps to the long feed until it has them all.
  const owing = await db.prepare("SELECT left_over FROM warning_fetch_log ORDER BY at DESC LIMIT 1").first<{ left_over: number }>();
  const reread = at >= KINDS_ADDED_AT && !(await db.prepare("SELECT 1 FROM warning_fetch_log WHERE ok = 1 AND feed = 'long' AND at >= ? LIMIT 1").bind(KINDS_ADDED_AT).first());
  const feed = !lastOk || reread || now - Date.parse(lastOk.at) > SHORT_REACH_MS || (owing?.left_over ?? 0) > 0 ? FEED_LONG : FEED_SHORT;
  const log = (ok: boolean, entries: number, wanted: number, added: number, leftOver: number, error: string | null) =>
    db
      .prepare("INSERT OR REPLACE INTO warning_fetch_log (at, feed, ok, entries, wanted, added, left_over, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(at, feed === FEED_LONG ? "long" : "short", ok ? 1 : 0, entries, wanted, added, leftOver, error)
      .run();
  let entries: FeedEntry[];
  let atom: string;
  try {
    const r = await get(feed);
    if (!r.ok) throw new Error(`feed HTTP ${r.status}`);
    atom = await r.text();
    entries = feedEntries(atom);
    if (!entries.length) throw new Error("feed: no entries");
  } catch (e) {
    await log(false, 0, 0, 0, 0, String(e).slice(0, 300));
    return { added: 0, leftOver: 0, ok: false, feed };
  }
  // The same telegram can be listed more than once (the feed is updated in place): once each.
  const wanted = [...new Map(entries.filter((e) => isWanted(e.url)).map((e) => [telegramId(e.url), e])).values()];
  const fresh: FeedEntry[] = [];
  for (const e of wanted) if (!(await db.prepare("SELECT 1 FROM warning_telegrams WHERE id = ?").bind(telegramId(e.url)).first())) fresh.push(e);
  // The oldest first: a telegram near the end of the long feed's reach is the one that cannot wait.
  fresh.sort((a, b) => (a.updated < b.updated ? -1 : 1));
  let added = 0;
  let failed: string | null = null;
  for (const e of fresh.slice(0, PER_RUN)) {
    const id = telegramId(e.url);
    try {
      const r = await get(e.url);
      if (!r.ok) throw new Error(`${id}: HTTP ${r.status}`);
      const xml = await r.text();
      if (!xml.includes("<Report")) throw new Error(`${id}: not a telegram`);
      await db
        .prepare("INSERT OR IGNORE INTO warning_telegrams (id, kind, office, url, issued_at, fetched_at, hash, xml) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(id, kindOf(e.url), officeOfUrl(e.url), e.url, issuedOf(xml), at, await sha256(xml), xml)
        .run();
      added++;
    } catch (err) {
      failed = String(err).slice(0, 300);
    }
  }
  // 見張り（dt-8）：同じ回の一覧から、高知の洪水予報なのに保存しないものを数える。電文を取ったあとに置き、
  // 保存の書き込みの順と PER_RUN（取りに行く数）は今のまま。一覧を読むだけで、数えた電文は取りに行かない。
  await noteUnkept(db, atom, at, now);
  const leftOver = Math.max(0, fresh.length - PER_RUN);
  await log(!failed, entries.length, wanted.length, added, leftOver, failed);
  await db.prepare("DELETE FROM warning_fetch_log WHERE at < ?").bind(new Date(now - LOG_DAYS * 86_400_000).toISOString()).run();
  return { added, leftOver, ok: !failed, feed };
}
