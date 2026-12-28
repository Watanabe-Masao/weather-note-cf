// 乾燥注意報の仮説の記録（shared/dryAdvisory.ts、2026-12-29）。日本時間の 3 時台に 1 回、残してある電文と観測を読むだけで、取得は増やさない。
//   ① きのうまでの 7 日のうち、まだ見ていない日に高知市の乾燥注意報が出ていたか（VPWW53。昼 9〜18 時のうち 3 時間以上）
//   ② 出ていた日の、予想の実効湿度・最小湿度（VPWP50 の「乾燥」。その日の 9 時までに出た、いちばん新しい値）
//   ③ 気象庁の日ごとの表に値が出たら、実際の最小湿度と、計算した実効湿度
// 出典：気象庁（防災情報XML、過去の気象データ検索）。
import { DRY_LINES, dryAirOf } from "../../shared/dryAir";
import { addDays, jstToday } from "../../shared/dates";
import { DRY_ADVISORY_FROM, type DryAdvisoryDay, dryAdvisorySummary } from "../../shared/dryAdvisory";
import type { WeatherRow } from "../../shared/types";
import type { Db } from "./accounts/types";
import { ensureDailyHistorySchema } from "./dailyHistory";
import { ensureDailyRecentSchema } from "./dailyRecent";
import { doneOnce } from "./once";
import type { Bucket } from "./r2Archive";
import { gunzip } from "./r2Files";
import { ensureWarningSchema } from "./warningArchive";
import { ensureWarningOutlookSchema } from "./warningOutlook";
import { KOCHI_CITY, readWarning } from "./warningRead";

const STATION = "47893";
const RUN_HOUR_JST = 3;
const LOOK_BACK = 7;
/** これより長く VPWW53 が無ければ、注意報の有無を決めない。 */
const STALE_DAYS = 45;
const DRY_KIND = "乾燥注意報";
const [DAY_FROM, DAY_TO, NEED_HOURS] = [9, 18, 3];

export const DRY_ADVISORY_SCHEMA = [
  // advised：その日に注意報が出ていたか（出ていない日も、見た印として残す）。
  `CREATE TABLE IF NOT EXISTS dry_advisory_log (
    date TEXT PRIMARY KEY,
    advised INTEGER NOT NULL,
    expected_effective REAL,
    expected_minimum REAL,
    expected_issued_at TEXT,
    actual_effective REAL,
    actual_minimum REAL,
    judged_at TEXT NOT NULL,
    checked_at TEXT
  )`,
];
const done = new WeakSet<Db>();
export function ensureDryAdvisorySchema(db: Db): Promise<void> {
  return doneOnce(done, db, async () => {
    for (const q of DRY_ADVISORY_SCHEMA) await db.prepare(q).run();
  });
}

const hourIn = (date: string, at: string) => (Date.parse(at) - Date.parse(`${date}T00:00:00+09:00`)) / 3_600_000;

/** 発表の順に並べた「その時から出ているか」から、昼に出ていた時間の合計で決める。最初の発表より前は、出ていないと見る。 */
export function advisedOn(date: string, states: readonly { at: string; on: boolean }[]): boolean {
  let hours = 0;
  states.forEach((s, i) => {
    if (!s.on) return;
    const next = states[i + 1];
    hours += Math.max(0, Math.min(DAY_TO, next ? hourIn(date, next.at) : DAY_TO) - Math.max(DAY_FROM, hourIn(date, s.at)));
  });
  return hours >= NEED_HOURS;
}

/** VPWP50 から、高知市のその日の予想の実効湿度・最小湿度（%）。欄が「値なし」なら null。 */
export function expectedDryness(xml: string, date: string): { effective: number; minimum: number } | null {
  const block = [...xml.matchAll(/<TimeSeriesInfo>([\s\S]*?)<\/TimeSeriesInfo>/g)].map((m) => m[1]!).find((b) => b.includes("乾燥危険度"));
  const ref = block && [...block.matchAll(/<TimeDefine timeId="(\d+)">\s*<DateTime>([^<]*)/g)].find((m) => m[2]!.slice(0, 10) === date)?.[1];
  const item = block && [...block.matchAll(/<Item>([\s\S]*?)<\/Item>/g)].map((m) => m[1]!).find((it) => it.includes(`<Code>${KOCHI_CITY}</Code>`));
  if (!ref || !item) return null;
  const read = (type: string) => {
    for (const [, attrs, v] of item.matchAll(/<jmx_eb:Humidity\b([^>]*?)(?:\/>|>([^<]*)<)/g)) {
      if (attrs!.includes(`refID="${ref}"`) && attrs!.includes(`type="${type}"`)) return v && Number.isFinite(Number(v)) ? Number(v) : null;
    }
    return null;
  };
  const [effective, minimum] = [read("実効湿度"), read("最小湿度")];
  return effective === null || minimum === null ? null : { effective, minimum };
}

