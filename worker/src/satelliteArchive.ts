// ひまわりの雲の画像の保存（2026-12-27 渡辺さん「30分ごと・6枚」。rd-35）。画面には出さない。何を・いつ・どの範囲で残すかは shared/satellite.ts。
//   使い道：前の日の振り返り（記事）で雲の様子を確かめる材料と、空の写真・空色の計算の答え合わせ。写真とは、撮影の時刻（valid_at）で後から結べる。
//
// 気象庁の頁の一覧は36時間分だが、画像はその先も4日ほど残る（shared/satellite.ts）。一覧は読まず、残すはずの時刻を自分で数えて取りに行く：
//   止まっていた間の分も、残っているうちは次の回から埋まる。間もなく消える時刻を先に、あとは新しい順に。
// 1つのタイルが1行（satellite_saved）。取れなかった時刻は satellite_missed に、最初と最後に試した時刻・回数・わけを残し、間をあけて試し直す
//   （後で取れたら recovered_at を付ける。行は消さない）。画像が無い時刻（404）と、つながらない・壊れているを error で分ける。
// 出典：気象庁ホームページ「気象衛星ひまわり」。
import { jstOfRadarTime } from "../../shared/radar";
import { SAT_TILES, satName, type SatProduct, type SatSlot, satSlots, satTileUrl } from "../../shared/satellite";
import type { Db } from "./accounts/types";
import { doneOnce } from "./once";
import type { Bucket } from "./r2Archive";
import { isJpeg, sha256 } from "./r2Files";
import { retryingFetch } from "./retry";

export const SATELLITE_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS satellite_saved (
    key TEXT PRIMARY KEY,
    product TEXT NOT NULL,
    valid_at TEXT NOT NULL,
    z INTEGER NOT NULL,
    x INTEGER NOT NULL,
    y INTEGER NOT NULL,
    bytes INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    fetched_at TEXT NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS satellite_saved_valid ON satellite_saved (valid_at, product)",
  `CREATE TABLE IF NOT EXISTS satellite_missed (
    product TEXT NOT NULL,
    valid_at TEXT NOT NULL,
    first_at TEXT NOT NULL,
    last_at TEXT NOT NULL,
    tries INTEGER NOT NULL,
    error TEXT NOT NULL,
    recovered_at TEXT,
    PRIMARY KEY (product, valid_at)
  )`,
  `CREATE TABLE IF NOT EXISTS satellite_fetch_log (
    at TEXT PRIMARY KEY,
    ok INTEGER NOT NULL,
    saved INTEGER NOT NULL,
    waiting INTEGER NOT NULL,
    error TEXT
  )`,
];
const done = new WeakSet<Db>(); // 済んだ印だけを共有する（once.ts）
export const ensureSatelliteSchema = (db: Db): Promise<void> =>
  doneOnce(done, db, async () => {
    for (const q of SATELLITE_SCHEMA) await db.prepare(q).run();
  });

const MIN = 60_000;
const H = 60 * MIN;
/** 撮影から、取りに行くまで（2026-12-27 の実物は、撮影の時刻の3〜4分後に置かれていた）。 */
const READY_MS = 10 * MIN;
/** さかのぼって取りに行く長さ（画像が残っている間）。 */
export const SAT_REACH_MS = 96 * H;
/** 間もなく消える時刻（残りがこれより短い）は、古い順に先に取る。 */
const RESCUE_MS = 12 * H;
/** 1回の起動で取る枚数（いちばん多い時刻は赤外と色つきで12枚）。 */
export const SAT_PER_RUN = 12;
/** 取れなかった時刻を次に試すまで（回数を重ねるほど延ばす）。間もなく消える時刻は30分ごと：
 *  延ばしたままだと、94時間めに6時間待ちに入り、最後に試す前に期限（96時間）を越える（独立レビュー R1、12/27）。 */
const againMs = (tries: number, soon: boolean) => (soon ? 30 * MIN : Math.min(tries * 30 * MIN, 6 * H));
/** 途中の時刻の欠けを、知らせるまで（それまでは自動の取り直しを待つ）。 */
const HOLE_MS = 24 * H;
const LOG_DAYS = 400;

const jst = (ms: number) => jstOfRadarTime(satName(ms));
export const satKey = (s: SatSlot, z: number, x: number, y: number) => `satellite/${s.product}/${jst(s.ms).slice(0, 7)}/${satName(s.ms)}/${z}/${x}/${y}.jpg`;

/** 終わりの印（FF D9）まであり、大きさが 256×256 の JPEG か。途中で切れた返事を「残した」と数えない（取り直せるのは4日ほど）。
 *  12/22〜12/27 の実物 2,028枚は、どれもこの形だった。 */
export function isWholeTile(b: Uint8Array): boolean {
  if (b[b.length - 2] !== 0xff || b[b.length - 1] !== 0xd9) return false;
  for (let i = 2; i + 8 < b.length && b[i] === 0xff; ) {
    const mark = b[i + 1];
    if (mark >= 0xc0 && mark <= 0xc2) return ((b[i + 5] << 8) | b[i + 6]) === 256 && ((b[i + 7] << 8) | b[i + 8]) === 256;
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return false;
}

type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; arrayBuffer(): Promise<ArrayBuffer> }>;

