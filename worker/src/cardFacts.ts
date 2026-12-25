// 今日の札（worker/src/cards/）が受け取る事実を、D1 から読んで集める。ここでは読むだけで、何も決めない。
// - 観測：daily_recent（dailyRecent.ts、いまは高知だけ）の今日と前の日。気象庁の表の行と速報の行の 2 つがある日は、最高の採り方
//   （src/data/authority.ts：表が上、表に値が無ければ速報で埋める）で 1 つにする。Worker は画面のコードを読めないので、
//   同じ答えになることは試験（test/card-facts.test.ts）が照らす。
// - 予報：気象庁の発表の日ごとの値（forecastHistory.ts の forecastOfficial）。
// 残していない地点・表がまだ無いときは空のまま（その札が出ないだけ）。読めなかったときも空にして、わけを呼ぶ側に渡す。
import { addDays, jstToday } from "../../shared/dates";
import { type Clock, clockOf, type Day, dayOf, type SeenDay, type StationId } from "../../shared/facts";
import type { OfficialDay } from "../../shared/jmaOfficial";
import { STATION_PLACES } from "../../shared/stationPlaces";
import type { WeatherRow } from "../../shared/types";
import type { Db } from "./accounts/types";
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
  const [recent, ahead] = kept
    ? await Promise.all([
        read<SeenDay>(() => recentDays(kept, station, today)),
        read<OfficialDay>(async () => {
          const r = await forecastOfficial(kept, station, today, nowIso);
          return r.supported ? r.days : [];
        }),
      ])
    : [[], []];
  return { today, station, now, recent, ahead };
}