async function advised(db: Db, date: string): Promise<boolean> {
  // その日の 9 時より前のいちばん新しい 1 通と、18 時までの全部。VPWW53 は発表のたびに、その時点の全部の種類がそろう。
  const q = "SELECT issued_at, xml FROM warning_telegrams WHERE office = '390000' AND kind = 'VPWW53' AND ";
  const [start, end] = [`${date}T09:00:00+09:00`, `${date}T18:00:00+09:00`];
  const before = await db.prepare(`${q}issued_at < ? ORDER BY issued_at DESC LIMIT 1`).bind(start).all<{ issued_at: string; xml: string }>();
  const during = await db.prepare(`${q}issued_at >= ? AND issued_at < ? ORDER BY issued_at`).bind(start, end).all<{ issued_at: string; xml: string }>();
  // VPWW53 は、いつか新しい形（Ｒ０６）に替わって出なくなる。そのとき「出ていない」と記録し続けないよう、止まってわけを残す。
  const last = before.results[0] ?? during.results[0];
  if (!last || hourIn(date, last.issued_at) < -24 * STALE_DAYS) throw new Error(`VPWW53 が ${STALE_DAYS} 日以上無い（${date}）`);
  const states = [...before.results, ...during.results].flatMap((r) => {
    const city = readWarning(r.xml).city;
    return city ? [{ at: r.issued_at, on: city.some((k) => k.name === DRY_KIND && k.status !== "解除") }] : [];
  });
  return advisedOn(date, states);
}

async function expected(db: Db, bucket: Bucket | undefined, date: string): Promise<DryAdvisoryDay["expected"]> {
  if (!bucket) return null;
  const { results } = await db
    .prepare("SELECT issued_at, r2_key FROM warning_outlook_telegrams WHERE office = '390000' AND kind = 'VPWP50' AND issued_at >= ? AND issued_at <= ? ORDER BY issued_at DESC LIMIT 6")
    .bind(`${addDays(date, -1)}T00:00:00+09:00`, `${date}T09:00:00+09:00`)
    .all<{ issued_at: string; r2_key: string }>();
  for (const r of results) {
    const kept = await bucket.get(r.r2_key);
    const got = kept && expectedDryness(new TextDecoder().decode(await gunzip(new Uint8Array(await kept.arrayBuffer()))), date);
    if (got) return { ...got, issuedAt: r.issued_at };
  }
  return null;
}

/** 気象庁の日ごとの表の行だけ（速報は使わない）。 */
async function pageDays(db: Db, from: string, to: string): Promise<Map<string, WeatherRow>> {
  const { results } = await db
    .prepare("SELECT date, row FROM daily_history WHERE station = ? AND date BETWEEN ? AND ? UNION ALL SELECT date, row FROM daily_recent WHERE station = ? AND provider = 'JMA' AND date BETWEEN ? AND ?")
    .bind(STATION, from, to, STATION, from, to)
    .all<{ date: string; row: string }>();
  return new Map(results.map((r) => [r.date, JSON.parse(r.row) as WeatherRow]));
}

export async function runDryAdvisory(db: Db, bucket: Bucket | undefined, now: number, force = false): Promise<void> {
  if (!force && new Date(now + 9 * 3_600_000).getUTCHours() !== RUN_HOUR_JST) return;
  await Promise.all([ensureDryAdvisorySchema(db), ensureWarningSchema(db), ensureWarningOutlookSchema(db), ensureDailyHistorySchema(db), ensureDailyRecentSchema(db)]);
  const at = new Date(now).toISOString();
  const today = jstToday(now);
  for (let i = LOOK_BACK; i > 0; i--) {
    const date = addDays(today, -i);
    if (date < DRY_ADVISORY_FROM || (await db.prepare("SELECT 1 FROM dry_advisory_log WHERE date = ?").bind(date).first())) continue;
    const on = await advised(db, date);
    const e = on ? await expected(db, bucket, date) : null;
    await db
      .prepare("INSERT OR IGNORE INTO dry_advisory_log (date, advised, expected_effective, expected_minimum, expected_issued_at, judged_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(date, on ? 1 : 0, e?.effective ?? null, e?.minimum ?? null, e?.issuedAt ?? null, at)
      .run();
  }
  const open = (await db.prepare("SELECT date FROM dry_advisory_log WHERE advised = 1 AND checked_at IS NULL ORDER BY date LIMIT 20").all<{ date: string }>()).results;
  for (const { date } of open) {
    const from = addDays(date, -DRY_LINES.days);
    const rows = await pageDays(db, from, date);
    const past = Array.from({ length: DRY_LINES.days }, (_, i) => rows.get(addDays(from, i)) ?? null);
    const dry = dryAirOf(rows.get(date) ?? null, past);
    if (dry) await db.prepare("UPDATE dry_advisory_log SET actual_effective = ?, actual_minimum = ?, checked_at = ? WHERE date = ?").bind(dry.effective, dry.minimum, at, date).run();
  }
}

export async function dryAdvisoryState(db: Db) {
  await ensureDryAdvisorySchema(db);
  const { results } = await db
    .prepare("SELECT date, expected_effective AS ee, expected_minimum AS em, expected_issued_at AS ei, actual_effective AS ae, actual_minimum AS am FROM dry_advisory_log WHERE advised = 1 ORDER BY date")
    .all<{ date: string; ee: number | null; em: number | null; ei: string | null; ae: number | null; am: number | null }>();
  return dryAdvisorySummary(
    results.map((r) => ({
      date: r.date,
      expected: r.ee === null || r.em === null ? null : { effective: r.ee, minimum: r.em, issuedAt: r.ei ?? "" },
      actual: r.ae === null || r.am === null ? null : { effective: r.ae, minimum: r.am },
    })),
  );
}
