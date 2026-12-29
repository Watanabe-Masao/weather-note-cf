// 今日の札（worker/src/cards/）が受け取る事実を、D1 から読んで集める。ここでは読むだけで、何も決めない。
// - 観測：daily_recent（dailyRecent.ts、いまは高知だけ）の今日と前の日。気象庁の表の行と速報の行の 2 つがある日は、最高の採り方
//   （src/data/authority.ts：表が上、表に値が無ければ速報で埋める）で 1 つにする。Worker は画面のコードを読めないので、
//   同じ答えになることは試験（test/card-facts.test.ts）が照らす。
// - 1 時間ごと：同じ表の速報の行が持つ、毎正時の観測（おとといから今日ここまで）。
// - 夜：同じ行の、31 日前からの夕方から朝までの気温だけ。
// - 10 分ごと：同じ行が持つ、昨日の気温と、日の最高・最低の出た時刻。
// - 予報：気象庁の発表の日ごとの値（forecastHistory.ts の forecastOfficial）。
// - 過ぎた日：日ごとの記録の表（dailyHistory.ts、1978 年から）と、そのあとの日の daily_recent。同じ日は、気象庁の表の行を採り、無ければ締まった速報の値。
//   昨日だけは、露点の一日の平均（計算して保存する値の表 computedItems.ts の dew.day）も入れる。
//   表は 1 日に何度も変わらないので、読んだ物を同じ起動の中で PAST_KEEP_MS だけ使い回す（読むのは約 1.8 万行）。
// 残していない地点・表がまだ無いときは空のまま（その札が出ないだけ）。読めなかったときも空にして、わけを呼ぶ側に渡す。
import { addDays, jstToday } from "../../shared/dates";
import { type Clock, clockOf, type Day, dayOf, type PastDay, type SeenDay, type StationId, type TenDay } from "../../shared/facts";
import type { OfficialDay } from "../../shared/jmaOfficial";
import { STATION_PLACES } from "../../shared/stationPlaces";
import type { Quality, WeatherRow } from "../../shared/types";
import type { Db } from "./accounts/types";
import { computedItemsOf, STATION as COMPUTED_STATION } from "./computedItems";
import { ensureDailyHistorySchema } from "./dailyHistory";
import { ensureDailyRecentSchema } from "./dailyRecent";
import { forecastOfficial } from "./forecastHistory";

/** 読む日の数（続きを数えるのに要る 8 日より長く）。 */
export const RECENT_DAYS = 10;

/** 同じ日の 2 つの行から、最高を採る行。 */
export const maxRowOf = (page: SeenDay | undefined, quick: SeenDay | undefined): SeenDay | undefined => (typeof page?.row.max === "number" ? page : (quick ?? page));

async function recentDays(db: Db, station: StationId, today: Day): Promise<SeenDay[]> {
  await ensureDailyRecentSchema(db);
  const { results } = await db
    .prepare("SELECT date, provider, row, observed_to FROM daily_recent WHERE station = ? AND date > ? AND date <= ? ORDER BY date")
    .bind(station, addDays(today, -RECENT_DAYS), today)
    .all<{ date: string; provider: string; row: string; observed_to: string | null }>();
  const seen = (date: string, provider: string): SeenDay | undefined => {
    const r = results.find((x) => x.date === date && x.provider === provider);
    return r && { row: JSON.parse(r.row) as WeatherRow, observed_to: r.observed_to == null ? null : clockOf(Date.parse(r.observed_to)) };
  };
  return [...new Set(results.map((r) => r.date))].flatMap((d) => maxRowOf(seen(d, "JMA"), seen(d, "JMA-recent")) ?? []);
}

/** 1 時間ごとの観測を読む日の数（昨日の雨が、前の日や今日へ続くかを見るので、おとといから）。 */
const HOUR_DAYS = 2;
async function recentHours(db: Db, station: StationId, today: Day): Promise<WeatherRow[]> {
  await ensureDailyRecentSchema(db);
  const { results } = await db
    .prepare("SELECT hours FROM daily_recent WHERE station = ? AND provider = 'JMA-recent' AND hours IS NOT NULL AND date >= ? AND date <= ? ORDER BY date")
    .bind(station, addDays(today, -HOUR_DAYS), today)
    .all<{ hours: string }>();
  return results.flatMap((r) => JSON.parse(r.hours) as WeatherRow[]);
}

/** 夜の気温を読む日の数（夜の冷え方が、今朝までと前の 30 夜を比べるので、31 日前の夕方から）。 */
const NIGHT_DAYS = 31;
/** 夕方の始まりと朝の終わり（時）。日数も時刻も、足りなければ札が出ないので、test/card-facts.test.ts が札まで通して照らす。 */
const NIGHT = { from: 17, until: 9 } as const;
/** 夕方から朝まで（17〜24 時と 1〜9 時）の気温だけの、1 時間ごとの行。日数が多いので、ほかの項目は D1 の中で落としてから受け取る。 */
async function nightHours(db: Db, station: StationId, today: Day): Promise<WeatherRow[]> {
  await ensureDailyRecentSchema(db);
  const { results } = await db
    .prepare(
      `SELECT r.date AS date, json_extract(h.value, '$.n') AS n, json_extract(h.value, '$.temp') AS temp, json_extract(h.value, '$.quality.temp') AS quality
       FROM daily_recent r, json_each(r.hours) h
       WHERE r.station = ? AND r.provider = 'JMA-recent' AND r.hours IS NOT NULL AND r.date >= ? AND r.date <= ? AND (json_extract(h.value, '$.n') >= ? OR json_extract(h.value, '$.n') <= ?)
       ORDER BY r.date, n`,
    )
    .bind(station, addDays(today, -NIGHT_DAYS), today, NIGHT.from, NIGHT.until)
    .all<{ date: string; n: number; temp: number | null; quality: Quality | null }>();
  return results.map(({ date, n, temp, quality }): WeatherRow => ({ date, n, type: "actual", provider: "JMA-recent", provisional: true, raw: {}, quality: { temp: quality ?? "missing" }, temp }));
}

