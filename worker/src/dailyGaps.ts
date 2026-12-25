// 日ごとの観測の欠けの点検（12/22 渡辺さん、提案書「日ごとの観測の欠けを確かめる見張り」段1）。数えるだけで、値も取り直しも変えない。
//
// 日ごとの記録の表（dailyHistory.ts の daily_history）の全期間について、1日×1項目ごとの欠けを6種類に分けて数える。
// 分け方の正本は shared/availability.ts の observedGap。気象庁への取得は増えない（表に残した元の文字と、見つかった列を読む）。
// - 値がそろっている日は D1 の中で数え、値が空の日と資料不足の日の行だけを受け取る。
// - 値のある日（D1 が数える）＋6種類（observedGap が数える）＝予定の日数。別々に数えるので、数え忘れ・二重の数えがあれば合わない。
// - まだ一度も試していない月は、欠けに入れず「これから取る」として別に出す（過去の月を順に埋めている途中のため）。
// - 表に入るのは終わった月だけなので、まだ入らない今月は、ページを1日1回だけ読んで同じ判定を当てる（checkOpenMonth、段4）。読んだ行は今月の日ごとの値の表へ（dailyRecent.ts、12/23）。
// - 平均気温か降水量の列が見つからない月は、表ごと断るので行が入らない。最後の失敗の記録がその断りなら「読めない」に数える。
import { OBS_GAP, OBS_GAP_FIELDS, OBS_GAPS, type ObsGap, type ObsGapField, observedGap } from "../../shared/availability";
import { addDays, daysOfMonth, jstToday, lastDayOfMonth } from "../../shared/dates";
import type { Station, WeatherRow } from "../../shared/types";
import type { Db } from "./accounts/types";
import { defaultFetch, ensureDailyHistorySchema, type Fetcher, HISTORY_STATIONS, historyMonths, openMonth, type UnreadableDays, unreadableDays } from "./dailyHistory";
import { savePageDays } from "./dailyRecent";
import { parseTable, TABLE_CHANGED, tableUrl } from "./jma-tables";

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
/** まだ表に入らない今月の点検の結果（最後に読めた回）。 */
export interface MonthCheck {
  /** 見た日の範囲（月の1日から、読んだ日の前の日まで）と日数。 */
  from: string;
  to: string;
  days: number;
  items: DailyGapItem[];
  bad: DailyGapSpan[];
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
  /** 今月の点検（from〜to の外。上の数には入れない）。まだ一度も読めていなければ無い。 */
  month?: MonthCheck;
}

/** 値があって使える日を D1 の中で数える（資料不足は除く）。 */
const haveSql = OBS_GAP_FIELDS.map(
  (f) => `SUM(CASE WHEN ${f} IS NULL THEN 0 WHEN instr(row, '"insufficient"') = 0 THEN 1 WHEN json_extract(row, '$.quality.${f}') = 'insufficient' THEN 0 ELSE 1 END) AS ${f}`,
).join(", ");

/** 欠けの数えと、正当でない日の控え。 */
function tally() {
  const count = new Map<ObsGapField, Record<ObsGap, number>>(OBS_GAP_FIELDS.map((f) => [f, Object.fromEntries(OBS_GAPS.map((k) => [k, 0])) as Record<ObsGap, number>]));
  const found: DailyGapSpan[] = [];
  return {
    /** 1日の欠けを数え、正当でないものを控える。 */
    add(date: string, gaps: [ObsGapField, ObsGap][], error?: string | null) {
      const bad = new Map<ObsGap, ObsGapField[]>();
      for (const [f, k] of gaps) {
        count.get(f)![k]++;
        if (OBS_GAP[k].justified === false) bad.set(k, [...(bad.get(k) ?? []), f]);
      }
      for (const [kind, fields] of bad) found.push({ from: date, to: date, kind, fields, ...(error ? { error } : {}) });
    },
    items: (have: (f: ObsGapField) => number): DailyGapItem[] =>
      OBS_GAP_FIELDS.map((field) => {
        const gaps = count.get(field)!;
        const n = have(field);
        return { field, have: n, gaps, sum: n + OBS_GAPS.reduce((a, k) => a + gaps[k], 0) };
      }),
    bad: () => spans(found),
  };
}
const gapsOf = (row: WeatherRow, today: string) =>
  OBS_GAP_FIELDS.flatMap((f): [ObsGapField, ObsGap][] => {
    const k = observedGap(row, f, today);
    return k ? [[f, k]] : [];
  });

/**
 * まだ表に入らない今月のページを読み、前の日までに同じ判定を当てる。気象庁への取得は1日1回だけ（失敗しても、その日はもう読まない）。
 * 日の区切りは取り込みと同じ UTC（日本時間の9時）なので、前の日の値が出そろったころに読む。結果は取得の記録に、読んだ行は daily_recent に残す。
 */
