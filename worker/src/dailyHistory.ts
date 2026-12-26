// 日ごとの記録の表（道B「年の並び」の土台、12/11 渡辺さん B）：気象庁の過去の表（日別）を、地点ごと・月ごとに 1978 年から D1 に残す。
//
// 画面はふだん、見る範囲の月だけを /api/daily で取りに行く（端末の中とエッジに残る）。年の並びのように何十年もの同じ季節を一度に
// 見る画面のために、サーバーに日ごとの値の表を 1 つ持つ。どの端末も 1 回で取れ、気象庁へは決まった少ない回数だけ取りに行く。
// - 取るのは、月の最後の日が「確定まで待つ日数」（shared/fixed.ts の FIXED_AFTER_DAYS）より前の月だけ。今の月は画面の道で足りる。
// - 1 回の起動で取るのは PER_RUN か月まで（30 分ごとの起動で、高知の 1978 年からは 2 日ほどでそろう）。気象庁に負担をかけない。
// - 取る順：今の季節の月（例：冬なら 12・1・2 月）を新しい年から先に、そのあと残りを新しい月から。年の並びがいちばん早く使えるように。
// - 1 か月の日がそろわないページは入れず、記録に理由を書く。失敗した月は 6 時間あけ、まだ試していない月のあとに回す（詰まらない）。確定していない月（資料不足の印など）も入れ、fixed に印。確定していない月は
//   RECHECK_MS たったら取り直す。
// - 原文（HTML）は R2 に gzip で残す（daily/<地点>/<年月>.html.gz）。読み方を直したら読み直せるように。
// - 気象庁の直し（shared/corrections.ts の台帳）は、ここではまだ当てない（記録して保留。台帳の月は画面の道で取り直される）。
// 出典：気象庁（過去の気象データ検索 日ごとの値）。
import { isUnreadable, OBS_GAP_FIELDS, type ObsGapField } from "../../shared/availability";
import { addDays, daysOfMonth } from "../../shared/dates";
import { FIXED_AFTER_DAYS, isFixedMonth } from "../../shared/fixed";
import { type HistoryDay, INS_BIT, type SeasonHistoryResponse, type SeasonStart, seasonMonths } from "../../shared/seasonHistory";
import type { Station, WeatherRow } from "../../shared/types";
import type { Db } from "./accounts/types";
import { parseTable, tableUrl } from "./jma-tables";
import { migrate } from "./migrate";
import { doneOnce } from "./once";
import type { Bucket } from "./r2Archive";
import { retryingFetch } from "./retry";
import { gzip } from "./r2Files";

