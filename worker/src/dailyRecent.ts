// 今月の日ごとの値（12/23 渡辺さん「札を決める場所は Worker」の最初の段）：高知の今月・昨日・今日ここまでの値を D1 に残す。
//
// 日ごとの記録の表（dailyHistory.ts の daily_history）に入るのは終わった月だけで、Worker には今月の日の値が無かった。
// ここでは残すだけ。画面・API・札の決め方はまだ読まない。
// - 前の日まで：今月の点検（dailyGaps.ts の checkOpenMonth）が1日1回読むページの行（provider JMA）。気象庁への取得は増えない。
// - 昨日と今日ここまで：アメダスの10分ごとの観測から、画面の速報と同じ aggregateRecentDay で作った行（provider JMA-recent）。
//   毎正時の観測が読めたとき（amedasArrival.ts の記録）に1回だけ作り直す。0時の観測が入るまでの昨日の最高・最低は、品質 partial
//   （shared/closing.ts：最高は下限、最低は上限）のまま残る。
// - 同じ日の2つの行は、混ぜずに両方残す。どちらの値を採るか（ページが上、無い項目は速報で埋める）は画面の決まり
//   （src/data/authority.ts）で、読む側を作る段でそれを使う。ここで別の決まりを作らない。
// - 今日の降水量・日照は、24時間そろうまで null（aggregateRecentDay の決まり）。「無い」ではなく「まだ」。1時間ごとの行を hours に残すので、
//   今日ここまでの量はそこから出せる。
// 出典：気象庁（過去の気象データ検索 日ごとの値、アメダス）。
import { addDays } from "../../shared/dates";
import { STATION_PLACES } from "../../shared/stationPlaces";
import type { TenDay } from "../../shared/facts";
import type { WeatherRow } from "../../shared/types";
import type { Db } from "./accounts/types";
import { aggregateRecentDay, type PointData, tenDayOf } from "./amedas";
import { amedasKey, amedasUrl } from "./amedasArchive";
import { hourFile } from "./amedasArrival";
import { migrate } from "./migrate";
import { doneOnce } from "./once";
import type { Bucket } from "./r2Archive";
import { retryingFetch } from "./retry";
import { gunzip } from "./r2Files";

export const DAILY_RECENT_SCHEMA = [
  // observed_to：速報の行に使った、いちばん新しい観測の時刻（ページの行は NULL）。
  `CREATE TABLE IF NOT EXISTS daily_recent (
    station TEXT NOT NULL,
    date TEXT NOT NULL,
    provider TEXT NOT NULL,
    temp REAL,
    max REAL,
    min REAL,
    rain REAL,
    sun REAL,
    row TEXT NOT NULL,
    hours TEXT,
    observed_to TEXT,
    fetched_at TEXT NOT NULL,
    PRIMARY KEY (station, date, provider)
  )`,
];

/** これより古い日の行は消す（終わった月は daily_history にある）。 */
const KEEP_DAYS = 120;
/** 0時の観測がまだ入っていない昨日を、作り直しに行く時刻の終わり（観測の届きを見る3時間と同じ）。 */
const CLOSING_HOURS = 3;
/** 3時間のファイルの、10分ごとの観測の数。 */
const BLOCK_TIMES = 18;

type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
const defaultFetch: Fetcher = retryingFetch(20_000);

const done = new WeakSet<Db>();
export function ensureDailyRecentSchema(db: Db): Promise<void> {
  return doneOnce(done, db, async () => {
    for (const q of DAILY_RECENT_SCHEMA) await db.prepare(q).run();
    // 版1（12/29 いつもと違う時間に出た日の札）：速報の行の、10 分ごとの気温と、日の最高・最低の出た時刻（shared/facts.ts の TenDay の JSON）。前からある行とページの行は NULL。
    await migrate(db, "daily_recent", [["ALTER TABLE daily_recent ADD COLUMN ten TEXT"]]);
  });
}

