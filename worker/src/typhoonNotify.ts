// 台風の目安の通知 (#220): a person's station, read against JMA's typhoon telegrams (typhoonArchive.ts,
// gathered every 5 minutes), tells them at most twice a typhoon for each station:
//   warning — a new announcement first puts the station inside the 暴風警戒域 ahead;
//   gale    — an analysis first finds the station inside the 強風域 (or the 暴風域).
// What is found is kept at once with its station (typhoon_notify_found); it is sent only inside the person's hours
// (通知の時間帯) and waits there otherwise. When the hours come, a warning no longer forecast and a
// gale entry more than 12 hours old are dropped (kept with devices = -1), not sent late.
// Weather Note's own reading (「目安」): never worded as JMA's warnings.

import { clockOf, stationIdOf } from "../../shared/facts";
import { keptText } from "../../shared/stated";
import type { Announcement } from "../../shared/typhoonMap";
import type { XmlTelegram } from "../../shared/typhoonXml";
import type { Db } from "./accounts/types";
import { sendToUser } from "./deliver";
import { jst } from "./notify";
import { typhoonDue, typhoonNotice, typhoonSeen } from "./notices/person";
import { sendPush } from "./webpush";

export const TYPHOON_NOTIFY_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS typhoon_notify_settings (
    user_id TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL DEFAULT 0,
    station TEXT,
    hours_from TEXT NOT NULL,
    hours_to TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS typhoon_notify_log (
    user_id TEXT NOT NULL,
    number TEXT NOT NULL,
    kind TEXT NOT NULL,
    found_at INTEGER NOT NULL,
    detail TEXT NOT NULL,
    sent_at INTEGER,
    devices INTEGER,
    PRIMARY KEY (user_id, number, kind)
  )`,
  // 見つけた知らせは地点ごとに持つ（2026-12-24）：地点を変えると、前の地点で見つけた分が新しい地点の名前で届き、新しい地点の分が届かなかった。
  // 前の表（typhoon_notify_log）は地点を持たないので、1 回だけ写して（TYPHOON_NOTIFY_MIGRATIONS）、もう読み書きしない。
  `CREATE TABLE IF NOT EXISTS typhoon_notify_found (
    user_id TEXT NOT NULL,
    number TEXT NOT NULL,
    kind TEXT NOT NULL,
    station TEXT NOT NULL,
    found_at INTEGER NOT NULL,
    detail TEXT NOT NULL,
    sent_at INTEGER,
    devices INTEGER,
    PRIMARY KEY (user_id, number, kind, station)
  )`,
];
export const TYPHOON_NOTIFY_MIGRATIONS = [
  // v1：前の表の分を、その人のいまの地点の物として写す（前の作りが送るときと同じ見なし方）。
  [
    "INSERT OR IGNORE INTO typhoon_notify_found (user_id, number, kind, station, found_at, detail, sent_at, devices) SELECT l.user_id, l.number, l.kind, s.station, l.found_at, l.detail, l.sent_at, l.devices FROM typhoon_notify_log l JOIN typhoon_notify_settings s ON s.user_id = l.user_id WHERE s.station IS NOT NULL",
  ],
];

const H = 3_600_000;
/** A typhoon is followed while it has a telegram this recent. */
const ACTIVE_MS = 36 * H;
export const DEFAULT_HOURS = { from: "07:00", to: "22:00" };

export interface TyphoonNotifySettings {
  enabled: boolean;
  station: string | null;
  /** 通知の時間帯 (Japan time): sent from `from` until `to`; `to` before `from` runs past midnight. */
  from: string;
  to: string;
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
/** 地点の表にある番号か。 */
const known = (blockNo: string) => stationIdOf(blockNo) != null;

export function checkTyphoonSettings(raw: Record<string, unknown>): TyphoonNotifySettings {
  const station = typeof raw.station === "string" && known(raw.station) ? raw.station : null;
  const ok = typeof raw.enabled === "boolean" && typeof raw.from === "string" && TIME_RE.test(raw.from) && typeof raw.to === "string" && TIME_RE.test(raw.to) && raw.from !== raw.to;
  if (!ok) throw new Error("台風の通知の設定が正しくありません。");
  if (raw.enabled && !station) throw new Error("観測地点が分かりません。");
  return { enabled: raw.enabled as boolean, station, from: raw.from as string, to: raw.to as string };
}

export async function typhoonSettingsOf(db: Db, userId: string): Promise<TyphoonNotifySettings> {
  const r = await db
    .prepare("SELECT enabled, station, hours_from, hours_to FROM typhoon_notify_settings WHERE user_id = ?")
    .bind(userId)
    .first<{ enabled: number; station: string | null; hours_from: string; hours_to: string }>();
  return r ? { enabled: r.enabled === 1, station: r.station, from: r.hours_from, to: r.hours_to } : { enabled: false, station: null, ...DEFAULT_HOURS };
}

export async function saveTyphoonSettings(db: Db, userId: string, s: TyphoonNotifySettings, now: number) {
  await db
    .prepare(
      "INSERT INTO typhoon_notify_settings (user_id, enabled, station, hours_from, hours_to, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET enabled = excluded.enabled, station = excluded.station, hours_from = excluded.hours_from, hours_to = excluded.hours_to, updated_at = excluded.updated_at",
    )
    .bind(userId, s.enabled ? 1 : 0, s.station, s.from, s.to, now)
    .run();
}

/** Inside 通知の時間帯 at `now` (Japan time). */
export function inHours(s: Pick<TyphoonNotifySettings, "from" | "to">, now: number): boolean {
  const m = jst(now).minutes;
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const a = min(s.from);
  const b = min(s.to);
  return a < b ? m >= a && m < b : m >= a || m < b;
}

async function latestAnnouncements(db: Db, now: number): Promise<Map<string, Announcement>> {
  const since = new Date(now - ACTIVE_MS + 9 * H).toISOString().slice(0, 19);
  const rows = (
    await db
      .prepare(
        "SELECT number, parsed FROM typhoon_telegrams t WHERE parsed IS NOT NULL AND number IS NOT NULL AND issued_at >= ? AND issued_at = (SELECT MAX(issued_at) FROM typhoon_telegrams u WHERE u.number = t.number AND u.parsed IS NOT NULL)",
      )
      .bind(since)
      .all<{ number: string; parsed: string }>()
  ).results;
  return new Map(rows.map((r) => [r.number, JSON.parse(r.parsed) as XmlTelegram]));
}

/** The scheduled run: finds what is new for each person, then sends what waits inside their hours. Returns how many devices got one. */
export async function runTyphoonNotify(db: Db, now = Date.now(), send = sendPush): Promise<number> {
  const people = (
    await db
      .prepare(
        "SELECT s.user_id, s.station, s.hours_from, s.hours_to FROM typhoon_notify_settings s JOIN users u ON u.id = s.user_id WHERE s.enabled = 1 AND s.station IS NOT NULL AND u.disabled_at IS NULL",
      )
      .all<{ user_id: string; station: string; hours_from: string; hours_to: string }>()
  ).results;
  if (!people.length) return 0;
  const latest = await latestAnnouncements(db, now);
  const at = clockOf(now);
  let sent = 0;
  const failed: unknown[] = [];
  for (const p of people) {
    const station = stationIdOf(p.station);
    if (!station) continue;
    for (const [number, a] of latest)
      for (const seen of typhoonSeen(a, station, at))
        await db
          .prepare("INSERT OR IGNORE INTO typhoon_notify_found (user_id, number, kind, station, found_at, detail) VALUES (?, ?, ?, ?, ?, ?)")
          .bind(p.user_id, number, keptText(seen.kind), station, now, keptText(seen.detail))
          .run();
    if (!inHours({ from: p.hours_from, to: p.hours_to }, now)) continue;
    const waiting = (
      await db
        .prepare("SELECT number, kind, found_at, detail FROM typhoon_notify_found WHERE user_id = ? AND station = ? AND sent_at IS NULL ORDER BY kind DESC")
        .bind(p.user_id, station)
        .all<{ number: string; kind: string; found_at: number; detail: string }>()
    ).results;
    for (const w of waiting) {
      try {
        // 伝えるか・何を伝えるかは状態の層が決める（もう予報に無い・古い物は null で、印だけ付けて送らない）。
        // 文は印を付ける前に作る：作れない・記録を読めないときは印を付けず、待ちのまま次の回に残す（先に印を付けると、二度と送られない）。
        const state = typhoonDue({ ...w, found_at: clockOf(w.found_at) }, latest.get(w.number), station, at);
        const notice = state ? typhoonNotice(w.number, w.kind, state) : null;
        // Claim it first: a second run at the same moment finds it taken.
        const claim = await db
          .prepare("UPDATE typhoon_notify_found SET sent_at = ?, devices = 0 WHERE user_id = ? AND number = ? AND kind = ? AND station = ? AND sent_at IS NULL")
          .bind(now, p.user_id, w.number, w.kind, station)
          .run();
        if (!claim.meta.changes) continue;
        const n = notice ? await sendToUser(db, p.user_id, notice, now, send) : -1;
        await db.prepare("UPDATE typhoon_notify_found SET devices = ? WHERE user_id = ? AND number = ? AND kind = ? AND station = ?").bind(n, p.user_id, w.number, w.kind, station).run();
        if (n > 0) sent += n;
      } catch (e) {
        failed.push(e); // 1 つの失敗で、後ろの知らせと後ろの人を止めない
      }
    }
  }
  if (failed.length) throw failed[0]; // 残りを送り終えてから、失敗として記録に残す
  return sent;
}
