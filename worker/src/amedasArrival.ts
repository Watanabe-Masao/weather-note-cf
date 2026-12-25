// 毎正時の観測が、気象庁の地点の JSON に初めて出た時刻を残す（2026-12-18、X1 の観測待ち、research/x1-remaining）。
//
// 今日の 1〜T 時の最高は、n 時の観測を n 時 + ARRIVE_WITHIN_MS（今は 1 時間、src/data/x1/values.ts）まで「まだ」として
// 待つ。この 1 時間を実測で決めるための記録。30 日ほど貯めて、20・30・40・60 分の候補を比べる（決めるのは渡辺さん）。
//
// 地点のファイルは約 2 日後に書き直され、その Last-Modified は最初に出た時刻ではない（12/17 の調べ）。保存の記録
// （amedas_saved.fetched_at）も処理の基準時刻で、届いた時刻ではない。なのでここでは、5 分ごとの定時処理で、
// まだ見ていない正時があるときだけ地点のファイルを読み、その正時の気温が読めたか（アプリと同じ、値があって
// 品質の印が 0）を、読んだときの実際の時刻で残す。
//   first_seen_at：初めて読めたときの時刻。届いた時刻はこれより前（間の 5 分ほどのどこか）。
//   last_missed_at：その前に読みに行って、まだ無かった最後の時刻。届いた時刻はこれより後。
// 正時から WATCH_MS たっても読めなければ、それ以上は見ない（first_seen_at が空のまま残る＝それだけ遅れた標本）。
// 出典：気象庁ホームページ（アメダス）。画面には出さない。

import { STATION_PLACES } from "../../shared/stationPlaces";
import type { Db } from "./accounts/types";
import { amedasUrl } from "./amedasArchive";
import { doneOnce } from "./once";
import { retryingFetch } from "./retry";

export const AMEDAS_ARRIVAL_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS amedas_arrival (
    point TEXT NOT NULL,
    obs_at TEXT NOT NULL,
    first_seen_at TEXT,
    last_missed_at TEXT,
    checks INTEGER NOT NULL,
    PRIMARY KEY (point, obs_at)
  )`,
];

/** 正時からこの時間までは、読めるまで見に行く（今の待ち 1 時間の 3 倍）。 */
export const WATCH_MS = 3 * 3_600_000;
/** これより古い行は消す（30 日の計測に余裕を持たせて）。 */
const KEEP_DAYS = 120;
const H = 3_600_000;

type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
const defaultFetch: Fetcher = retryingFetch(20_000);

const done = new WeakSet<Db>();
function ensureSchema(db: Db): Promise<void> {
  return doneOnce(done, db, async () => {
    for (const q of AMEDAS_ARRIVAL_SCHEMA) await db.prepare(q).run();
  });
}

/** 見る地点：高知の気温の地点（予報の気温の地点と同じアメダス）。 */
export const arrivalPoints = () => [...new Set(Object.values(STATION_PLACES).map((p) => p.amedas))];

/** 日本時間の正時（UTC の時刻）から、地点のファイルの日・始まりの時と、ファイルの中の鍵。 */
export function hourFile(obsAt: number): { day: string; block: number; key: string } {
  const j = new Date(obsAt + 9 * H);
  const day = j.toISOString().slice(0, 10);
  const hour = j.getUTCHours();
  return { day, block: Math.floor(hour / 3) * 3, key: `${day.replaceAll("-", "")}${String(hour).padStart(2, "0")}0000` };
}

/** アプリと同じ読み方（worker/src/amedas.ts value）：気温の値があって、品質の印が 0。 */
const readable = (row: unknown) => {
  const t = (row as { temp?: unknown } | undefined)?.temp;
  return Array.isArray(t) && t[1] === 0 && Number.isFinite(t[0]);
};

/**
 * WATCH_MS 以内の正時のうち、まだ読めていないものを見に行く。読めた正時が無い回（多くの回）は、何も取らない。
 * clock は読んだときの実際の時刻（定時処理の基準時刻ではない）。
 */
export async function recordArrival(db: Db, now = Date.now(), get: Fetcher = defaultFetch, clock: () => number = Date.now): Promise<{ checked: number; seen: number }> {
  await ensureSchema(db);
  const last = Math.floor(now / H) * H;
  const hours: number[] = [];
  for (let t = last; t > now - WATCH_MS; t -= H) hours.push(t);
  let checked = 0;
  let seen = 0;
  for (const point of arrivalPoints()) {
    const rows = (
      await db
        .prepare("SELECT obs_at FROM amedas_arrival WHERE point = ? AND first_seen_at IS NOT NULL AND obs_at >= ?")
        .bind(point, new Date(hours.at(-1)!).toISOString())
        .all<{ obs_at: string }>()
    ).results;
    const have = new Set(rows.map((r) => r.obs_at));
    const todo = hours.filter((t) => !have.has(new Date(t).toISOString()));
    // 同じファイルの正時は 1 回の取得で見る。
    const files = new Map<string, number[]>();
    for (const t of todo) {
      const f = hourFile(t);
      const url = amedasUrl(point, f.day, f.block);
      files.set(url, [...(files.get(url) ?? []), t]);
    }
    for (const [url, ts] of files) {
      const r = await get(url);
      const at = new Date(clock()).toISOString();
      let data: Record<string, unknown> = {};
      if (r.ok) data = JSON.parse(await r.text()) as Record<string, unknown>;
      else if (r.status !== 404) throw new Error(`${url.split("/").slice(-2).join("/")}: HTTP ${r.status}`);
      for (const t of ts) {
        checked++;
        const ok = readable(data[hourFile(t).key]);
        if (ok) seen++;
        await db
          .prepare(
            `INSERT INTO amedas_arrival (point, obs_at, first_seen_at, last_missed_at, checks) VALUES (?, ?, ?, ?, 1)
             ON CONFLICT (point, obs_at) DO UPDATE SET
               first_seen_at = COALESCE(first_seen_at, excluded.first_seen_at),
               last_missed_at = COALESCE(excluded.last_missed_at, last_missed_at),
               checks = checks + 1`,
          )
          .bind(point, new Date(t).toISOString(), ok ? at : null, ok ? null : at)
          .run();
      }
    }
  }
  await db.prepare("DELETE FROM amedas_arrival WHERE obs_at < ?").bind(new Date(now - KEEP_DAYS * 86_400_000).toISOString()).run();
  return { checked, seen };
}
