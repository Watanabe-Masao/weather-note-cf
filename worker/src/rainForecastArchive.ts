// 今後の雨（降水短時間予報）の予測の保存（12/16 設計（案）「比べるための予報の保存」の案 A、12/17 07:11 渡辺さん「よろしくお願いします」。
// 段3 中の決まり③：今しか取れないデータの保存。画面には出さない）。
// 2027-02 末の中間の判定で、高知の同じ時刻について気象庁・Open-Meteo・今後の雨の当たり具合を比べる材料。
// 何を：毎正時（JST の 0 分）の発表について、高知のタイル 1 枚（shared/radar.ts RADAR_PLACE の真ん中、ズーム 8）を、1〜15 時間先の
// 1 時間ごとに、気象庁が出したままの PNG で R2 へ（radar-fc/rasrf/<発表の JST の月>/<発表>/<member>/<先の時刻>/<z>/<x>/<y>.png）。
// 色から値を読むのは比べるときにあと（読み方の決まりはあとで直せる）。実況・解析は radarArchive.ts が残す（ここは予測だけ。表も分ける）。
// いつまで：2027-03 末まで（KEEP_UNTIL。延ばすかはそのときに決める）。1 回の起動で 1 一覧 ＋ RAIN_FC_PER_RUN 枚
// （無料枠の外への問い合わせは 1 回の起動で 50 まで、ほかの段と分け合う。radarArchive.ts の RADAR_PER_RUN と同じ考え方）。
// 一覧にまだ載っている古い発表を先に（間もなく消えるので）。取れなかった枚は、一覧に載っているうちの次の起動で取る。
// 出典：気象庁ホームページ「今後の雨」。

import { jstOfRadarTime, RADAR_PLACE, RASRF_LIST_URL, rasrfTileUrl, tileOf, type RadarListItem } from "../../shared/radar";
import type { Db } from "./accounts";
import { doneOnce } from "./once";
import type { Bucket } from "./r2Archive";
import { retryingFetch } from "./retry";

export const RAIN_FC_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS rain_forecast_saved (
    key TEXT PRIMARY KEY,
    base_at TEXT NOT NULL,
    valid_at TEXT NOT NULL,
    lead_h INTEGER NOT NULL,
    member TEXT NOT NULL,
    z INTEGER NOT NULL,
    x INTEGER NOT NULL,
    y INTEGER NOT NULL,
    bytes INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    fetched_at TEXT NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS rain_forecast_saved_valid ON rain_forecast_saved (valid_at)",
  `CREATE TABLE IF NOT EXISTS rain_forecast_fetch_log (
    at TEXT PRIMARY KEY,
    ok INTEGER NOT NULL,
    saved INTEGER NOT NULL,
    waiting INTEGER NOT NULL,
    error TEXT
  )`,
];

/** 1 回の起動で取る枚数（30 分ごとの起動 2 回で、1 つの発表の 15 枚に足りる）。 */
export const RAIN_FC_PER_RUN = 8;
/** 1〜15 時間先（今後の雨の予測の範囲）。 */
export const RAIN_FC_LEADS = 15;
/** 残すのはこの時刻の前の発表まで（2027-03 末。12/16 設計（案）の決めてほしいこと 2 の勧め）。 */
export const RAIN_FC_KEEP_UNTIL = Date.parse("2027-04-01T00:00:00+09:00");
const LOG_DAYS = 400;
const H = 3_600_000;

type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; arrayBuffer(): Promise<ArrayBuffer>; text(): Promise<string> }>;
const defaultFetch: Fetcher = retryingFetch(20_000);

