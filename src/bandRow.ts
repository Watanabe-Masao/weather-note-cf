// 時間帯の日の値（rowIn）と、集計の入口に渡す日（aggDayOf）。月・年の概要（src/ui/MonthReview.tsx）から移した（12/15、移すだけ。
// 意味の鍵の再審査の順 2 で、帯の入口の確かめをここに足すため。MonthReview.tsx の行の上限も空く）。
import { SUN_DAY, hoursOf, type SunBandId } from "../shared/timeBands";
import type { WeatherRow } from "../shared/types";
import type { AggDay } from "../shared/wpe/public";
import { isInsufficient } from "../shared/availability";
import { DEFAULT_LAT_LON, nightHour, stationLatLon } from "../shared/sunTimes";
import type { WeatherStore } from "./data/store";
import { num } from "./design/format";
import { mean, sum } from "./monthMath";

/**
 * A day's values over the chosen time bands only (from its hours): rain and sunshine added up, the
 * temperature's mean, highest and lowest. All bands chosen: the day's own row, as recorded.
 */
export function rowIn(store: WeatherStore | null, station: string, date: string, parts: ReadonlySet<SunBandId> | null): WeatherRow | null {
  const row = store?.getDay(station, date).row ?? null;
  if (!parts || !row) return row;
  const h = store?.getHours(station, date);
  if (h?.state !== "ready" || !h.rows.length) return null;
  // 時間帯は太陽基準の8つ（shared/timeBands.ts、2026-11-30）。1時間の値は hoursOf の決まりで入れるので、8つ全部の和は「1日」と同じ。
  const want = [...new Set(SUN_DAY.bands(date, station).filter((b) => parts.has(b.id as SunBandId)).flatMap((b) => hoursOf(b)))];
  const at = new Map(h.rows.filter((r) => r.type !== "forecast").map((r) => [r.n, r] as const)); // 予報の時間は観測の集計に入れない（MK-03・C11）
  // 予定した時刻が 1 つでも欠けた（値が無い・資料不足）項目は null：取れた時間の和を帯の 1 日分の確定の値にしない（12/14 意味の鍵の独立審査
  // MK-03・C10）。null の日は欠けに数えるので月の合計は「少なくとも」、前年との差には入らない。日照の夜の空欄は理由のある空欄なので 0。
  const ok = (r: WeatherRow | undefined, k: string, n: number) => !!r && !isInsufficient(r, k) && (num(r[k]) != null || (k === "sun" && r[k] == null && nightHour(date, n, stationLatLon(station) ?? DEFAULT_LAT_LON)));
  const v = (k: string): number[] | null => (want.every((n) => ok(at.get(n), k, n)) ? want.map((n) => num(at.get(n)![k]) ?? 0) : null);
  const [t, rn, sn, hu, wi, pr] = (["temp", "rain", "sun", "humidity", "wind", "pressure"] as const).map(v);
  // Every value of the band from its hours (humidity, wind and pressure too), so a band's day is one picture.
  return { ...row, rain: rn && sum(rn), sun: sn && sum(sn), temp: t && mean(t), max: t?.length ? Math.max(...t) : null, min: t?.length ? Math.min(...t) : null, humidity: hu && mean(hu), wind: wi && mean(wi), pressure: pr && mean(pr) };
}

/** 集計の入口に渡す日（行・確定か・取得時刻）。月・年の集計、組の差、曜日のページで同じ形。 */
export const aggDayOf = (store: WeatherStore | null, station: string, date: string, row: WeatherRow | null): AggDay => {
  const v = store?.getDay(station, date);
  return { date, row, fixed: v?.kind === "fixed", ...(v?.fetchedAt === undefined ? {} : { fetchedAt: v.fetchedAt }) };
};