export async function checkOpenMonth(db: Db, stations: readonly Station[], now = Date.now(), get: Fetcher = defaultFetch): Promise<{ checked: number; failed: number }> {
  await ensureDailyHistorySchema(db);
  const at = new Date(now).toISOString();
  const day = at.slice(0, 10);
  const month = openMonth(day);
  const upTo = addDays(day, -1);
  const days = daysOfMonth(month).filter((d) => d <= upTo);
  let checked = 0;
  let failed = 0;
  for (const s of stations) {
    let read: WeatherRow[] = [];
    if (!(HISTORY_STATIONS as readonly string[]).includes(s.blockNo)) continue;
    if (await db.prepare("SELECT 1 AS x FROM daily_history_fetch_log WHERE station = ? AND at >= ? AND month_check IS NOT NULL LIMIT 1").bind(s.blockNo, day).first()) continue;
    const log = (ok: boolean, rows: number, error: string | null, unreadable: UnreadableDays | null, check: MonthCheck | null) =>
      db
        .prepare("INSERT OR REPLACE INTO daily_history_fetch_log (at, station, month, ok, rows, fixed, error, unreadable, month_check) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)")
        .bind(at, s.blockNo, month, ok ? 1 : 0, rows, error, unreadable && JSON.stringify(unreadable), JSON.stringify(check ?? {}))
        .run();
    try {
      const [y, m] = month.split("-").map(Number);
      const r = await get(tableUrl(s, y, m));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      // 今日とこれからの日は、ページに空欄の行だけがある。前の日までを見る。
      const rows = parseTable(await r.text())
        .map((row): WeatherRow => ({ ...row, date: `${month}-${String(row.n).padStart(2, "0")}`, type: "actual", provider: "JMA" }))
        .filter((x) => x.date <= upTo);
      const dates = new Set(rows.map((x) => x.date));
      if (rows.length !== days.length || !days.every((d) => dates.has(d))) throw new Error(`日がそろわない（${rows.length}/${days.length}）`);
      const t = tally();
      const today = jstToday(now);
      for (const row of rows) t.add(row.date, gapsOf(row, today));
      const items = t.items((f) => rows.filter((row) => observedGap(row, f, today) == null).length);
      await log(true, rows.length, null, unreadableDays(rows), { from: days[0], to: days[days.length - 1], days: days.length, items, bad: t.bad() });
      read = rows;
      checked++;
    } catch (e) {
      await log(false, 0, String(e instanceof Error ? e.message : e).slice(0, 300), null, null);
      failed++;
    }
    // 点検の外で残す：保存の失敗を、ページが読めなかったことにしない（段の失敗として cron_runs に残る）。
    await savePageDays(db, s.blockNo, read, at);
  }
  return { checked, failed };
}

/** いちばん新しい、読めた今月の点検。 */
async function lastMonthCheck(db: Db, station: string): Promise<MonthCheck | undefined> {
  const r = await db.prepare("SELECT month_check FROM daily_history_fetch_log WHERE station = ? AND ok = 1 AND month_check IS NOT NULL ORDER BY at DESC LIMIT 1").bind(station).first<{ month_check: string }>();
  return r ? (JSON.parse(r.month_check) as MonthCheck) : undefined;
}

