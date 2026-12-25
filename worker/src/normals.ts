// 平年値を取って残す（2026-11-30）：気象庁の「平年値（日ごとの値）」を、地点ごと・月ごとに1ページずつ（shared/normals.ts）。
//
// 平年値は10年に1度作り直される固定の値（いまは 1991〜2020年）。観測所の移設などで一部が更新されることがあるので、
// 半年に1度取り直す。1回の起動で取るのは3か月分まで（30分ごとの起動で、初回は2時間ほどでそろう）。
// 原文（HTML）は R2 に gzip で残す（normals/<地点>/<月>.html.gz）：読み方（NORMALS_PARSER）を直したら読み直せるように。
// D1 には読んだ値（normals_daily）と、取りに行った記録（normals_fetch_log）。読めなかった月は入れず、記録に理由を書く。
// 出典：気象庁（過去の気象データ検索 平年値）。
import { type DayNormal, NORMALS_PARSER, type NormalsResponse, normalsUrl, parseNormalsPage } from "../../shared/normals";
import { STATION_PLACES } from "../../shared/stationPlaces";
import type { Station } from "../../shared/types";
import type { Db } from "./accounts/types";
import { doneOnce } from "./once";
import type { Bucket } from "./r2Archive";
import { retryingFetch } from "./retry";
import { gzip } from "./r2Files";

export const NORMALS_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS normals_daily (
    station TEXT NOT NULL,
    md TEXT NOT NULL,
    rain REAL,
    temp REAL,
    max REAL,
    min REAL,
    sun REAL,
    period TEXT,
    parser INTEGER NOT NULL,
    fetched_at TEXT NOT NULL,
    PRIMARY KEY (station, md)
  )`,
  `CREATE TABLE IF NOT EXISTS normals_fetch_log (
    at TEXT NOT NULL,
    station TEXT NOT NULL,
    month INTEGER NOT NULL,
    ok INTEGER NOT NULL,
    rows INTEGER NOT NULL,
    error TEXT,
    PRIMARY KEY (at, station, month)
  )`,
];

/** 取り直すまでの長さ（半年）。 */
const REFRESH_MS = 180 * 86_400_000;
/** 失敗した月を、次に試すまでの長さ。 */
const RETRY_MS = 6 * 3_600_000;
/** 1回の起動で取る月の数。 */
const PER_RUN = 3;

type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
const defaultFetch: Fetcher = retryingFetch(20_000);

const done = new WeakSet<Db>(); // 済んだ印だけを共有する（once.ts）
export function ensureNormalsSchema(db: Db): Promise<void> {
  return doneOnce(done, db, async () => {
    for (const q of NORMALS_SCHEMA) await db.prepare(q).run();
  });
}

export const normalsKey = (station: string, month: number) => `normals/${station}/${String(month).padStart(2, "0")}.html.gz`;

/** 1回の起動：まだ無い月・古くなった月を、3か月分まで取る。 */
export async function collectNormals(db: Db, bucket: Bucket | null, stations: readonly Station[], now = Date.now(), get: Fetcher = defaultFetch): Promise<{ fetched: number; failed: number; left: number }> {
  await ensureNormalsSchema(db);
  const at = new Date(now).toISOString();
  const want: { s: Station; month: number }[] = [];
  for (const s of stations) {
    if (!STATION_PLACES[s.blockNo]) continue; // 表にない地点は取りに行かない
    const have = await db.prepare("SELECT substr(md, 1, 2) AS m, MIN(fetched_at) AS t, MIN(parser) AS p FROM normals_daily WHERE station = ? GROUP BY m").bind(s.blockNo).all<{ m: string; t: string; p: number }>();
    const tried = await db.prepare("SELECT month, MAX(at) AS t FROM normals_fetch_log WHERE station = ? AND ok = 0 GROUP BY month").bind(s.blockNo).all<{ month: number; t: string }>();
    for (let month = 1; month <= 12; month++) {
      const h = have.results.find((r) => +r.m === month);
      if (h && h.p === NORMALS_PARSER && now - Date.parse(h.t) < REFRESH_MS) continue;
      const f = tried.results.find((r) => r.month === month);
      if (f && now - Date.parse(f.t) < RETRY_MS) continue;
      want.push({ s, month });
    }
  }
  let fetched = 0;
  let failed = 0;
  for (const { s, month } of want.slice(0, PER_RUN)) {
    const log = (ok: boolean, rows: number, error: string | null) =>
      db.prepare("INSERT OR REPLACE INTO normals_fetch_log (at, station, month, ok, rows, error) VALUES (?, ?, ?, ?, ?, ?)").bind(at, s.blockNo, month, ok ? 1 : 0, rows, error).run();
    try {
      const r = await get(normalsUrl(s, month));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const html = await r.text();
      const read = parseNormalsPage(html, month);
      if (bucket) await bucket.put(normalsKey(s.blockNo, month), await gzip(new Uint8Array(new TextEncoder().encode(html))), { httpMetadata: { contentType: "application/gzip" }, customMetadata: { fetchedAt: at, url: normalsUrl(s, month) } });
      if (read.problems.length || !read.days.length) throw new Error(read.problems.join("／") || "0日");
      for (const d of read.days)
        await db
          .prepare("INSERT OR REPLACE INTO normals_daily (station, md, rain, temp, max, min, sun, period, parser, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(s.blockNo, d.md, d.rain, d.temp, d.max, d.min, d.sun, read.period, NORMALS_PARSER, at)
          .run();
      await log(true, read.days.length, null);
      fetched++;
    } catch (e) {
      await log(false, 0, String(e instanceof Error ? e.message : e).slice(0, 300));
      failed++;
    }
  }
  return { fetched, failed, left: Math.max(0, want.length - PER_RUN) };
}

/** 画面へ：その地点の日ごとの平年値（366日）。1日も無ければ supported: false。 */
export async function normalsOf(db: Db, station: string): Promise<NormalsResponse> {
  await ensureNormalsSchema(db);
  const r = await db.prepare("SELECT md, rain, temp, max, min, sun, period FROM normals_daily WHERE station = ? ORDER BY md").bind(station).all<DayNormal & { period: string | null }>();
  if (!r.results.length) return { v: 1, station, supported: false };
  return { v: 1, station, supported: true, period: r.results.find((x) => x.period)?.period ?? null, days: r.results.map(({ md, rain, temp, max, min, sun }) => ({ md, rain, temp, max, min, sun })) };
}
