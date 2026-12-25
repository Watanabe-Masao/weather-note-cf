// 予報がこの先動きそうかの記録（12/25 渡辺さん「変わりそうな日を毎日書き出し、あとで答え合わせ」）の、材料を読む所と表。画面には出さない。
// ここは読む・残すだけで、動きそうかは決めない。決めるのは shared/claims/forecastMove.ts、つなぐのは records/forecastMove.ts。
//
// 材料（発表の日 D に手に入った物だけ）：
// - 気象庁の予報：D とその前の日に出た発表。選び方は「外れやすい型」と同じ（shared/forecastTypes.ts の leadLookup）。
// - モデルごとの予報：D に受け取った回（modelForecasts.ts）。日の最高・最低は、呼ぶ側が 24 時間の値から作る。
// - 場所のくせを引くための、D の前の日までの実測（daily_recent、120 日で消える）と、同じ「何日前」のモデルの予報。
// 予報どうしは混ぜない。過去の予報の API の値も足さない（計算の時刻がそろわない）。
import { isInsufficient } from "../../shared/availability";
import { addDays } from "../../shared/dates";
import { FORECAST_MODELS, type ForecastModel } from "../../shared/forecastModels";
import { type LeadLookup, leadLookup } from "../../shared/forecastTypes";
import type { WeatherRow } from "../../shared/types";
import type { Db } from "./accounts/types";
import { ensureDailyRecentSchema } from "./dailyRecent";
import { rowsFor } from "./forecastTypeWatch";
import { modelSource } from "./modelForecasts";
import { doneOnce } from "./once";
import { ensureSkyHistorySchema, validAtOf } from "./skyHistory";

/** 今は高知だけ（手がかりの線を数えたのが高知だけ）。 */
const STATION = "47893";

export const MOVE_RECORD_SCHEMA = [
  // issued：予報の出た日 D。target：対象日（D ＋ lead 日）。facts：判定に使った値、missing：決められないわけ、grounds：使った線の版。
  // day_before・moved_by・moved・checked_at：答え合わせ（前日の予報と、そこまでの動き）。まだなら NULL。
  `CREATE TABLE IF NOT EXISTS forecast_move_log (
    station TEXT NOT NULL,
    issued TEXT NOT NULL,
    target TEXT NOT NULL,
    lead INTEGER NOT NULL,
    item TEXT NOT NULL,
    status TEXT NOT NULL,
    level TEXT,
    missing TEXT,
    clues TEXT,
    facts TEXT NOT NULL,
    grounds TEXT NOT NULL,
    judged_at TEXT NOT NULL,
    day_before REAL,
    moved_by REAL,
    moved INTEGER,
    checked_at TEXT,
    PRIMARY KEY (station, issued, lead, item)
  )`,
  "CREATE INDEX IF NOT EXISTS forecast_move_log_check ON forecast_move_log (station, checked_at, target)",
];

const done = new WeakSet<Db>();
export function ensureMoveRecordSchema(db: Db): Promise<void> {
  return doneOnce(done, db, async () => {
    for (const q of MOVE_RECORD_SCHEMA) await db.prepare(q).run();
  });
}

/** 発表の日 D の判定を、もう残したか。 */
export async function moveRecorded(db: Db, issued: string): Promise<boolean> {
  await ensureMoveRecordSchema(db);
  return (await db.prepare("SELECT 1 AS x FROM forecast_move_log WHERE station = ? AND issued = ? LIMIT 1").bind(STATION, issued).first<{ x: number }>()) != null;
}

/** 気象庁の予報：対象日の L 日前に出た発表の値。D の終わりまでに出た発表だけを使う。 */
export async function issuedLookup(db: Db, issued: string): Promise<LeadLookup> {
  return leadLookup(await rowsFor(db, issued), `${addDays(issued, 1)}T00:00:00+09:00`);
}

/** 1〜24 時のモデルの気温：hours(モデル, 対象日, 何日前)。その回の行が無ければ空。 */
export type ModelHours = (m: ForecastModel, target: string, lead: number) => readonly (number | null)[];

