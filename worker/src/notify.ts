// Notifications that ask for a report: each person picks the times and the days; a scheduled run
// (every 5 minutes, wrangler.jsonc) sends what is due. Times are Japan time.
//
// Every slot sent is kept (notify_log), so a report made from a notification can be set beside the
// time it was asked for (how long people take to answer is part of the analysis).

import { BAND_ALARMS } from "../../shared/dayParts";
import { sunBandNameOf } from "../../shared/names";
import type { Name, Said } from "../../shared/said";
import { SUN_BANDS, sunBandAt } from "../../shared/timeBands";
import type { Db, User } from "./accounts";
import { sendToUser } from "./deliver";
import { reportNotice } from "./notices/person";
import { newVapidKeys, sendPush, type Subscription, type VapidKeys } from "./webpush";

export const NOTIFY_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS server_keys (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_ok INTEGER,
    failures INTEGER NOT NULL DEFAULT 0
  )`,
  "CREATE INDEX IF NOT EXISTS push_user ON push_subscriptions (user_id)",
  `CREATE TABLE IF NOT EXISTS notify_settings (
    user_id TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL DEFAULT 0,
    times TEXT NOT NULL,
    days TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notify_log (
    user_id TEXT NOT NULL,
    slot TEXT NOT NULL,
    sent_at INTEGER NOT NULL,
    devices INTEGER NOT NULL,
    PRIMARY KEY (user_id, slot)
  )`,
];

/**
 * The five 時間帯 of the 肌感 map: a notification near the middle of each (shared/dayParts.ts:
 * BAND_ALARMS, the middles at the equinox). The parts follow the sun; what a notification is called
 * is read from the sun at the person's station on the day it rings.
 */
export const BAND_TIMES = BAND_ALARMS;
export const DEFAULT_TIMES = BAND_TIMES.map((b) => b.time);
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const MAX_TIMES = 6;
/** A slot is still sent this long after its time (the scheduled run is every 5 minutes). */
export const WINDOW_MS = 15 * 60_000;
const JST = 9 * 3600_000;

export interface NotifySettings {
  enabled: boolean;
  times: string[];
  days: number[];
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function checkSettings(raw: Record<string, unknown>): NotifySettings {
  const times = Array.isArray(raw.times) ? [...new Set(raw.times.filter((t): t is string => typeof t === "string" && TIME_RE.test(t)))].sort() : null;
  const days = Array.isArray(raw.days) ? [...new Set(raw.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : null;
  if (typeof raw.enabled !== "boolean" || !times || !days) throw new Error("通知の設定が正しくありません。");
  if (times.length > MAX_TIMES) throw new Error(`通知の時刻は${MAX_TIMES}つまでです。`);
  return { enabled: raw.enabled, times, days };
}

export async function settingsOf(db: Db, userId: string): Promise<NotifySettings> {
  const r = await db.prepare("SELECT enabled, times, days FROM notify_settings WHERE user_id = ?").bind(userId).first<{ enabled: number; times: string; days: string }>();
  return r ? { enabled: r.enabled === 1, times: JSON.parse(r.times), days: JSON.parse(r.days) } : { enabled: false, times: DEFAULT_TIMES, days: ALL_DAYS };
}

export async function saveSettings(db: Db, userId: string, s: NotifySettings, now: number): Promise<void> {
  await db
    .prepare(
      "INSERT INTO notify_settings (user_id, enabled, times, days, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET enabled = excluded.enabled, times = excluded.times, days = excluded.days, updated_at = excluded.updated_at",
    )
    .bind(userId, s.enabled ? 1 : 0, JSON.stringify(s.times), JSON.stringify(s.days), now)
    .run();
}

/** The server's VAPID keys: made on first use and kept, so there is nothing to set up by hand. */
export async function vapidKeys(db: Db): Promise<VapidKeys> {
  const row = await db.prepare("SELECT v FROM server_keys WHERE k = 'vapid'").first<{ v: string }>();
  if (row) return JSON.parse(row.v) as VapidKeys;
  const keys = await newVapidKeys();
  await db.prepare("INSERT OR IGNORE INTO server_keys (k, v) VALUES ('vapid', ?)").bind(JSON.stringify(keys)).run();
  // Two first uses at once: whichever was kept wins for both.
  return JSON.parse((await db.prepare("SELECT v FROM server_keys WHERE k = 'vapid'").first<{ v: string }>())!.v) as VapidKeys;
}

/** The site's address, kept when someone subscribes; the VAPID subject (who sends). */
export async function rememberOrigin(db: Db, origin: string) {
  await db.prepare("INSERT INTO server_keys (k, v) VALUES ('origin', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(origin).run();
}
export const subjectOf = async (db: Db) => (await db.prepare("SELECT v FROM server_keys WHERE k = 'origin'").first<{ v: string }>())?.v ?? "mailto:weather-note@invalid";

export function checkSubscription(raw: Record<string, unknown>): Subscription {
  const keys = (raw.keys ?? {}) as Record<string, unknown>;
  const ok =
    typeof raw.endpoint === "string" &&
    /^https:\/\//.test(raw.endpoint) &&
    raw.endpoint.length < 1000 &&
    typeof keys.p256dh === "string" &&
    keys.p256dh.length < 200 &&
    typeof keys.auth === "string" &&
    keys.auth.length < 100;
  if (!ok) throw new Error("通知の登録内容が正しくありません。");
  return { endpoint: raw.endpoint as string, p256dh: keys.p256dh as string, auth: keys.auth as string };
}

export async function saveSubscription(db: Db, u: User, s: Subscription, now: number) {
  // One browser belongs to whoever subscribed it last (a shared phone changes hands).
  await db
    .prepare(
      "INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, failures = 0",
    )
    .bind(s.endpoint, u.id, s.p256dh, s.auth, now)
    .run();
}

export async function removeSubscription(db: Db, u: User, endpoint: string) {
  await db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?").bind(endpoint, u.id).run();
}

/** Japan time parts of `ms`. */
export function jst(ms: number) {
  const d = new Date(ms + JST);
  return { date: d.toISOString().slice(0, 10), day: d.getUTCDay(), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

/** The slots of `s` due at `now` (their time has come, within the window), as "YYYY-MM-DD HH:MM" and their ms. */
export function dueSlots(s: NotifySettings, now: number): { slot: string; at: number }[] {
  if (!s.enabled) return [];
  const out: { slot: string; at: number }[] = [];
  // Today's and (just after midnight) yesterday's slots.
  for (const base of [now, now - 86_400_000]) {
    const { date, day } = jst(base);
    if (!s.days.includes(day)) continue;
    for (const t of s.times) {
      const at = Date.parse(`${date}T${t}:00+09:00`);
      if (at <= now && now - at < WINDOW_MS) out.push({ slot: `${date} ${t}`, at });
    }
  }
  return out;
}

/**
 * 使う人への知らせ。題と本文は言葉の層が作った文（shared/said.ts）だけで、ただの文字は入らない。
 * 組み立てるのは notices/person.ts。
 */
export interface PersonNotice {
  title: Said;
  body: Said;
  url: string;
  tag: string;
}
/** 管理者への知らせの題：何の知らせかを、決めた種類から選ぶ。新しい種類はここに足す。 */
export type AdminTitle =
  | `${"予報の保存" | "監視" | "取り込める月があります" | "毎朝の点検"}：${string}`
  | "台風の電文が取れていません"
  | "読めない台風の電文があります"
  | "今の台風情報が読めていません"
  | "台風情報の食い違い"
  | "台風の電文の収集が戻りました"
  | "今の台風情報が読めるようになりました"
  | "台風情報の食い違いが解けました";
/**
 * 管理者への知らせ（取得の失敗・点検）。本文はその場で書いてよいが、送れるのは tellAdmins だけで、使う人には届かない。
 * tellAdmins を読み込めるのは、見張りの 3 ファイル（healthWatch・forecastWatch・typhoonWatch）だけ（test/layers の exit.keys）。
 */
export interface AdminNotice {
  title: AdminTitle;
  body: string;
  url: string;
  tag: string;
}

/**
 * `station`: the person's (their latest report's), whose sun names the 時間帯; null: Japan's middle.
 * 題名の時間帯は、鳴った時刻が入る太陽基準の区分（shared/timeBands.ts の8つ、2026-11-30）。一日を覆うので、
 * いつ鳴っても名前がある（いままでは肌感の5つの帯で、夜の3時間のあとは名前が無かった）。
 */
export const bandAt = (at: number, station: string | null = null): Name | null => {
  const band = sunBandAt(at, station).id;
  const known = SUN_BANDS.find((b) => b.id === band);
  return known ? sunBandNameOf(known.id) : null;
};

/** The scheduled run: every person's due slots, each sent once. */
export async function runSchedule(db: Db, now = Date.now(), send = sendPush): Promise<number> {
  const rows = (
    await db
      .prepare(
        "SELECT n.user_id, n.times, n.days, n.updated_at FROM notify_settings n JOIN users u ON u.id = n.user_id WHERE n.enabled = 1 AND u.disabled_at IS NULL",
      )
      .all<{ user_id: string; times: string; days: string; updated_at: number }>()
  ).results;
  let sent = 0;
  for (const r of rows) {
    for (const due of dueSlots({ enabled: true, times: JSON.parse(r.times), days: JSON.parse(r.days) }, now)) {
      if (due.at < r.updated_at) continue; // a time that had already passed when it was set: from tomorrow
      // Claim the slot first: a second run at the same moment finds it taken.
      const claim = await db.prepare("INSERT OR IGNORE INTO notify_log (user_id, slot, sent_at, devices) VALUES (?, ?, ?, 0)").bind(r.user_id, due.slot, now).run();
      if (!claim.meta.changes) continue;
      const st = await db.prepare("SELECT station FROM reports WHERE user_id = ? AND deleted = 0 ORDER BY at DESC LIMIT 1").bind(r.user_id).first<{ station: string | null }>();
      const n = await sendToUser(db, r.user_id, reportNotice(due.at, bandAt(due.at, st?.station ?? null)), now, send);
      await db.prepare("UPDATE notify_log SET devices = ? WHERE user_id = ? AND slot = ?").bind(n, r.user_id, due.slot).run();
      sent += n;
    }
  }
  return sent;
}