const done = new WeakSet<Db>();
export function ensureRainForecastSchema(db: Db): Promise<void> {
  return doneOnce(done, db, async () => {
    for (const q of RAIN_FC_SCHEMA) await db.prepare(q).run();
  });
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const msOf = (utc: string) => Date.parse(jstOfRadarTime(utc));

export const rainForecastKey = (base: string, member: string, valid: string, z: number, x: number, y: number) =>
  `radar-fc/rasrf/${jstOfRadarTime(base).slice(0, 7)}/${base}/${member}/${valid}/${z}/${x}/${y}.png`;

/** 高知のタイル 1 枚（3×3 の真ん中）。 */
export function rainForecastTile(place = RADAR_PLACE): { z: number; x: number; y: number } {
  return { z: place.z, ...tileOf(place.lat, place.lon, place.z) };
}

/** 一覧から残す予測：毎正時の発表、1〜15 時間先のちょうどの時刻、2027-03 末までの発表。古い発表を先に、先の時刻の順。 */
export function rainForecastPicks(list: RadarListItem[]): { base: string; valid: string; member: string; lead: number }[] {
  const out = new Map<string, { base: string; valid: string; member: string; lead: number }>();
  for (const i of list) {
    if (!/^\d{10}0000$/.test(i.basetime) || !/^\d{14}$/.test(i.validtime) || i.validtime <= i.basetime) continue;
    if (i.elements && !i.elements.includes("rasrf")) continue;
    if (msOf(i.basetime) >= RAIN_FC_KEEP_UNTIL) continue;
    const lead = (msOf(i.validtime) - msOf(i.basetime)) / H;
    if (!Number.isInteger(lead) || lead < 1 || lead > RAIN_FC_LEADS) continue;
    const member = i.member ?? "none";
    out.set(`${i.basetime}/${member}/${i.validtime}`, { base: i.basetime, valid: i.validtime, member, lead });
  }
  return [...out.values()].sort((a, b) => (a.base === b.base ? a.lead - b.lead : a.base < b.base ? -1 : 1));
}

/** まだ残していない予測の枚を、古い発表から limit 枚まで残す。2027-03 末を過ぎたら何もしない（記録も足さない）。 */
export async function saveRainForecast(db: Db, bucket: Bucket, now = Date.now(), get: Fetcher = defaultFetch, limit = RAIN_FC_PER_RUN): Promise<{ saved: number; waiting: number; ok: boolean }> {
  if (now >= RAIN_FC_KEEP_UNTIL + RAIN_FC_LEADS * H) return { saved: 0, waiting: 0, ok: true };
  await ensureRainForecastSchema(db);
  const at = new Date(now).toISOString();
  let error: string | null = null;
  let picks: ReturnType<typeof rainForecastPicks> = [];
  try {
    const r = await get(RASRF_LIST_URL);
    if (!r.ok) throw new Error(`rasrf list ${r.status}`);
    picks = rainForecastPicks(JSON.parse(await r.text()) as RadarListItem[]);
  } catch (e) {
    error = String(e instanceof Error ? e.message : e).slice(0, 300);
  }
  const t = rainForecastTile();
  const want = picks.map((p) => ({ ...p, key: rainForecastKey(p.base, p.member, p.valid, t.z, t.x, t.y) }));
  const have = new Set(
    want.length
      ? (
          await db
            .prepare("SELECT key FROM rain_forecast_saved WHERE key IN (SELECT value FROM json_each(?))")
            .bind(JSON.stringify(want.map((w) => w.key)))
            .all<{ key: string }>()
        ).results.map((r) => r.key)
      : [],
  );
  const left = want.filter((w) => !have.has(w.key));
  let saved = 0;
  for (const w of left.slice(0, limit)) {
    const name = `rasrf ${w.base}→${w.valid}`;
    try {
      const url = rasrfTileUrl(w.base, w.member, w.valid, t.z, t.x, t.y);
      const r = await get(url);
      if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
      const body = new Uint8Array(await r.arrayBuffer());
      if (body.length < 50 || body[0] !== 0x89 || body[1] !== 0x50) throw new Error(`${name}: not a PNG`);
      await bucket.put(w.key, body, { httpMetadata: { contentType: "image/png" }, customMetadata: { source: url, base: jstOfRadarTime(w.base), valid: jstOfRadarTime(w.valid) } });
      await db
        .prepare("INSERT OR REPLACE INTO rain_forecast_saved (key, base_at, valid_at, lead_h, member, z, x, y, bytes, sha256, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(w.key, jstOfRadarTime(w.base), jstOfRadarTime(w.valid), w.lead, w.member, t.z, t.x, t.y, body.length, hex(await crypto.subtle.digest("SHA-256", body)), at)
        .run();
      saved++;
    } catch (e) {
      error = String(e instanceof Error ? e.message : e).slice(0, 300);
    }
  }
  const waiting = Math.max(0, left.length - saved);
  await db.prepare("INSERT OR REPLACE INTO rain_forecast_fetch_log (at, ok, saved, waiting, error) VALUES (?, ?, ?, ?, ?)").bind(at, error ? 0 : 1, saved, waiting, error).run();
  await db.prepare("DELETE FROM rain_forecast_fetch_log WHERE at < ?").bind(new Date(now - LOG_DAYS * 86_400_000).toISOString()).run();
  return { saved, waiting, ok: !error };
}
