// フロントガラスの記録（2026-12-01 渡辺さん、inbox-3。言葉は shared/frost.ts）：朝に見た様子を、1人 1日 1件（同じ朝を送り直すと上書き）。
// 受けるのは、フロントガラスの研究（kind 'research-frost'）に同意した人だけ。場所は観測所の番号だけ（緯度経度は持たない）。
// 使い道：凍りそうな日のバッジ（理論の計算、調査 #683）の答え合わせ。今は貯めるだけで、突き合わせは作らない。

import { FROST_DAYS_BACK, isFrostSeen, isFrostShelter, isFrostState } from "../../shared/frost";
import type { Db } from "./accounts/types";

export const FROST_OBS_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS frost_obs (
    user_id TEXT NOT NULL,
    date TEXT NOT NULL,
    state TEXT NOT NULL,
    seen TEXT,
    shelter TEXT,
    station TEXT,
    deleted INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    received_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, date)
  )`,
  "CREATE INDEX IF NOT EXISTS frost_obs_date ON frost_obs (date)",
];

export class FrostObsRefused extends Error {}

export interface FrostIn {
  date: string;
  state: string;
  seen: string | null;
  shelter: string | null;
  station: string | null;
}

/** 日本時間の今日（"2026-12-01"）。 */
const jstDay = (now: number) => new Date(now + 9 * 3_600_000).toISOString().slice(0, 10);

/** 1 件を確かめる。朝は今日から FROST_DAYS_BACK 日前まで。 */
export function checkFrost(b: Record<string, unknown>, now: number): FrostIn {
  const date = typeof b.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : null;
  if (!date) throw new FrostObsRefused("記録の日付が正しくありません。");
  const today = jstDay(now);
  const first = jstDay(now - FROST_DAYS_BACK * 86_400_000);
  if (date > today || date < first) throw new FrostObsRefused(`記録できるのは、今日から ${FROST_DAYS_BACK} 日前までの朝です。`);
  if (!isFrostState(b.state)) throw new FrostObsRefused("フロントガラスの様子を選んでください。");
  const station = typeof b.station === "string" && /^[0-9A-Za-z_-]{1,20}$/.test(b.station) ? b.station : null;
  return { date, state: b.state, seen: isFrostSeen(b.seen) ? b.seen : null, shelter: isFrostShelter(b.shelter) ? b.shelter : null, station };
}

export async function saveFrost(db: Db, userId: string, f: FrostIn, now: number): Promise<void> {
  await db
    .prepare(
      `INSERT INTO frost_obs (user_id, date, state, seen, shelter, station, deleted, updated_at, received_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
       ON CONFLICT (user_id, date) DO UPDATE SET state = excluded.state, seen = excluded.seen, shelter = excluded.shelter, station = excluded.station,
         deleted = 0, updated_at = excluded.updated_at, received_at = excluded.received_at`,
    )
    .bind(userId, f.date, f.state, f.seen, f.shelter, f.station, now, now)
    .run();
}

export async function deleteFrost(db: Db, userId: string, date: unknown, now: number): Promise<void> {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new FrostObsRefused("消す記録が正しくありません。");
  await db.prepare("UPDATE frost_obs SET deleted = 1, updated_at = ? WHERE user_id = ? AND date = ?").bind(now, userId, date).run();
}

export interface FrostOut {
  date: string;
  state: string;
  seen: string | null;
  shelter: string | null;
  station: string | null;
}

/** その人の記録の新しい順（記録のシートの一覧）。 */
export async function listFrost(db: Db, userId: string, limit = 30): Promise<FrostOut[]> {
  return (
    await db
      .prepare("SELECT date, state, seen, shelter, station FROM frost_obs WHERE user_id = ? AND deleted = 0 ORDER BY date DESC LIMIT ?")
      .bind(userId, Math.min(Math.max(limit, 1), 100))
      .all<FrostOut>()
  ).results;
}
