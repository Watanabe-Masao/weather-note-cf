// 予報が外れやすい型の影の運用（2026-11-24、渡辺さん「型の検証を慎重に」）：固定した型（shared/forecastTypes.ts）に、
// これからの予報が当てはまるかを毎日判定して残し、実績が出たら答え合わせをして残す。画面には何も出さない。
// 合格の基準（PASS）を通った型だけを、あとで画面に出す。
//
// 1日1回（日本時間の2時台、前の日に出た発表がそろってから）：
//  - 判定：前の日 D に出た発表で、対象日 D+1〜D+7 の予報が、どの型に当てはまるか（当てはまらない件も分母として残す）。
//  - 答え合わせ：対象日が2日以上前になった件に、気象庁の過去の気象データ（日の表）の最高・最低・降水量を付ける。
// 決まり：予報どうしは混ぜない（材料は気象庁の予報だけ）。答え合わせは気象庁の観測。今は高知だけ。

import { isInsufficient } from "../../shared/availability";
import { addDays, isDay } from "../../shared/dates";
import { type HistoryEntry, type HistoryIssue, HISTORY_PLACES } from "../../shared/forecastHistory";
import {
  bigMiss,
  FORECAST_TYPES,
  type ForecastType,
  type ForecastTypesResponse,
  type LeadForecast,
  leadExplain,
  leadLookup,
  PASS,
  type TypeCase,
  type TypeCasesResponse,
  TYPES_FROZEN_AT,
  type TypeSummary,
} from "../../shared/forecastTypes";
import type { Station, WeatherRow } from "../../shared/types";
import type { Db } from "./accounts/types";
import { stations } from "./config";
import { fetchDailyMonth } from "./jma-tables";

const STATION = "47893";
const RUN_HOUR_JST = 2;
const H = 3_600_000;
const jst = (day: string) => `${day}T00:00:00+09:00`;
const jstDay = (ms: number) => new Date(ms + 9 * H).toISOString().slice(0, 10);

