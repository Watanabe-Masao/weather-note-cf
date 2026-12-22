// 日ごとの観測の欠けの点検（12/22 渡辺さん、提案書「日ごとの観測の欠けを確かめる見張り」段1）。数えるだけで、値も取り直しも変えない。
//
// 日ごとの記録の表（dailyHistory.ts の daily_history）の全期間について、1日×1項目ごとの欠けを6種類に分けて数える。
// 分け方の正本は shared/availability.ts の observedGap。気象庁への取得は増えない（表に残した元の文字と、見つかった列を読む）。
// - 値がそろっている日は D1 の中で数え、値が空の日と資料不足の日の行だけを受け取る。
// - 値のある日（D1 が数える）＋6種類（observedGap が数える）＝予定の日数。別々に数えるので、数え忘れ・二重の数えがあれば合わない。
// - まだ一度も試していない月は、欠けに入れず「これから取る」として別に出す（過去の月を順に埋めている途中のため）。
// - 平均気温か降水量の列が見つからない月は、表ごと断るので行が入らない。最後の失敗の記録がその断りなら「読めない」に数える。
import { OBS_GAP, OBS_GAP_FIELDS, OBS_GAPS, type ObsGap, type ObsGapField, observedGap } from "../../shared/availability";
import { addDays, daysOfMonth, jstToday, lastDayOfMonth } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import type { Db } from "./accounts";
import { HISTORY_STATIONS, historyMonths } from "./dailyHistory";
import { TABLE_CHANGED } from "./jma-tables";

/** 正当でない日の一覧の長さ（続いた同じ欠けを1件にまとめ、新しい順）。 */
export const GAP_LIST_MAX = 20;
/** 1回に受け取る行の数（表の形が変わって全部の日が空になっても、一度に持たない）。 */
const PAGE = 500;

export interface DailyGapItem {
  field: ObsGapField;
  /** 値があって使える日。 */
  have: number;
  gaps: Record<ObsGap, number>;
  /** have と gaps の合計。予定の日数（days）と同じはず。 */
  sum: number;
}
/** 正当でない欠けの1件：同じ種類・同じ項目が続いた日。 */
export interface DailyGapSpan {
  from: string;
  to: string;
  kind: ObsGap;
  fields: ObsGapField[];
  /** 取得の記録に残った失敗のわけ（行の無い月だけ）。 */
  error?: string;
}
export interface DailyGaps {
  station: string;
  /** 数えた月の、最初の日と最後の日。 */
  from: string | null;
  to: string | null;
  /** 予定の日数（取った月と、取ろうとして取れなかった月の日数）。 */
  days: number;
  items: DailyGapItem[];
  /** まだ一度も試していない月の数。 */
  toTake: number;
  /** 正当でない欠け（新しい順に GAP_LIST_MAX 件）と、全部の件数。 */
  bad: DailyGapSpan[];
  badCount: number;
}

/** 値があって使える日を D1 の中で数える（資料不足は除く）。 */
const haveSql = OBS_GAP_FIELDS.map(
  (f) => `SUM(CASE WHEN ${f} IS NULL THEN 0 WHEN instr(row, '"insufficient"') = 0 THEN 1 WHEN json_extract(row, '$.quality.${f}') = 'insufficient' THEN 0 ELSE 1 END) AS ${f}`,
).join(", ");