/** 昨日の 10 分ごとの気温。 */
async function yesterdayTen(db: Db, station: StationId, today: Day): Promise<TenDay[]> {
  await ensureDailyRecentSchema(db);
  const r = await db.prepare("SELECT ten FROM daily_recent WHERE station = ? AND provider = 'JMA-recent' AND ten IS NOT NULL AND date = ?").bind(station, addDays(today, -1)).first<{ ten: string }>();
  return r ? [JSON.parse(r.ten) as TenDay] : [];
}

const PAST_KEEP_MS = 30 * 60_000;
const ITEMS = ["max", "min", "rain", "sun"] as const;
const pastKept = new WeakMap<Db, Map<string, { at: number; days: PastDay[] }>>();
/** 日ごとの記録の表の全部の日（1978 年から、確定した月まで）。資料不足の値は null。 */
async function historyDays(db: Db, station: StationId, now: Clock): Promise<PastDay[]> {
  const kept = pastKept.get(db)?.get(station);
  if (kept && now >= kept.at && now - kept.at < PAST_KEEP_MS) return kept.days;
  await ensureDailyHistorySchema(db);
  const { results } = await db
    .prepare(`SELECT date, ${ITEMS.map((k) => `CASE WHEN json_extract(row, '$.quality.${k}') = 'insufficient' THEN NULL ELSE ${k} END AS ${k}`).join(", ")} FROM daily_history WHERE station = ? ORDER BY date`)
    .bind(station)
    .all<{ date: string; max: number | null; min: number | null; rain: number | null; sun: number | null }>();
  const days = results.map(({ date, max, min, rain, sun }): PastDay => ({ date, max, min, rain, sun, from: "table" }));
  if (!pastKept.has(db)) pastKept.set(db, new Map());
  pastKept.get(db)!.set(station, { at: now, days });
  return days;
}
/** 速報の値のうち、一日が締まった物だけ（最高・最低は 24 時の記録から、雨と日照は 24 時間そろった物）。 */
const closedOf = (row: WeatherRow, k: (typeof ITEMS)[number]): number | null =>
  row.quality?.[k] === "normal" && (k === "rain" || k === "sun" || (row.coverage as Record<string, { of?: string }> | undefined)?.[k]?.of === "day") && typeof row[k] === "number" ? row[k] : null;
async function pastDays(db: Db, station: StationId, today: Day, now: Clock): Promise<PastDay[]> {
  const old = await historyDays(db, station, now);
  await ensureDailyRecentSchema(db);
  const { results } = await db
    .prepare("SELECT date, provider, row FROM daily_recent WHERE station = ? AND date > ? AND date < ? ORDER BY date, provider DESC")
    .bind(station, old.at(-1)?.date ?? "", today)
    .all<{ date: string; provider: string; row: string }>();
  // 同じ日は速報（JMA-recent）→ 気象庁の表（JMA）の順に来るので、表の行があればそれが残る。
  const since = new Map(
    results.map((r): [string, PastDay] => {
      const row = JSON.parse(r.row) as WeatherRow;
      const table = r.provider === "JMA";
      const v = (k: (typeof ITEMS)[number]) => (!table ? closedOf(row, k) : typeof row[k] === "number" && row.quality?.[k] !== "insufficient" ? row[k] : null);
      return [r.date, { date: r.date, max: v("max"), min: v("min"), rain: v("rain"), sun: v("sun"), from: table ? "table" : "quick" }];
    }),
  );
  return [...old.filter((d) => d.date < today), ...since.values()];
}

/** 昨日の露点の一日の平均。まだ計算していない（朝 6 時まで）・欠けのある日は空。 */
async function yesterdayDew(db: Db, station: StationId, today: Day): Promise<number[]> {
  if (station !== COMPUTED_STATION) return [];
  const date = addDays(today, -1);
  return (await computedItemsOf(db, ["dew.day"], date, date)).rows.flatMap((r) => r.vals[0] ?? []);
}

export async function cardFacts(db: Db | undefined, station: StationId, now: Clock, failed: (why: string) => void) {
  const today = dayOf(jstToday(now));
  const read = async <T>(what: () => Promise<readonly T[]>): Promise<readonly T[]> => {
    try {
      return await what();
    } catch (e) {
      failed(String(e));
      return [];
    }
  };
  const kept = db && STATION_PLACES[station] ? db : null;
  const nowIso = `${new Date(now + 9 * 3_600_000).toISOString().slice(0, 19)}+09:00`;
  const [recent, hours, nights, ten, ahead, days, dew] = kept
    ? await Promise.all([
        read<SeenDay>(() => recentDays(kept, station, today)),
        read<WeatherRow>(() => recentHours(kept, station, today)),
        read<WeatherRow>(() => nightHours(kept, station, today)),
        read<TenDay>(() => yesterdayTen(kept, station, today)),
        read<OfficialDay>(async () => {
          const r = await forecastOfficial(kept, station, today, nowIso);
          return r.supported ? r.days : [];
        }),
        read<PastDay>(() => pastDays(kept, station, today, now)),
        read<number>(() => yesterdayDew(kept, station, today)),
      ])
    : [[], [], [], [], [], [], []];
  const past = days.map((d): PastDay => (dew.length && d.date === addDays(today, -1) ? { ...d, dew: dew[0] } : d));
  return { today, station, now, recent, hours, nights, ten, ahead, past };
}
