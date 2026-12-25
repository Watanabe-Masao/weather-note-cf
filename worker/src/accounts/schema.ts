// 表の定義と、最初の要求で表を作る所。
import type { Db } from "./types";
import { NOTIFY_SCHEMA } from "../notify";
import { TYPHOON_NOTIFY_MIGRATIONS, TYPHOON_NOTIFY_SCHEMA } from "../typhoonNotify";
import { WEATHER_OBS_MIGRATIONS, WEATHER_OBS_SCHEMA } from "../weatherObs";
import { SKY_PHOTO_MIGRATIONS, SKY_PHOTO_SCHEMA } from "../skyPhotos";
import { FROST_OBS_SCHEMA } from "../frostObs";
import { doneOnce } from "../once";
import { migrate } from "../migrate";

// ---- schema ----------------------------------------------------------------------------------

export const SCHEMA_VERSION = 1;

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS schema_version (v INTEGER NOT NULL)",
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    login_id TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT,
    role TEXT NOT NULL DEFAULT 'user',
    pw_hash TEXT NOT NULL,
    pw_salt TEXT NOT NULL,
    pw_iter INTEGER NOT NULL,
    research_id TEXT NOT NULL UNIQUE,
    sync_seq INTEGER NOT NULL DEFAULT 0,
    failed INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER,
    created_at INTEGER NOT NULL,
    last_login INTEGER,
    disabled_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    last_seen INTEGER NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)",
  `CREATE TABLE IF NOT EXISTS reports (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted INTEGER NOT NULL DEFAULT 0,
    at TEXT NOT NULL,
    station TEXT,
    sensation INTEGER,
    exposure TEXT,
    wind_felt TEXT,
    sky TEXT,
    body TEXT NOT NULL,
    received_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, id)
  )`,
  "CREATE INDEX IF NOT EXISTS reports_user_seq ON reports (user_id, seq)",
  `CREATE TABLE IF NOT EXISTS consents (
    user_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    version INTEGER NOT NULL,
    granted INTEGER NOT NULL,
    at INTEGER NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS consents_user ON consents (user_id, kind, at)",
  `CREATE VIEW IF NOT EXISTS research_reports AS
    SELECT u.research_id, r.id AS report_id, r.at, r.station, r.sensation, r.exposure, r.wind_felt, r.sky, r.body
    FROM reports r JOIN users u ON u.id = r.user_id
    WHERE r.deleted = 0 AND (
      SELECT c.granted FROM consents c
      WHERE c.user_id = r.user_id AND c.kind = 'research'
      ORDER BY c.at DESC, c.rowid DESC LIMIT 1
    ) = 1`,
  // v2 (review 2026-11-12): a report made before the person's last withdrawal stays out after they
  // consent again — it went with the old research ID, and showing it under the new one would tie
  // the two IDs together (the report ID is the same). The first view stays for old deployments.
  `CREATE VIEW IF NOT EXISTS research_reports_v2 AS
    SELECT u.research_id, r.id AS report_id, r.at, r.station, r.sensation, r.exposure, r.wind_felt, r.sky, r.body
    FROM reports r JOIN users u ON u.id = r.user_id
    WHERE r.deleted = 0 AND (
      SELECT c.granted FROM consents c
      WHERE c.user_id = r.user_id AND c.kind = 'research'
      ORDER BY c.at DESC, c.rowid DESC LIMIT 1
    ) = 1 AND r.at > coalesce((
      SELECT strftime('%Y-%m-%dT%H:%M:%fZ', max(c.at) / 1000.0, 'unixepoch') FROM consents c
      WHERE c.user_id = r.user_id AND c.kind = 'research' AND c.granted = 0
    ), '')`,
  // v3 (review #86): v2 with when each row last arrived, so one run of pages can be cut at the
  // moment it started (a report synced during the run, with an older time, would otherwise fall
  // behind the cursor and be missed by that run only).
  `CREATE VIEW IF NOT EXISTS research_reports_v3 AS
    SELECT u.research_id, r.id AS report_id, r.at, r.station, r.sensation, r.exposure, r.wind_felt, r.sky, r.body, r.received_at
    FROM reports r JOIN users u ON u.id = r.user_id
    WHERE r.deleted = 0 AND (
      SELECT c.granted FROM consents c
      WHERE c.user_id = r.user_id AND c.kind = 'research'
      ORDER BY c.at DESC, c.rowid DESC LIMIT 1
    ) = 1 AND r.at > coalesce((
      SELECT strftime('%Y-%m-%dT%H:%M:%fZ', max(c.at) / 1000.0, 'unixepoch') FROM consents c
      WHERE c.user_id = r.user_id AND c.kind = 'research' AND c.granted = 0
    ), '')`,
];

// The research data that left the server (#45): every export is logged, and every withdrawal
// (consent taken back, account deleted) is kept by research ID, so exported copies can drop it.
const RESEARCH_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS research_withdrawals (
    research_id TEXT NOT NULL,
    at INTEGER NOT NULL,
    reason TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS export_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_id TEXT NOT NULL,
    at INTEGER NOT NULL,
    path TEXT NOT NULL,
    first INTEGER NOT NULL,
    rows INTEGER NOT NULL,
    dataset TEXT
  )`,
  // A token for taking the research data out (#55): read-only, short-lived, stored as a hash,
  // shown once. A new one replaces the old; it can be revoked.
  // The administrator typed the password again on this session (#86): the research data needs it
  // within REAUTH_MS, so a phone left unlocked does not open everyone's reports.
  `CREATE TABLE IF NOT EXISTS session_reauth (
    token_hash TEXT PRIMARY KEY,
    at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS export_tokens (
    token_hash TEXT PRIMARY KEY,
    admin_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    revoked_at INTEGER
  )`,
];