/** モデルの予報のうち、対象日が from からの、ちょうど leads 日前に受け取った分（D の予報の対象日は D ＋ leads 日なので、D より後に受け取った回は当たらない）。 */
export async function modelHours(db: Db, issued: string, from: string, leads: readonly number[]): Promise<ModelHours> {
  await ensureSkyHistorySchema(db);
  const { results } = await db
    .prepare(
      `SELECT source, target, received, value, receipt_id AS receipt FROM (
         SELECT source, date(substr(valid_at, 1, 19), '-1 hour') AS target, date(fetched_at, '+9 hours') AS received, valid_at, value, receipt_id
         FROM sky_forecast_values
         WHERE station = ? AND item = 'temp' AND source IN (SELECT value FROM json_each(?)) AND valid_at >= ? AND valid_at <= ?
       ) WHERE julianday(target) - julianday(received) IN (SELECT value FROM json_each(?))
       ORDER BY receipt_id, valid_at`,
    )
    .bind(STATION, JSON.stringify(FORECAST_MODELS.map(modelSource)), validAtOf(from, 1), validAtOf(addDays(issued, Math.max(...leads)), 24), JSON.stringify(leads))
    .all<{ source: string; target: string; received: string; value: number | null; receipt: string }>();
  // 同じ日に 2 回受け取っていたら、後の回だけを使う（2 回の値を混ぜない）。
  const kept = new Map<string, { receipt: string; values: (number | null)[] }>();
  for (const r of results) {
    const key = `${r.source}|${r.target}|${r.received}`;
    const k = kept.get(key);
    if (k?.receipt === r.receipt) k.values.push(r.value);
    else kept.set(key, { receipt: r.receipt, values: [r.value] });
  }
  return (m, target, lead) => kept.get(`${modelSource(m)}|${target}|${addDays(target, -lead)}`)?.values ?? [];
}

/** 実測の最高・最低：observed(日, 項目)。資料不足・0 時の締めの前の値は使わない（null）。気象庁の表の値が上、無ければ速報（札の材料と同じ順）。 */
export async function observedLookup(db: Db, from: string, to: string): Promise<(day: string, item: "max" | "min") => number | null> {
  await ensureDailyRecentSchema(db);
  const { results } = await db
    .prepare("SELECT date, provider, row FROM daily_recent WHERE station = ? AND date >= ? AND date <= ?")
    .bind(STATION, from, to)
    .all<{ date: string; provider: string; row: string }>();
  const rows = new Map(results.map((r): [string, WeatherRow] => [`${r.date}|${r.provider}`, JSON.parse(r.row)]));
  return (day, item) => {
    const page = rows.get(`${day}|JMA`);
    const row = typeof page?.[item] === "number" ? page : rows.get(`${day}|JMA-recent`);
    const v = row?.[item];
    return row && typeof v === "number" && !isInsufficient(row, item) && row.quality?.[item] !== "partial" ? v : null;
  };
}

/** 判定の 1 行。 */
export interface MoveRow {
  target: string;
  lead: number;
  item: "max" | "min";
  status: string;
  level: string | null;
  missing: readonly string[] | null;
  clues: readonly object[] | null;
  facts: object;
  grounds: Readonly<Record<string, number>>;
}

/** 発表の日 D の判定を全部まとめて残す（一部だけ残らない）。もうあれば変えない。 */
export async function keepMoves(db: Db, issued: string, rows: readonly MoveRow[], now: number): Promise<void> {
  await ensureMoveRecordSchema(db);
  const json = (v: unknown) => (v == null ? null : JSON.stringify(v));
  await db.batch(
    rows.map((r) =>
      db
        .prepare("INSERT OR IGNORE INTO forecast_move_log (station, issued, target, lead, item, status, level, missing, clues, facts, grounds, judged_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(STATION, issued, r.target, r.lead, r.item, r.status, r.level, json(r.missing), json(r.clues), json(r.facts), json(r.grounds), new Date(now).toISOString()),
    ),
  );
}

export interface OpenMove {
  issued: string;
  target: string;
  lead: number;
  item: "max" | "min";
  /** 判定したときの、気象庁の予報（℃）。 */
  issue: number | null;
}
/** まだ答え合わせをしていない判定（対象日が from〜to）。 */
export async function openMoves(db: Db, from: string, to: string): Promise<OpenMove[]> {
  await ensureMoveRecordSchema(db);
  const { results } = await db
    .prepare(
      `SELECT issued, target, lead, item, json_extract(facts, '$.issue') AS issue FROM forecast_move_log
       WHERE station = ? AND checked_at IS NULL AND target >= ? AND target <= ? ORDER BY target, lead, item`,
    )
    .bind(STATION, from, to)
    .all<OpenMove>();
  return results;
}

/** 答え合わせを足す。 */
export async function closeMoves(db: Db, rows: readonly (OpenMove & { dayBefore: number; by: number; moved: boolean })[], now: number): Promise<void> {
  if (!rows.length) return;
  await db.batch(
    rows.map((r) =>
      db
        .prepare("UPDATE forecast_move_log SET day_before = ?, moved_by = ?, moved = ?, checked_at = ? WHERE station = ? AND issued = ? AND lead = ? AND item = ? AND checked_at IS NULL")
        .bind(r.dayBefore, r.by, r.moved ? 1 : 0, new Date(now).toISOString(), STATION, r.issued, r.lead, r.item),
    ),
  );
}
