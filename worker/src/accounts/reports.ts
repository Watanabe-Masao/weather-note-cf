// 記録の同期（人ごとの記録の並び）：形を確かめる・新しい方を残す・続きを渡す。
import { isIntensityOf } from "../../../shared/nowWeather";
import { Refused } from "./request";
import type { Db } from "./types";
import { mirrorFeel } from "../weatherObs";

// ---- reports on the server (the sync log, per person) -----------------------------------------

export const MAX_PUSH = 200;
export const PULL_PAGE = 200;
export const MAX_REPORT_BYTES = 64 * 1024;
export const MAX_REPORTS = 20_000;

interface ReportIn {
  id: string;
  updatedAt: number;
  at: string;
  deleted?: boolean;
  station?: unknown;
  sensation?: unknown;
  exposure?: unknown;
  windFelt?: unknown;
  sky?: unknown;
  intensity?: unknown;
}

const oneOf = (v: unknown, list: readonly string[]) => v === undefined || (typeof v === "string" && list.includes(v));
const intIn = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

/**
 * The values the analysis reads, checked before a report is kept (review 2026-11-12): one bad
 * report used to stop the research build, and an unknown answer was counted as another one.
 * Deleted reports (tombstones) only need their time.
 */
export function validReport(r: Record<string, unknown>): boolean {
  if (typeof r.at !== "string" || r.at.length > 40 || !Number.isFinite(Date.parse(r.at))) return false;
  if (r.deleted === true) return true;
  if (!intIn(r.sensation, -3, 3)) return false;
  if (r.intensity !== undefined && !isIntensityOf(r.sky, r.intensity)) return false;
  if (!oneOf(r.thermalPreference, ["warmer", "same", "cooler"]) || !oneOf(r.drinkPreference, ["warm", "either", "cold"])) return false;
  if (!oneOf(r.outside, ["indoor", "just", "while"]) || (r.outsideVersion !== undefined && !intIn(r.outsideVersion, 1, 100))) return false;
  if (r.preferenceVersion !== undefined && !intIn(r.preferenceVersion, 1, 100)) return false;
  if (r.scaleVersion !== undefined && !intIn(r.scaleVersion, 1, 100)) return false;
  const snap = r.snapshot as Record<string, unknown> | null | undefined;
  if (snap && typeof snap === "object" && snap.minute !== undefined && !intIn(snap.minute, 0, 59)) return false;
  // What could be seen before answering (#116): its answers on the same scale as the answer.
  const ctx = r.context as Record<string, unknown> | null | undefined;
  if (ctx != null) {
    if (typeof ctx !== "object") return false;
    const level = (v: unknown) => v === null || v === undefined || intIn(v, -3, 3);
    if (!level(ctx.firstSensation) || !level(ctx.sensationAtPrediction)) return false;
    if (ctx.picks !== undefined && !intIn(ctx.picks, 0, 1000)) return false;
    if (ctx.shownLevel != null && !intIn(ctx.shownLevel, 0, 6)) return false;
  }
  const c = r.comfort as Record<string, unknown> | null | undefined;
  if (c && typeof c === "object" && !(Array.isArray(c.probs) && c.probs.length === 7 && c.probs.every((p) => typeof p === "number" && Number.isFinite(p) && p >= 0 && p <= 1)))
    return false;
  return true;
}

export function checkReports(raw: unknown): ReportIn[] {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new Refused("記録の形が正しくありません。");
  if (raw.length > MAX_PUSH) throw new Refused(`一度に送れる記録は${MAX_PUSH}件までです。`);
  return raw.map((r) => {
    const ok =
      r && typeof r === "object" && typeof r.id === "string" && r.id.length > 0 && r.id.length <= 80 && typeof r.updatedAt === "number" && Number.isFinite(r.updatedAt) && typeof r.at === "string";
    if (!ok) throw new Refused("記録の形が正しくありません。");
    if (JSON.stringify(r).length > MAX_REPORT_BYTES) throw new Refused("大きすぎる記録があります。");
    return r as ReportIn;
  }).filter((r) => {
    // A report with values the analysis cannot read is not kept, but does not block the others
    // (the whole push failing would stop this person's sync for good).
    if (validReport(r as unknown as Record<string, unknown>)) return true;
    console.warn("weather-note: report skipped (values)", r.id);
    return false;
  });
}

const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 40) : null);
const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : null);

/**
 * Keeps each report that is newer than the copy held. Every write gets this person's next number
 * (seq), in one transaction, so two devices pushing at once never share a number; the upsert's
 * condition keeps the newer copy even if both read the old one.
 */
export async function pushReports(db: Db, userId: string, list: ReportIn[], now: number): Promise<number> {
  if (!list.length) return 0;
  // D1 takes at most 100 values per statement, so the lookup goes in pieces.
  const held = new Map<string, number>();
  for (let i = 0; i < list.length; i += 90) {
    const ids = list.slice(i, i + 90).map((r) => r.id);
    const rows = await db
      .prepare(`SELECT id, updated_at FROM reports WHERE user_id = ? AND id IN (${ids.map(() => "?").join(",")})`)
      .bind(userId, ...ids)
      .all<{ id: string; updated_at: number }>();
    for (const r of rows.results) held.set(r.id, r.updated_at);
  }
  const fresh = list.filter((r) => !held.has(r.id) || held.get(r.id)! < r.updatedAt);
  if (!fresh.length) return 0;
  const added = fresh.filter((r) => !held.has(r.id)).length;
  if (added) {
    const n = (await db.prepare("SELECT COUNT(*) AS n FROM reports WHERE user_id = ?").bind(userId).first<{ n: number }>())?.n ?? 0;
    if (n + added > MAX_REPORTS) throw new Refused("保存できる記録の上限に達しました。", 413);
  }
  const statements = fresh.map((r, k) =>
    db
      .prepare(
        `INSERT INTO reports (user_id, id, seq, updated_at, deleted, at, station, sensation, exposure, wind_felt, sky, body, received_at)
         VALUES (?, ?, (SELECT sync_seq FROM users WHERE id = ?) + ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (user_id, id) DO UPDATE SET seq = excluded.seq, updated_at = excluded.updated_at, deleted = excluded.deleted, at = excluded.at,
           station = excluded.station, sensation = excluded.sensation, exposure = excluded.exposure, wind_felt = excluded.wind_felt, sky = excluded.sky,
           body = excluded.body, received_at = excluded.received_at
         WHERE excluded.updated_at > reports.updated_at`,
      )
      .bind(userId, r.id, userId, k + 1, r.updatedAt, r.deleted ? 1 : 0, r.at, str(r.station), int(r.sensation), str(r.exposure), str(r.windFelt), str(r.sky), JSON.stringify(r), now),
  );
  statements.push(db.prepare("UPDATE users SET sync_seq = sync_seq + ? WHERE id = ?").bind(fresh.length, userId));
  // 「今の天気」は天気の記録（正本）にも写す（#553）。同じ batch なので、記録と天気の記録はずれない。
  statements.push(...mirrorFeel(db, userId, fresh, now));
  await db.batch(statements);
  return fresh.length;
}

export async function pullReports(db: Db, userId: string, since: number) {
  const rows = (
    await db.prepare("SELECT seq, body FROM reports WHERE user_id = ? AND seq > ? ORDER BY seq LIMIT ?").bind(userId, since, PULL_PAGE).all<{ seq: number; body: string }>()
  ).results;
  return {
    reports: rows.map((r) => JSON.parse(r.body)),
    seq: rows.length ? rows[rows.length - 1].seq : Math.max(since, 0),
    more: rows.length === PULL_PAGE,
  };
}