const done = new WeakSet<Db>(); // 済んだ印だけを共有する（once.ts）
const ALL_SCHEMA = [...SCHEMA, ...NOTIFY_SCHEMA, ...TYPHOON_NOTIFY_SCHEMA, ...RESEARCH_SCHEMA, ...WEATHER_OBS_SCHEMA, ...SKY_PHOTO_SCHEMA, ...FROST_OBS_SCHEMA];

/** An error as one line: its name, message and cause (what the log of a failure needs). */
export function describe(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  const cause = e.cause instanceof Error ? ` (cause: ${e.cause.name}: ${e.cause.message})` : e.cause ? ` (cause: ${String(e.cause)})` : "";
  return `${e.name}: ${e.message}${cause}`.slice(0, 500);
}

/** Creates the tables once per database (idempotent: safe on every cold start). */
export function ensureSchema(db: Db): Promise<void> {
  return doneOnce(done, db, async () => {
    for (const q of ALL_SCHEMA)
      await db
        .prepare(q)
        .run()
        .catch((e: unknown) => {
          // Which statement failed, so a failure here can be read in the log (it stops every account request).
          throw new Error(`schema: ${q.replace(/\s+/g, " ").slice(0, 80)} — ${describe(e)}`, { cause: e });
        });
    // 天気の記録（#553）：表を作ったあと、前からの肌感の記録の「今の天気」を 1 回だけ写す。
    await migrate(db, "weather_obs", WEATHER_OBS_MIGRATIONS);
    // 空の写真：アプリで撮るの列（2026-11-29）。
    await migrate(db, "sky_photos", SKY_PHOTO_MIGRATIONS);
    // 台風の目安の知らせ：見つけた分を地点ごとの表へ写す（2026-12-24）。
    await migrate(db, "typhoon_notify", TYPHOON_NOTIFY_MIGRATIONS);
    // 重なった要求がそれぞれ作っても1行だけ（読んでから書くと、間に別の要求が入ると2行になる）。
    await db.prepare("INSERT INTO schema_version (v) SELECT ? WHERE NOT EXISTS (SELECT 1 FROM schema_version)").bind(SCHEMA_VERSION).run();
  });
}