async function auditStation(db: Db, station: string, now: number): Promise<DailyGaps> {
  // 取ってよい月は取り込み（collectDailyHistory）と同じ日付で、公表待ちの線は日本時間の今日で決める。
  const months = historyMonths(new Date(now).toISOString().slice(0, 10));
  const today = jstToday(now);
  const first = `${months[0]}-01`;
  const last = lastDayOfMonth(months[months.length - 1]);
  const got = new Map(
    (await db.prepare("SELECT substr(date, 1, 7) AS m, COUNT(*) AS n FROM daily_history WHERE station = ? AND date BETWEEN ? AND ? GROUP BY m").bind(station, first, last).all<{ m: string; n: number }>()).results.map((r) => [r.m, r.n]),
  );
  // 月ごとの、いちばん新しい試しのわけ（SQLite は MAX と同じ行の error を返す）。
  const tried = new Map(
    (await db.prepare("SELECT month, MAX(at) AS at, error FROM daily_history_fetch_log WHERE station = ? GROUP BY month").bind(station).all<{ month: string; at: string; error: string | null }>()).results.map((r) => [r.month, r.error]),
  );

  const count = new Map<ObsGapField, Record<ObsGap, number>>(OBS_GAP_FIELDS.map((f) => [f, Object.fromEntries(OBS_GAPS.map((k) => [k, 0])) as Record<ObsGap, number>]));
  const found: DailyGapSpan[] = [];
  /** 1日の欠けを数え、正当でないものを控える。 */
  const add = (date: string, gaps: [ObsGapField, ObsGap][], error?: string | null) => {
    const bad = new Map<ObsGap, ObsGapField[]>();
    for (const [f, k] of gaps) {
      count.get(f)![k]++;
      if (OBS_GAP[k].justified === false) bad.set(k, [...(bad.get(k) ?? []), f]);
    }
    for (const [kind, fields] of bad) found.push({ from: date, to: date, kind, fields, ...(error ? { error } : {}) });
  };
  const whole = (kind: ObsGap) => OBS_GAP_FIELDS.map((f): [ObsGapField, ObsGap] => [f, kind]);

  let days = 0;
  let toTake = 0;
  const seen: string[] = []; // 数えた月（古い順）
  for (const m of months) {
    const all = daysOfMonth(m);
    const n = got.get(m) ?? 0;
    if (!n && !tried.has(m)) {
      toTake++;
      continue;
    }
    days += all.length;
    seen.push(m);
    if (n === all.length) continue;
    // 行の無い日。月のページは1か月まとめて入れるので、ふつうは月ごと無い（途中で止まれば一部だけ無いこともある）。
    const rows = n ? new Set((await db.prepare("SELECT date FROM daily_history WHERE station = ? AND substr(date, 1, 7) = ?").bind(station, m).all<{ date: string }>()).results.map((r) => r.date)) : new Set<string>();
    const error = tried.get(m);
    for (const d of all) if (!rows.has(d)) add(d, whole(!n && error === TABLE_CHANGED ? "unreadable" : observedGap(null, "temp", today)!), error);
  }

  const have = await db.prepare(`SELECT ${haveSql} FROM daily_history WHERE station = ? AND date BETWEEN ? AND ?`).bind(station, first, last).first<Record<ObsGapField, number | null>>();
  for (let after = ""; ; ) {
    const page = (
      await db
        .prepare(
          `SELECT date, row FROM daily_history WHERE station = ? AND date BETWEEN ? AND ? AND date > ?
           AND (${OBS_GAP_FIELDS.map((f) => `${f} IS NULL`).join(" OR ")} OR instr(row, '"insufficient"') > 0) ORDER BY date LIMIT ${PAGE}`,
        )
        .bind(station, first, last, after)
        .all<{ date: string; row: string }>()
    ).results;
    for (const r of page) {
      const row = JSON.parse(r.row) as WeatherRow;
      add(r.date, OBS_GAP_FIELDS.flatMap((f): [ObsGapField, ObsGap][] => {
        const k = observedGap(row, f, today);
        return k ? [[f, k]] : [];
      }));
    }
    if (page.length < PAGE) break;
    after = page[page.length - 1].date;
  }

  const bad = spans(found);
  return {
    station,
    from: seen.length ? `${seen[0]}-01` : null,
    to: seen.length ? lastDayOfMonth(seen[seen.length - 1]) : null,
    days,
    items: OBS_GAP_FIELDS.map((field) => {
      const gaps = count.get(field)!;
      const n = have?.[field] ?? 0;
      return { field, have: n, gaps, sum: n + OBS_GAPS.reduce((a, k) => a + gaps[k], 0) };
    }),
    toTake,
    bad: bad.slice(0, GAP_LIST_MAX),
    badCount: bad.length,
  };
}

/** 続いた日の同じ欠け（種類・項目・わけが同じ）を1件にまとめ、新しい順に並べる。 */
function spans(found: DailyGapSpan[]): DailyGapSpan[] {
  const open = new Map<string, DailyGapSpan>();
  const out: DailyGapSpan[] = [];
  for (const g of [...found].sort((a, b) => a.from.localeCompare(b.from))) {
    const key = `${g.kind} ${g.fields.join(",")} ${g.error ?? ""}`;
    const prev = open.get(key);
    if (prev && addDays(prev.to, 1) === g.from) {
      prev.to = g.to;
      continue;
    }
    open.set(key, g);
    out.push(g);
  }
  return out.sort((a, b) => b.to.localeCompare(a.to));
}

/** 日ごとの記録の表を持つ地点ごとに点検する（読むだけ）。表がまだ無ければ「no such table」で投げる（呼ぶ側が空にする）。 */
export async function auditDailyGaps(db: Db, now: number): Promise<DailyGaps[]> {
  const out: DailyGaps[] = [];
  for (const s of HISTORY_STATIONS) out.push(await auditStation(db, s, now));
  return out;
}