export const FORECAST_TYPE_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS forecast_type_log (
    station TEXT NOT NULL,
    target TEXT NOT NULL,
    lead INTEGER NOT NULL,
    type_id TEXT NOT NULL,
    matched INTEGER NOT NULL,
    forecast TEXT NOT NULL,
    judged_at TEXT NOT NULL,
    observed TEXT,
    big_miss INTEGER,
    checked_at TEXT,
    PRIMARY KEY (station, target, lead, type_id)
  )`,
  "CREATE INDEX IF NOT EXISTS forecast_type_log_check ON forecast_type_log (checked_at, target)",
  `CREATE TABLE IF NOT EXISTS forecast_type_runs (
    day TEXT PRIMARY KEY,
    at TEXT NOT NULL,
    judged INTEGER NOT NULL DEFAULT 0,
    checked INTEGER NOT NULL DEFAULT 0,
    error TEXT
  )`,
];

export async function ensureForecastTypeSchema(db: Db): Promise<void> {
  for (const sql of FORECAST_TYPE_SCHEMA) await db.prepare(sql).run();
}

/** 今日の分を引き受ける（日本時間の2時台に1回だけ。`force` は試験用）。引き受けた日（前の日 D）を返す。 */
export async function claimForecastTypeRun(db: Db, now: number, force = false): Promise<string | null> {
  if (!force && new Date(now + 9 * H).getUTCHours() !== RUN_HOUR_JST) return null;
  await ensureForecastTypeSchema(db);
  const day = addDays(jstDay(now), -1);
  const r = await db.prepare("INSERT OR IGNORE INTO forecast_type_runs (day, at) VALUES (?, ?)").bind(day, new Date(now).toISOString()).run();
  return (r.meta.changes ?? 0) > 0 ? day : null;
}

/** 判定に使う電文の行：対象日 D+1〜D+7 と、その前の日の予報を、D−6〜D に出た発表から（並びは7日前まで遡る）。 */
export async function rowsFor(db: Db, day: string): Promise<{ issues: HistoryIssue[]; entries: HistoryEntry[] }> {
  const places = HISTORY_PLACES[STATION];
  const kinds = JSON.stringify(["VPFD51", "VPFW50"]);
  const from = jst(addDays(day, -6));
  const to = jst(addDays(day, 1));
  const issues = (
    await db
      .prepare(
        `SELECT issue_id, source, office, kind, issued_at, info_type, revision_of, preferred, parser, entries, problems
         FROM forecast_issues WHERE office = ? AND kind IN (SELECT value FROM json_each(?)) AND issued_at >= ? AND issued_at < ?`,
      )
      .bind(places.office, kinds, from, to)
      .all<HistoryIssue>()
  ).results;
  const entries = (
    await db
      .prepare(
        `SELECT e.issue_id, e.place, e.place_name, e.place_type, e.element, e.valid_from, e.valid_to, e.period, e.label, e.value, e.unit, e.lower, e.upper, e.jma_type, e.condition
         FROM forecast_entries e JOIN forecast_issues i ON i.issue_id = e.issue_id
         WHERE i.office = ? AND i.kind IN (SELECT value FROM json_each(?)) AND i.issued_at >= ? AND i.issued_at < ?
           AND e.place IN (SELECT value FROM json_each(?)) AND e.element IN ('weather_code', 'pop', 'temp_max', 'temp_min')
           AND e.valid_from >= ? AND e.valid_from < ?`,
      )
      .bind(places.office, kinds, from, to, JSON.stringify([places.office, places.area, places.point]), jst(addDays(day, -6)), jst(addDays(day, 8)))
      .all<HistoryEntry>()
  ).results;
  return { issues, entries };
}

/** 判定：D に出た発表で、D+1〜D+7 の予報が型に当てはまるか。当てはまらない件も残す（分母）。 */
export async function judgeTypes(db: Db, day: string, now: number): Promise<number> {
  const rows = await rowsFor(db, day);
  const fc = leadLookup(rows, `${addDays(day, 1)}T00:00:00+09:00`);
  const at = new Date(now).toISOString();
  const stmts = [];
  for (let L = 1; L <= 7; L++) {
    const t = addDays(day, L);
    const f = fc(t, L);
    if (!f) continue;
    for (const type of FORECAST_TYPES) {
      if (!type.leads.includes(L)) continue;
      stmts.push(
        db
          .prepare(
            "INSERT OR IGNORE INTO forecast_type_log (station, target, lead, type_id, matched, forecast, judged_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
          )
          .bind(STATION, t, L, type.id, type.match(t, L, fc) ? 1 : 0, JSON.stringify(f), at),
      );
    }
  }
  for (const s of stmts) await s.run();
  return stmts.length;
}

/** 答え合わせに使う観測の項目（行の欄 → 記録の名前）。 */
const OBS_FIELDS = [
  ["max", "max"],
  ["min", "min"],
  ["rain", "rainMm"],
] as const;
type ObsKey = (typeof OBS_FIELDS)[number][1];
/** 記録する観測：資料不足の項目は値なし（null）にし、どの項目を資料不足で外したかを `insufficient` に残す（無ければ付けない）。 */
export type Observed = Record<ObsKey, number | null> & { insufficient?: ObsKey[] };

/**
 * 日の表の行から、答え合わせに使う観測を作る。資料不足（気象庁の表の「]」、DS-10）の値は表には出すが判定には使わないので、
 * その項目だけ null にする（bigMiss は値なしを「決められない」＝ null にする）。
 */
export function observedOf(r: Pick<WeatherRow, "quality"> & Record<string, unknown>): Observed {
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const o = {} as Observed;
  const ins: ObsKey[] = [];
  for (const [field, key] of OBS_FIELDS) {
    const v = n(r[field]);
    if (v != null && isInsufficient(r, field)) {
      o[key] = null;
      ins.push(key);
    } else o[key] = v;
  }
  if (ins.length) o.insufficient = ins;
  return o;
}

/**
 * 答え合わせ：対象日が2日以上前になった件に、気象庁の日の表の最高・最低・降水量を付ける。
 * 資料不足の項目は使わない（その項目の型は決められない＝ big_miss null、ほかの項目の型はそのまま答え合わせ。fc-5、12/15）。
 */
export async function checkTypes(db: Db, today: string, now: number, read = fetchDailyMonth): Promise<number> {
  const upto = addDays(today, -2);
  const open = (
    await db
      .prepare("SELECT DISTINCT target FROM forecast_type_log WHERE station = ? AND checked_at IS NULL AND target <= ? ORDER BY target LIMIT 40")
      .bind(STATION, upto)
      .all<{ target: string }>()
  ).results.map((r) => r.target);
  if (!open.length) return 0;
  const station = stations.find((s) => s.blockNo === STATION) as Station;
  const months = [...new Set(open.map((d) => d.slice(0, 7)))];
  const obs = new Map<string, Observed>();
  const listed = new Set<string>(); // 表に値（資料不足も含む）が出ている日
  for (const m of months) {
    const { rows } = await read(station, m, today);
    for (const r of rows) {
      const o = observedOf(r);
      obs.set(r.date, o);
      if (OBS_FIELDS.some(([field]) => typeof r[field] === "number" && Number.isFinite(r[field]))) listed.add(r.date);
    }
  }
  let done = 0;
  const at = new Date(now).toISOString();
  for (const t of open) {
    const o = obs.get(t);
    // まだ表に無い：次の日に。資料不足だけの日は表に出ているので、決められない（big_miss null）として答え合わせ済みにする
    if (!o || !listed.has(t)) continue;
    const items = (
      await db
        .prepare("SELECT lead, type_id, forecast FROM forecast_type_log WHERE station = ? AND target = ? AND checked_at IS NULL")
        .bind(STATION, t)
        .all<{ lead: number; type_id: string; forecast: string }>()
    ).results;
    for (const it of items) {
      const type = FORECAST_TYPES.find((x) => x.id === it.type_id);
      const miss = type ? bigMiss(type.item, JSON.parse(it.forecast), o) : null;
      await db
        .prepare("UPDATE forecast_type_log SET observed = ?, big_miss = ?, checked_at = ? WHERE station = ? AND target = ? AND lead = ? AND type_id = ?")
        .bind(JSON.stringify(o), miss == null ? null : miss ? 1 : 0, at, STATION, t, it.lead, it.type_id)
        .run();
      done++;
    }
  }
  return done;
}

/** 定時処理から：引き受けた日だけ、判定と答え合わせ。結果は forecast_type_runs に。 */
export async function runForecastTypes(db: Db, now: number, force = false): Promise<void> {
  const day = await claimForecastTypeRun(db, now, force);
  if (!day) return;
  try {
    const judged = await judgeTypes(db, day, now);
    const checked = await checkTypes(db, jstDay(now), now);
    await db.prepare("UPDATE forecast_type_runs SET judged = ?, checked = ? WHERE day = ?").bind(judged, checked, day).run();
  } catch (e) {
    await db.prepare("UPDATE forecast_type_runs SET error = ? WHERE day = ?").bind(String(e).slice(0, 300), day).run();
    throw e;
  }
}

export type LogRow = { target: string; lead: number; type_id: string; matched: number; forecast: string; observed: string | null; big_miss: number | null };

/**
 * 倍率：当てはまった件の大外れの割合 ÷ ふだん（答え合わせできた全部の件、当てはまった件も含む）の大外れの割合
 * （11/25 渡辺さん、FS-05・FS-08 と同じ。前は当てはまらない件で割っていた）。ふだんに大外れが無ければ null。
 */
function ratioOf(rows: LogRow[]): number | null {
  const inR = rows.filter((r) => r.matched);
  const inMiss = inR.filter((r) => r.big_miss === 1).length;
  const allMiss = rows.filter((r) => r.big_miss === 1).length;
  return inR.length && allMiss ? inMiss / inR.length / (allMiss / rows.length) : null;
}

/** 対象日を7日ずつまとめて取り直す（ブロック・ブートストラップ）倍率の 95% の幅。分母は点の倍率と同じ「ふだん」。件が少なければ null。 */
function blockCi(rows: LogRow[], seed = 7): [number, number] | null {
  const checked = rows.filter((r) => r.big_miss != null);
  if (checked.length < 20) return null;
  const blocks = new Map<string, LogRow[]>();
  for (const r of checked) {
    const k = String(Math.floor(Date.parse(`${r.target}T00:00:00Z`) / (7 * 86_400_000)));
    blocks.set(k, [...(blocks.get(k) ?? []), r]);
  }
  const list = [...blocks.values()];
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const ratios: number[] = [];
  for (let b = 0; b < 400; b++) {
    const pick: LogRow[] = [];
    for (let i = 0; i < list.length; i++) pick.push(...list[Math.floor(rnd() * list.length)]);
    const v = ratioOf(pick);
    if (v != null) ratios.push(v);
  }
  if (ratios.length < 100) return null;
  ratios.sort((a, b) => a - b);
  return [ratios[Math.floor(ratios.length * 0.025)], ratios[Math.floor(ratios.length * 0.975)]];
}

/** 1つの型の、これまでの当てはまりと答え合わせ、合格の判定（`mine`：その型の記録の全部、答え合わせ前の件も含む）。 */
export function summarizeType(type: ForecastType, mine: LogRow[]): TypeSummary {
  const checked = mine.filter((r) => r.big_miss != null);
  const inR = checked.filter((r) => r.matched);
  const outR = checked.filter((r) => !r.matched);
  const inMiss = inR.filter((r) => r.big_miss === 1);
  const ratio = ratioOf(checked);
  // 向き：大外れの日に、記録した向き（"low"：実際が予報より低い）と同じ側だったか
  let same = 0;
  if (type.direction && type.item !== "rainMiss")
    for (const r of inMiss) {
      const f = JSON.parse(r.forecast)[type.item];
      const o = r.observed ? JSON.parse(r.observed)[type.item] : null;
      if (f != null && o != null && (type.direction === "low" ? o < f : o > f)) same++;
    }
  // 合格の「20日」は、答え合わせできた当てはまった対象日（重なりなし、FS-08 と同じ。答え合わせ前の日は数えない）
  const matchedDays = new Set(inR.map((r) => r.target)).size;
  const ci = blockCi(checked);
  const dirShare = type.direction && inMiss.length ? same / inMiss.length : null;
  const passed =
    matchedDays >= PASS.minDays &&
    ratio != null &&
    ratio >= PASS.minRatio &&
    ci != null &&
    ci[0] > PASS.ciLowAbove &&
    (!type.direction || (dirShare ?? 0) > PASS.directionShareAbove);
  return {
    id: type.id,
    stage: type.stage,
    fs05: type.fs05,
    item: type.item,
    leads: type.leads,
    text: type.text,
    frozenAt: type.frozenAt,
    expected: type.expected,
    judged: mine.length,
    matched: mine.filter((r) => r.matched).length,
    matchedDays,
    inRule: { n: inR.length, miss: inMiss.length },
    outRule: { n: outR.length, miss: outR.filter((r) => r.big_miss === 1).length },
    base: { n: checked.length, miss: checked.filter((r) => r.big_miss === 1).length },
    ratio,
    ci,
    directionShare: dirShare,
    status: passed ? "pass" : matchedDays >= PASS.minDays ? "notYet" : "checking",
  };
}

export async function forecastTypesSummary(db: Db): Promise<ForecastTypesResponse> {
  await ensureForecastTypeSchema(db);
  const runs = (
    await db.prepare("SELECT day, at, judged, checked, error FROM forecast_type_runs ORDER BY day DESC LIMIT 14").all<ForecastTypesResponse["runs"][number]>()
  ).results;
  const first = await db.prepare("SELECT MIN(judged_at) AS at FROM forecast_type_log").first<{ at: string | null }>();
  const rows = (
    await db
      .prepare("SELECT target, lead, type_id, matched, forecast, observed, big_miss FROM forecast_type_log WHERE station = ?")
      .bind(STATION)
      .all<LogRow>()
  ).results;
  const types = FORECAST_TYPES.map((type) => summarizeType(type, rows.filter((r) => r.type_id === type.id)));
  return { frozenAt: TYPES_FROZEN_AT, pass: PASS, runs, firstJudged: first?.at ?? null, types };
}

/** 照らし合わせで一度に見る対象日の数（14 日まで）。 */
export const CASE_DAYS_MAX = 14;

/**
 * 事例の照らし合わせ（#494、12/9 の判断用、管理者だけ。読むだけ）：対象日 from〜to（14 日まで）の 1〜7 日前ごとに、
 * その日に出た発表の一覧・選んだ値と発表（leadExplain、判定と同じ選び方）・影の運用の記録。判定の時点は判定と同じ
 * （発表の日 D の次の日の 0 時。毎日 2 時台の判定は前の日に出た発表を使う）。
 */
export async function forecastTypeCases(db: Db, from: string | null, to: string | null): Promise<TypeCasesResponse | { error: string }> {
  if (!isDay(from) || !isDay(to) || to < from) return { error: "from・to は YYYY-MM-DD（from ≦ to）" };
  const days: string[] = [];
  for (let d = from; d <= to && days.length <= CASE_DAYS_MAX; d = addDays(d, 1)) days.push(d);
  if (days.length > CASE_DAYS_MAX) return { error: `一度に見られるのは ${CASE_DAYS_MAX} 日まで` };
  await ensureForecastTypeSchema(db);
  const places = HISTORY_PLACES[STATION];
  const kinds = JSON.stringify(["VPFD51", "VPFW50"]);
  const iFrom = jst(addDays(from, -7));
  const iTo = jst(to);
  const issues = (
    await db
      .prepare(
        `SELECT issue_id, source, office, kind, issued_at, info_type, revision_of, preferred, parser, entries, problems
         FROM forecast_issues WHERE office = ? AND kind IN (SELECT value FROM json_each(?)) AND issued_at >= ? AND issued_at < ?`,
      )
      .bind(places.office, kinds, iFrom, iTo)
      .all<HistoryIssue>()
  ).results;
  const entries = (
    await db
      .prepare(
        `SELECT e.issue_id, e.place, e.place_name, e.place_type, e.element, e.valid_from, e.valid_to, e.period, e.label, e.value, e.unit, e.lower, e.upper, e.jma_type, e.condition
         FROM forecast_entries e JOIN forecast_issues i ON i.issue_id = e.issue_id
         WHERE i.office = ? AND i.kind IN (SELECT value FROM json_each(?)) AND i.issued_at >= ? AND i.issued_at < ?
           AND e.place IN (SELECT value FROM json_each(?)) AND e.element IN ('weather_code', 'pop', 'temp_max', 'temp_min')
           AND e.valid_from >= ? AND e.valid_from < ?`,
      )
      .bind(places.office, kinds, iFrom, iTo, JSON.stringify([places.office, places.area, places.point]), jst(addDays(from, -1)), jst(addDays(to, 1)))
      .all<HistoryEntry>()
  ).results;
  const logs = (
    await db
      .prepare("SELECT target, lead, type_id, matched, forecast, observed, big_miss FROM forecast_type_log WHERE station = ? AND target >= ? AND target <= ?")
      .bind(STATION, from, to)
      .all<LogRow>()
  ).results;
  const rows = { issues, entries };
  const explainAt = new Map<string, ReturnType<typeof leadExplain>>();
  const cases: TypeCase[] = [];
  for (const t of days)
    for (let L = 1; L <= 7; L++) {
      const D = addDays(t, -L);
      let ex = explainAt.get(D);
      if (!ex) explainAt.set(D, (ex = leadExplain(rows, jst(addDays(D, 1)))));
      const mine = logs.filter((r) => r.target === t && r.lead === L);
      const first = mine[0];
      cases.push({
        target: t,
        lead: L,
        explain: ex(t, L),
        logged: first ? (JSON.parse(first.forecast) as LeadForecast) : null,
        types: mine.map((r) => ({ id: r.type_id, matched: r.matched === 1, bigMiss: r.big_miss == null ? null : r.big_miss === 1 })),
        observed: mine.find((r) => r.observed)?.observed ? JSON.parse(mine.find((r) => r.observed)!.observed!) : null,
      });
    }
  return { from, to, cases };
}