export const DAILY_HISTORY_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS daily_history (
    station TEXT NOT NULL,
    date TEXT NOT NULL,
    temp REAL,
    max REAL,
    min REAL,
    rain REAL,
    sun REAL,
    row TEXT NOT NULL,
    fixed INTEGER NOT NULL,
    parser INTEGER NOT NULL,
    fetched_at TEXT NOT NULL,
    PRIMARY KEY (station, date)
  )`,
  `CREATE TABLE IF NOT EXISTS daily_history_fetch_log (
    at TEXT NOT NULL,
    station TEXT NOT NULL,
    month TEXT NOT NULL,
    ok INTEGER NOT NULL,
    rows INTEGER NOT NULL,
    fixed INTEGER NOT NULL,
    error TEXT,
    PRIMARY KEY (at, station, month)
  )`,
];

/** 読み方の版（parseTable を直して読み直すときに上げる）。2（12/22）：「--)」を値なしでなく 0（準正常）と読む。 */
export const DAILY_HISTORY_PARSER = 2;
/** 年の並びのいちばん古い年（日ごとの値は 1977-01 からあるが、1977 年は移転で日付が 2 つあるので使わない：research/station-history）。 */
export const HISTORY_FIRST_MONTH = "1978-01";
/** 1 回の起動で取る月の数。 */
const PER_RUN = 6;
/** 失敗した月を、次に試すまでの長さ。 */
const RETRY_MS = 6 * 3_600_000;
/** 確定していない月を取り直すまでの長さ。 */
const RECHECK_MS = 7 * 86_400_000;
/** 今は高知だけ（ほかの地点は、見たときに埋める形を次の段で作る）。 */
export const HISTORY_STATIONS = ["47893"] as const;

export type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
export const defaultFetch: Fetcher = retryingFetch(25_000);

const done = new WeakSet<Db>();
export function ensureDailyHistorySchema(db: Db): Promise<void> {
  return doneOnce(done, db, async () => {
    for (const q of DAILY_HISTORY_SCHEMA) await db.prepare(q).run();
    // 版1（12/22 日ごとの観測の欠けの見張り 段3）：入れた月の「読めない」日の数（項目 → 日数の JSON。無ければ NULL）。
    // 毎時の見張りが、全部の行を読まずに拾えるようにする（dailyGaps.ts の dailyGapWatch）。
    // 版2（同 段4）：今月の点検（dailyGaps.ts の checkOpenMonth）の記録だけに入る。点検の結果の JSON（取れなかったときは {}）。
    await migrate(db, "daily_history", [["ALTER TABLE daily_history_fetch_log ADD COLUMN unreadable TEXT"], ["ALTER TABLE daily_history_fetch_log ADD COLUMN month_check TEXT"]]);
  });
}

export const dailyHistoryKey = (station: string, month: string) => `daily/${station}/${month}.html.gz`;

const pad = (n: number) => String(n).padStart(2, "0");

/** 項目ごとの「読めない」日の数（1日も無ければ null）。 */
export type UnreadableDays = Partial<Record<ObsGapField, number>>;
export function unreadableDays(rows: readonly WeatherRow[]): UnreadableDays | null {
  const out: UnreadableDays = {};
  for (const f of OBS_GAP_FIELDS) {
    const n = rows.filter((r) => isUnreadable(r, f)).length;
    if (n) out[f] = n;
  }
  return Object.keys(out).length ? out : null;
}

/** 取ってよい月の並び（古い順）：HISTORY_FIRST_MONTH から、最後の日が確定まで待つ日数より前の月まで。 */
export function historyMonths(today: string): string[] {
  const last = addDays(today, -FIXED_AFTER_DAYS);
  const out: string[] = [];
  let y = +HISTORY_FIRST_MONTH.slice(0, 4);
  let m = +HISTORY_FIRST_MONTH.slice(5, 7);
  for (;;) {
    const month = `${y}-${pad(m)}`;
    const days = daysOfMonth(month);
    if (days[days.length - 1] > last) break;
    out.push(month);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

/** 表にまだ入れない最初の月（historyMonths の次の月。月の初めの2日間は、まだ前の月）。 */
export function openMonth(today: string): string {
  const months = historyMonths(today);
  return addDays(daysOfMonth(months[months.length - 1]).at(-1)!, 1).slice(0, 7);
}

/** 取る順：今の季節の月を新しい年から先に、そのあと残りを新しい月から。 */
export function historyOrder(months: readonly string[], today: string): string[] {
  const m = +today.slice(5, 7);
  const start = m === 12 || m <= 2 ? 12 : m <= 5 ? 3 : m <= 8 ? 6 : 9;
  const season = new Set(start === 12 ? [12, 1, 2] : [start, start + 1, start + 2]);
  const desc = [...months].reverse();
  return [...desc.filter((x) => season.has(+x.slice(5, 7))), ...desc.filter((x) => !season.has(+x.slice(5, 7)))];
}

/** 1 回の起動：まだ無い月・失敗して時間のたった月・確定していなくて時間のたった月を、PER_RUN か月まで取る。 */
export async function collectDailyHistory(
  db: Db,
  bucket: Bucket | null,
  stations: readonly Station[],
  now = Date.now(),
  get: Fetcher = defaultFetch,
): Promise<{ fetched: number; failed: number; left: number }> {
  await ensureDailyHistorySchema(db);
  const at = new Date(now).toISOString();
  const today = at.slice(0, 10);
  const want: { s: Station; month: string }[] = [];
  const again: { s: Station; month: string }[] = []; // 前に失敗した月は、まだ試していない月のあとに
  for (const s of stations) {
    if (!(HISTORY_STATIONS as readonly string[]).includes(s.blockNo)) continue;
    const have = await db
      .prepare("SELECT substr(date, 1, 7) AS m, COUNT(*) AS n, MIN(fixed) AS f, MIN(parser) AS p, MIN(fetched_at) AS t FROM daily_history WHERE station = ? GROUP BY m")
      .bind(s.blockNo)
      .all<{ m: string; n: number; f: number; p: number; t: string }>();
    const got = new Map(have.results.map((r) => [r.m, r]));
    const tried = await db.prepare("SELECT month, MAX(at) AS t FROM daily_history_fetch_log WHERE station = ? AND ok = 0 AND month_check IS NULL GROUP BY month").bind(s.blockNo).all<{ month: string; t: string }>();
    const failedAt = new Map(tried.results.map((r) => [r.month, r.t]));
    for (const month of historyOrder(historyMonths(today), today)) {
      const h = got.get(month);
      // 日の足りない月（1日ずつ入れる途中で止まった）は、入っている日が確定でも取り直す。
      if (h && h.n === daysOfMonth(month).length && h.p === DAILY_HISTORY_PARSER && (h.f === 1 || now - Date.parse(h.t) < RECHECK_MS)) continue;
      const f = failedAt.get(month);
      if (f && now - Date.parse(f) < RETRY_MS) continue;
      (f ? again : want).push({ s, month });
    }
  }
  want.push(...again);
  let fetched = 0;
  let failed = 0;
  for (const { s, month } of want.slice(0, PER_RUN)) {
    const log = (ok: boolean, rows: number, fixed: boolean, error: string | null, unreadable: UnreadableDays | null = null) =>
      db
        .prepare("INSERT OR REPLACE INTO daily_history_fetch_log (at, station, month, ok, rows, fixed, error, unreadable) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(at, s.blockNo, month, ok ? 1 : 0, rows, fixed ? 1 : 0, error, unreadable && JSON.stringify(unreadable))
        .run();
    try {
      const [y, m] = month.split("-").map(Number);
      const url = tableUrl(s, y, m);
      const r = await get(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const html = await r.text();
      if (bucket) await bucket.put(dailyHistoryKey(s.blockNo, month), await gzip(new Uint8Array(new TextEncoder().encode(html))), { httpMetadata: { contentType: "application/gzip" }, customMetadata: { fetchedAt: at, url } });
      const rows: WeatherRow[] = parseTable(html).map((row) => ({ ...row, date: `${month}-${pad(row.n)}`, type: "actual" as const, provider: "JMA" }));
      const dates = new Set(rows.map((x) => x.date));
      const days = daysOfMonth(month);
      if (rows.length !== days.length || !days.every((d) => dates.has(d))) throw new Error(`日がそろわない（${rows.length}/${days.length}）`);
      const fixed = isFixedMonth(month, rows, today);
      for (const row of rows)
        await db
          .prepare("INSERT OR REPLACE INTO daily_history (station, date, temp, max, min, rain, sun, row, fixed, parser, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(s.blockNo, row.date, row.temp ?? null, row.max ?? null, row.min ?? null, row.rain ?? null, row.sun ?? null, JSON.stringify(row), fixed ? 1 : 0, DAILY_HISTORY_PARSER, at)
          .run();
      await log(true, rows.length, fixed, null, unreadableDays(rows));
      fetched++;
    } catch (e) {
      await log(false, 0, false, String(e instanceof Error ? e.message : e).slice(0, 300));
      failed++;
    }
  }
  return { fetched, failed, left: Math.max(0, want.length - PER_RUN) };
}

/** 画面へ：ある季節の各年の日ごとの値（入っている日だけ。withRain なら降水量も）。表に 1 日も無ければ supported: false。 */
export async function seasonHistoryOf(db: Db, station: string, start: SeasonStart, withRain = false): Promise<SeasonHistoryResponse> {
  await ensureDailyHistorySchema(db);
  const months = seasonMonths(start).map(pad);
  const r = await db
    .prepare(`SELECT date, max, min, temp, rain, row FROM daily_history WHERE station = ? AND substr(date, 6, 2) IN (${months.map(() => "?").join(", ")}) ORDER BY date`)
    .bind(station, ...months)
    .all<{ date: string; max: number | null; min: number | null; temp: number | null; rain: number | null; row: string }>();
  if (!r.results.length) return { v: 1, station, start, supported: false };
  const byYear = new Map<number, HistoryDay[]>();
  for (const x of r.results) {
    const y = +x.date.slice(0, 4);
    const m = +x.date.slice(5, 7);
    const year = start === 12 && m <= 2 ? y - 1 : y;
    let q: Record<string, string> = {};
    try {
      q = (JSON.parse(x.row) as WeatherRow).quality ?? {};
    } catch {
      q = {};
    }
    const ins = (q.max === "insufficient" ? INS_BIT.max : 0) | (q.min === "insufficient" ? INS_BIT.min : 0) | (q.temp === "insufficient" ? INS_BIT.temp : 0) | (withRain && q.rain === "insufficient" ? INS_BIT.rain : 0);
    const list = byYear.get(year) ?? [];
    const day: HistoryDay = [x.date.slice(5), x.max, x.min, x.temp, ins];
    if (withRain) day.push(x.rain);
    list.push(day);
    byYear.set(year, list);
  }
  return { v: 1, station, start, supported: true, years: [...byYear.entries()].sort((a, b) => a[0] - b[0]).map(([year, days]) => ({ year, days })) };
}
