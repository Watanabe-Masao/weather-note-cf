// 1か月予報を画面へ（2026-11-30）：残してある地方季節予報の電文（VPCK50、longRangeArchive.ts、R2）のうち、いちばん新しい
// 1か月予報を読んで返す（shared/monthForecast.ts）。VPCK50 には3か月予報なども入るので、新しい順に開いて P1M の電文を探す。
// まだ無い・読めないときは supported: false（画面は何も出さない：無い物を「平年並」と言わない）。
import { isOneMonth, type MonthForecastResponse, parseMonthForecast } from "../../shared/monthForecast";
import { STATION_PLACES } from "../../shared/stationPlaces";
import type { Db } from "./accounts/types";
import { ensureLongRangeSchema } from "./longRangeArchive";
import type { Bucket } from "./r2Archive";
import { gunzip } from "./r2Files";

/** 新しい順に開く電文の数（1か月予報は週1回、3か月予報は月1回なので、これで足りる）。 */
const LOOK = 6;

export async function latestMonthForecast(db: Db, bucket: Bucket | null | undefined, station: string): Promise<MonthForecastResponse> {
  const none: MonthForecastResponse = { v: 1, station, supported: false };
  const place = STATION_PLACES[station];
  if (!place || !bucket) return none;
  await ensureLongRangeSchema(db);
  const rows = await db
    .prepare("SELECT r2_key FROM longrange_telegrams WHERE kind = 'VPCK50' AND office = ? ORDER BY issued_at DESC LIMIT ?")
    .bind(place.longRange.regionOffice, LOOK)
    .all<{ r2_key: string }>();
  for (const r of rows.results) {
    const file = await bucket.get(r.r2_key);
    if (!file) continue;
    const xml = new TextDecoder().decode(await gunzip(new Uint8Array(await file.arrayBuffer())));
    const { problems: _p, ...f } = parseMonthForecast(xml);
    if (!isOneMonth(f) || !f.whole.length) continue;
    return { v: 1, station, supported: true, forecast: f, area: f.area?.name ?? f.whole[0].area };
  }
  return none;
}