async function auditStation(db: Db, station: string, now: number): Promise<DailyGaps> {
  // 取ってよい月は取り込み（collectDailyHistory）と同じ日付で、公表待ちの線は日本時間の今日で決める。
  const months = historyMonths(new Date(now).toISOString().slice(0, 10));
  const today = jstToday(now);
  const first = `${months[0]}-01`;
  const last = lastDayOfMonth(months[months.length - 1]);
  const got = new Map(
    (await db.prepare("SELECT substr(date, 1, 7) AS m, COUNT(*) AS n FROM daily_history WHERE station = ? AND date BETWEEN ? AND ? GROUP BY m").bind(station, first, last).all<{ m: string; n: number }>()).results.map((r) => [r.m, r.n]),
  );
  // 今月の点検（month_check）は表に入れる試しではないので数えない。
  // 月ごとの、いちばん新しい試しのわけ（SQLite は MAX と同じ行の error を返す）。
  const tried = new Map(
    (await db.prepare("SELECT month, MAX(at) AS at, error FROM daily_history_fetch_log WHERE station = ? AND month_check IS NULL GROUP BY month").bind(station).all<{ month: string; at: string; error: string | null }>()).results.map((r) => [r.month, r.error]),
  );

  const t = tally();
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
    for (const d of all) if (!rows.has(d)) t.add(d, whole(!n && error === TABLE_CHANGED ? "unreadable" : observedGap(null, "temp", today)!), error);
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
    for (const r of page) t.add(r.date, gapsOf(JSON.parse(r.row) as WeatherRow, today));
    if (page.length < PAGE) break;
    after = page[page.length - 1].date;
  }

  const bad = t.bad();
  const month = await lastMonthCheck(db, station);
  return {
    station,
    from: seen.length ? `${seen[0]}-01` : null,
    to: seen.length ? lastDayOfMonth(seen[seen.length - 1]) : null,
    days,
    items: t.items((f) => have?.[f] ?? 0),
    toTake,
    bad: bad.slice(0, GAP_LIST_MAX),
    badCount: bad.length,
    // 表に入った月は上の数に入っているので、二重に出さない
    ...(month && month.from > last ? { month } : {}),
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

/** 毎時の見張り（shared/healthJudge.ts）に渡す形。/api/health は公開なので、失敗の文言は入れない（月・項目・日数だけ）。 */
export interface DailyGapWatch {
  /** いちばん新しい取得で「読めない」日のあった月（新しい順）。days が null は、表ごと読めなかった月。 */
  unreadable: { month: string; days: UnreadableDays | null }[];
  /** 日のそろっていない月のうち、取得が失敗し続けている月（新しい順）と、続けて失敗し始めた時刻。 */
  missing: { month: string; since: string }[];
  /** 最後の週の点検と、そのあとの月の今月の点検で「原因が不明」だった項目×日の数と、いちばん新しい日。どちらの結果もまだ無ければ null。 */
  unexplained: { count: number; latest: string | null } | null;
}

/** 毎時の見張りの材料：取得の記録（月ごとの最後の結果）と、最後の週の点検の結果（weekly）。日ごとの行は全期間を読まない。 */
export async function dailyGapWatch(db: Db, weekly: DailyGaps[] | undefined): Promise<DailyGapWatch | null> {
  const out: DailyGapWatch = { unreadable: [], missing: [], unexplained: null };
  const seen: Pick<DailyGaps, "items" | "bad">[] = [...(weekly ?? [])];
  try {
    for (const station of HISTORY_STATIONS) {
      const log = (
        await db.prepare("SELECT month, at, ok, error, unreadable FROM daily_history_fetch_log WHERE station = ? ORDER BY at").bind(station).all<{ month: string; at: string; ok: number; error: string | null; unreadable: string | null }>()
      ).results;
      // 月ごとの、最後に読んだ結果（読めない日の数。表ごと読めなければ null）と、続けて失敗し始めた時刻（最後に取れたあとの最初の失敗）。
      // 通信の失敗は、ページを読んでいないので「読めない」を取り消さない（取り消すと、直っていないのに「直りました」と知らせる）。
      const last = new Map<string, { since: string | null; unreadable: UnreadableDays | null | undefined }>();
      for (const r of log) {
        const prev = last.get(r.month);
        const unreadable = r.ok ? (r.unreadable ? (JSON.parse(r.unreadable) as UnreadableDays) : undefined) : r.error === TABLE_CHANGED ? null : prev?.unreadable;
        last.set(r.month, { since: r.ok ? null : (prev?.since ?? r.at), unreadable });
      }
      const failing: { month: string; since: string }[] = [];
      for (const [month, r] of last) {
        if (r.unreadable !== undefined) out.unreadable.push({ month, days: r.unreadable });
        else if (r.since) failing.push({ month, since: r.since });
      }
      // 今月の点検は、週の点検がその月を数えるまで使う（表に入ってから次の週の点検までの間に、知らせが途切れない）
      const month = await lastMonthCheck(db, station);
      const counted = weekly?.find((g) => g.station === station)?.to;
      if (month && !(counted && month.from <= counted)) seen.push(month);
      if (!failing.length) continue;
      // 取り直しに失敗しているだけで、前に取った日がそろっている月は「取れていない」ではない
      const ms = failing.map((x) => x.month).sort();
      const have = new Map(
        (
          await db.prepare("SELECT substr(date, 1, 7) AS m, COUNT(*) AS n FROM daily_history WHERE station = ? AND date BETWEEN ? AND ? GROUP BY m").bind(station, `${ms[0]}-01`, lastDayOfMonth(ms[ms.length - 1])).all<{ m: string; n: number }>()
        ).results.map((r) => [r.m, r.n]),
      );
      out.missing.push(...failing.filter((x) => (have.get(x.month) ?? 0) < daysOfMonth(x.month).length));
    }
  } catch (e) {
    if (/no such (table|column)/i.test(String(e))) return null; // 取り込みがまだ一度も動いていない
    throw e;
  }
  const newest = (a: { month: string }, b: { month: string }) => b.month.localeCompare(a.month);
  out.unreadable.sort(newest);
  out.missing.sort(newest);
  if (seen.length)
    out.unexplained = {
      count: seen.reduce((a, g) => a + g.items.reduce((b, x) => b + x.gaps.unexplained, 0), 0),
      latest: seen.flatMap((g) => g.bad.filter((b) => b.kind === "unexplained").map((b) => b.to)).sort().at(-1) ?? null,
    };
  return out;
}