/** from からあとの、時刻と種類ごとの残っている枚数。 */
async function countOf(db: Db, from: number): Promise<(s: SatSlot) => number> {
  const { results } = await db
    .prepare("SELECT product, valid_at, COUNT(*) AS n FROM satellite_saved WHERE valid_at >= ? GROUP BY product, valid_at")
    .bind(jst(from))
    .all<{ product: string; valid_at: string; n: number }>();
  const m = new Map(results.map((r) => [`${r.product} ${r.valid_at}`, r.n]));
  return (s) => m.get(`${s.product} ${jst(s.ms)}`) ?? 0;
}

/** 定時処理（5分ごと）：まだそろっていない時刻を、1回に SAT_PER_RUN 枚まで。取りに行く物が無い回は何も記録しない。 */
export async function saveSatellite(db: Db, bucket: Bucket, now = Date.now(), get: Fetcher = retryingFetch(20_000), limit = SAT_PER_RUN): Promise<{ saved: number; waiting: number; ok: boolean } | null> {
  await ensureSatelliteSchema(db);
  const from = now - SAT_REACH_MS;
  const count = await countOf(db, from);
  const tried = new Map(
    (await db.prepare("SELECT product, valid_at, last_at, tries FROM satellite_missed WHERE recovered_at IS NULL AND valid_at >= ?").bind(jst(from)).all<{ product: string; valid_at: string; last_at: string; tries: number }>()).results.map((r) => [
      `${r.product} ${r.valid_at}`,
      r,
    ]),
  );
  const left = satSlots(from, now - READY_MS).filter((s) => count(s) < SAT_TILES.length);
  const isSoon = (s: SatSlot) => s.ms < from + RESCUE_MS;
  const due = left.filter((s) => {
    const t = tried.get(`${s.product} ${jst(s.ms)}`);
    return !t || now - Date.parse(t.last_at) >= againMs(t.tries, isSoon(s)) - MIN; // 起動の時刻のずれで1回分遅れないための余り
  });
  if (!due.length) return null;
  const todo = [...due.filter(isSoon), ...due.filter((s) => !isSoon(s)).reverse()];

  const at = new Date(now).toISOString();
  const has = new Set((await db.prepare("SELECT key FROM satellite_saved WHERE valid_at >= ?").bind(jst(from)).all<{ key: string }>()).results.map((r) => r.key));
  let saved = 0;
  let asked = 0;
  let error: string | null = null;
  for (const s of todo) {
    if (asked >= limit) break;
    const rest = SAT_TILES.filter((t) => !has.has(satKey(s, t.z, t.x, t.y)));
    // 試し直すたびに、始める枚を1つずらす：いつも同じ1枚で止まると、その後ろの取れる枚まで取れないまま消える。
    const skip = (tried.get(`${s.product} ${jst(s.ms)}`)?.tries ?? 0) % Math.max(rest.length, 1);
    const want = [...rest.slice(skip), ...rest.slice(0, skip)];
    let failed: string | null = null;
    for (const t of want.slice(0, limit - asked)) {
      asked++;
      try {
        const url = satTileUrl(s.ms, s.product, t.z, t.x, t.y);
        const r = await get(url);
        if (!r.ok) throw new Error(r.status === 404 ? "画像が無い（HTTP 404）" : `HTTP ${r.status}`);
        const body = new Uint8Array(await r.arrayBuffer());
        if (!isJpeg(body)) throw new Error("JPEG ではない返事");
        if (!isWholeTile(body)) throw new Error("画像が途中で切れているか、256×256 ではない");
        const key = satKey(s, t.z, t.x, t.y);
        await bucket.put(key, body, { httpMetadata: { contentType: "image/jpeg" }, customMetadata: { source: url, valid: jst(s.ms) } });
        await db
          .prepare("INSERT OR REPLACE INTO satellite_saved (key, product, valid_at, z, x, y, bytes, sha256, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(key, s.product, jst(s.ms), t.z, t.x, t.y, body.length, await sha256(body), at)
          .run();
        has.add(key);
        saved++;
      } catch (e) {
        // その時刻の残りの枚は次に回す（無い時刻に6回尋ねない）。
        failed = `${t.x}/${t.y}: ${String(e instanceof Error ? e.message : e).slice(0, 200)}`;
        error = `${s.product} ${jst(s.ms)} ${failed}`;
        break;
      }
    }
    if (failed)
      await db
        .prepare(
          `INSERT INTO satellite_missed (product, valid_at, first_at, last_at, tries, error) VALUES (?, ?, ?, ?, 1, ?)
           ON CONFLICT (product, valid_at) DO UPDATE SET last_at = excluded.last_at, tries = tries + 1, error = excluded.error, recovered_at = NULL`,
        )
        .bind(s.product, jst(s.ms), at, at, failed)
        .run();
    else if (tried.has(`${s.product} ${jst(s.ms)}`) && SAT_TILES.every((t) => has.has(satKey(s, t.z, t.x, t.y))))
      await db.prepare("UPDATE satellite_missed SET recovered_at = ? WHERE product = ? AND valid_at = ?").bind(at, s.product, jst(s.ms)).run();
  }
  const waiting = left.reduce((n, s) => n + SAT_TILES.filter((t) => !has.has(satKey(s, t.z, t.x, t.y))).length, 0);
  await db.prepare("INSERT OR REPLACE INTO satellite_fetch_log (at, ok, saved, waiting, error) VALUES (?, ?, ?, ?, ?)").bind(at, error ? 0 : 1, saved, waiting, error).run();
  await db.prepare("DELETE FROM satellite_fetch_log WHERE at < ?").bind(new Date(now - LOG_DAYS * 24 * H).toISOString()).run();
  return { saved, waiting, ok: !error };
}

const NAMES: Record<SatProduct, string> = { ir: "赤外", color: "色つき" };
const PRODUCTS = Object.keys(NAMES) as SatProduct[];

/** 見張り（health.ts）：種類ごとの、そろった最後の時刻のあとで、残すはずなのにまだ無い最初の時刻（遅れていなければ null）。
 *  一度も試していなければ何も返さない（判断しない）。貯め始める前の時刻（さかのぼって埋めている分）は数えない。 */
export async function satelliteLateAt(db: Db, now: number): Promise<{ satelliteLateAt?: Record<SatProduct, string | null> }> {
  await ensureSatelliteSchema(db);
  const first = await db.prepare("SELECT MIN(at) AS at FROM satellite_fetch_log").first<{ at: string | null }>();
  if (!first?.at) return {};
  const out = {} as Record<SatProduct, string | null>;
  for (const p of PRODUCTS) {
    const last = await db
      .prepare("SELECT valid_at FROM satellite_saved WHERE product = ? GROUP BY valid_at HAVING COUNT(*) >= ? ORDER BY valid_at DESC LIMIT 1")
      .bind(p, SAT_TILES.length)
      .first<{ valid_at: string }>();
    const next = satSlots(Math.max(last ? Date.parse(last.valid_at) + 1 : 0, Date.parse(first.at)), now - READY_MS).find((s) => s.product === p);
    out[p] = next ? jst(next.ms) : null;
  }
  return { satelliteLateAt: out };
}

/** 見張り（health.ts）：そろった最後の時刻より前に残っている、1日たっても埋まらない欠け（取り直せる4日の間だけ）。
 *  satelliteLateAt は最後の時刻のあとしか見ないので、途中の欠けはここで数える（独立レビュー R1、12/27）。
 *  貯め始める前の時刻は、一度試して取れなかった物だけ。none は「画像が無い（404）」の数。無ければ何も返さない。 */
export async function satelliteHoles(db: Db, now: number): Promise<{ satelliteHoles?: { n: number; none: number; from: string } }> {
  await ensureSatelliteSchema(db);
  const first = await db.prepare("SELECT MIN(at) AS at FROM satellite_fetch_log").first<{ at: string | null }>();
  if (!first?.at) return {};
  const reach = now - SAT_REACH_MS;
  const count = await countOf(db, reach);
  const missed = new Map(
    (await db.prepare("SELECT product, valid_at, error FROM satellite_missed WHERE recovered_at IS NULL AND valid_at >= ?").bind(jst(reach)).all<{ product: string; valid_at: string; error: string }>()).results.map((r) => [`${r.product} ${r.valid_at}`, r.error]),
  );
  const slots = satSlots(reach, now - READY_MS);
  const lastFull = new Map<SatProduct, number>();
  for (const s of slots) if (count(s) >= SAT_TILES.length) lastFull.set(s.product, s.ms);
  const errorOf = (s: SatSlot) => missed.get(`${s.product} ${jst(s.ms)}`);
  const holes = slots.filter(
    (s) => s.ms <= now - HOLE_MS && s.ms < (lastFull.get(s.product) ?? 0) && count(s) < SAT_TILES.length && (s.ms >= Date.parse(first.at!) || errorOf(s) != null),
  );
  if (!holes.length) return {};
  return { satelliteHoles: { n: holes.length, none: holes.filter((s) => errorOf(s)?.includes("404")).length, from: jst(holes[0].ms) } };
}

/** 毎朝の点検（dailyDigest.ts）：1時間前までの24時間に残すはずの時刻のうち、そろっていないもの（日本時間）。保存を始める前なら空。 */
export async function satelliteGaps(db: Db, now: number): Promise<{ name: string; expected: number; missing: string[] }[]> {
  const to = now - H;
  const from = to - 24 * H + 1;
  if (!(await db.prepare("SELECT 1 AS x FROM satellite_saved LIMIT 1").first())) return [];
  const count = await countOf(db, from);
  return PRODUCTS.map((p) => {
    const slots = satSlots(from, to).filter((s) => s.product === p);
    return { name: NAMES[p], expected: slots.length, missing: slots.filter((s) => count(s) < SAT_TILES.length).map((s) => jst(s.ms)) };
  });
}