const put = (db: Db, station: string, row: WeatherRow, at: string, hours: WeatherRow[] | null, observedTo: string | null, ten: TenDay | null) =>
  db
    .prepare("INSERT OR REPLACE INTO daily_recent (station, date, provider, temp, max, min, rain, sun, row, hours, observed_to, fetched_at, ten) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(station, row.date, row.provider, row.temp ?? null, row.max ?? null, row.min ?? null, row.rain ?? null, row.sun ?? null, JSON.stringify(row), hours && JSON.stringify(hours), observedTo, at, ten && JSON.stringify(ten));

/** 今月のページの行（前の日まで）を残す。 */
export async function savePageDays(db: Db, station: string, rows: readonly WeatherRow[], at: string): Promise<void> {
  if (!rows.length) return;
  await ensureDailyRecentSchema(db);
  await db.batch(rows.map((row) => put(db, station, row, at, null, null, null)));
}

/** ファイルの中の鍵（日本時間の YYYYMMDDhhmmss）の時刻。 */
const keyTime = (k: string) => new Date(`${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}T${k.slice(8, 10)}:${k.slice(10, 12)}:00+09:00`).toISOString();

/** 3時間のファイル1つ。R2 に全部の時刻がそろった控えがあればそれを、無ければ気象庁から。まだ出ていない（404）ときは空。 */
async function readBlock(bucket: Bucket | null, get: Fetcher, point: string, day: string, block: number): Promise<PointData> {
  const kept = await bucket?.get(amedasKey(point, day, block));
  if (kept) {
    const data = JSON.parse(new TextDecoder().decode(await gunzip(new Uint8Array(await kept.arrayBuffer())))) as PointData;
    if (Object.keys(data).length >= BLOCK_TIMES) return data;
  }
  const url = amedasUrl(point, day, block);
  const r = await get(url);
  if (r.ok) return JSON.parse(await r.text()) as PointData;
  if (r.status === 404) return {};
  throw new Error(`${url.split("/").slice(-2).join("/")}: HTTP ${r.status}`);
}

/**
 * 新しい正時の観測が読めていたら、今日ここまでと、まだ締まっていない昨日の行を作り直す。読めていなければ（多くの回）何も取らない。
 * 途中で取得に失敗したら何も書かず、次の回にやり直す。
 */
export async function saveRecentDays(db: Db, bucket: Bucket | null, now = Date.now(), get: Fetcher = defaultFetch): Promise<{ saved: string[] }> {
  await ensureDailyRecentSchema(db);
  const at = new Date(now).toISOString();
  const saved: string[] = [];
  for (const [station, { amedas: point }] of Object.entries(STATION_PLACES)) {
    const seen = (await db.prepare("SELECT MAX(obs_at) AS t FROM amedas_arrival WHERE point = ? AND first_seen_at IS NOT NULL").bind(point).first<{ t: string | null }>())?.t;
    if (!seen) continue;
    const have = (await db.prepare("SELECT MAX(observed_to) AS t FROM daily_recent WHERE station = ?").bind(station).first<{ t: string | null }>())?.t;
    if (have && have >= seen) continue;

    const { day: today, key } = hourFile(Date.parse(seen));
    const hour = +key.slice(8, 10);
    const yesterday = addDays(today, -1);
    const blocks = new Map<string, Promise<PointData>>();
    const block = (day: string, h: number) => {
      const id = `${day}_${h}`;
      if (!blocks.has(id)) blocks.set(id, readBlock(bucket, get, point, day, h));
      return blocks.get(id)!;
    };
    const build = async (day: string, files: [string, number][]) => {
      const data: PointData = Object.assign({}, ...(await Promise.all(files.map(([d, h]) => block(d, h)))));
      const { daily, hourly } = aggregateRecentDay(data, day);
      // その日の観測（次の日の 0:00 まで）のうち、いちばん新しい時刻。次の日のファイルの 0:10 からは、この行に使っていない。
      const end = `${addDays(day, 1).replaceAll("-", "")}000000`;
      const last = Object.keys(data).filter((k) => k <= end).sort().at(-1);
      return last ? put(db, station, daily, at, hourly, keyTime(last), tenDayOf(data, day)) : null;
    };
    const upTo = (day: string, h: number) => [0, 3, 6, 9, 12, 15, 18, 21].filter((b) => b <= h).map((b): [string, number] => [day, b]);

    const writes = [];
    // 昨日：まだ無い・日付が変わってから読んでいない・0時の観測がまだ入っていないか、途中の観測が欠けている（3時まで）とき。
    const old = await db.prepare("SELECT row, fetched_at FROM daily_recent WHERE station = ? AND date = ? AND provider = 'JMA-recent'").bind(station, yesterday).first<{ row: string; fetched_at: string }>();
    const quality = old ? (JSON.parse(old.row) as WeatherRow).quality : null;
    const closed = quality != null && Object.values(quality).every((q) => q === "normal");
    if (!old || old.fetched_at < keyTime(`${today.replaceAll("-", "")}000000`) || (!closed && hour <= CLOSING_HOURS)) {
      const w = await build(yesterday, [...upTo(yesterday, 23), [today, 0]]);
      if (w) writes.push(w), saved.push(yesterday);
    }
    // 今日：0時の観測は昨日の24時なので、1時から。
    if (hour >= 1) {
      const w = await build(today, upTo(today, hour));
      if (w) writes.push(w), saved.push(today);
    }
    if (writes.length) await db.batch(writes);
    await db.prepare("DELETE FROM daily_recent WHERE station = ? AND date < ?").bind(station, addDays(today, -KEEP_DAYS)).run();
  }
  return { saved };
}
