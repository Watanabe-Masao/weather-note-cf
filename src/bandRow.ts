// 時間帯の日の値（rowIn）と、集計の入口に渡す日（aggDayOf）。月・年の概要（src/ui/MonthReview.tsx）から移した（12/15、移すだけ。
// 意味の鍵の再審査の順 2 で、帯の入口の確かめをここに足すため。MonthReview.tsx の行の上限も空く）。
import { SUN_DAY, hoursOf, type SunBandId } from "../shared/timeBands";
import type { WeatherRow } from "../shared/types";
import type { AggDay } from "../shared/wpe/publicPeriod";
import { isInsufficient } from "../shared/availability";
import { DEFAULT_LAT_LON, nightHour, stationLatLon } from "../shared/sunTimes";
import type { WeatherStore } from "./data/store";
import { num } from "./design/format";
import { mean, sum } from "./monthMath";

/** 時刻（1〜24）。 */
const HOUR_NS: ReadonlySet<number> = new Set(Array.from({ length: 24 }, (_, i) => i + 1));
/** 帯の行で時間ごとの値から作り直す項目。 */
const BAND_KEYS = ["rain", "sun", "temp", "max", "min", "humidity", "wind", "pressure"] as const;

/** 帯の項目を値にしなかったわけ（12/15 再審査 2 回目 MK-03：前は null に縮んでわけが消えた）。hours は予定した時刻ごとのわけ。 */
export interface BandMiss {
  why: string;
  hours?: { hour: number; why: string }[];
}
/** 帯の日の値と、値にしなかった項目のわけ（同じ判定から一緒に作る）。行は rowIn と同じ。 */
export interface BandDay {
  row: WeatherRow | null;
  /** 値にしなかった項目（rain・sun・temp…）とわけ。1 日まるごと（parts が無い）なら空。 */
  missing: Partial<Record<(typeof BAND_KEYS)[number], BandMiss>>;
}

/**
 * 時間帯の日の値（rowIn の中身）。値にしなかった項目のわけも返す。わけの言葉：
 * 日の行が無い・時間ごとの記録が無い（取れていない・空）・予定の時刻に行が無い・同じ時刻が 2 つ・資料不足・値が無い。
 */
export function bandDayOf(store: WeatherStore | null, station: string, date: string, parts: ReadonlySet<SunBandId> | null): BandDay {
  const row = store?.getDay(station, date).row ?? null;
  if (!parts || !row) return { row, missing: {} };
  const h = store?.getHours(station, date);
  const all = (why: string): BandDay => ({ row: null, missing: Object.fromEntries(BAND_KEYS.map((k) => [k, { why }])) });
  if (h?.state !== "ready") return all(h?.state === "error" ? "時間ごとの記録を取れなかった" : "時間ごとの記録がまだ無い");
  if (!h.rows.length) return all("時間ごとの記録が無い");
  // 時間帯は太陽基準の8つ（shared/timeBands.ts、2026-11-30）。1時間の値は hoursOf の決まりで入れるので、8つ全部の和は「1日」と同じ。
  const want = [...new Set(SUN_DAY.bands(date, station).filter((b) => parts.has(b.id as SunBandId)).flatMap((b) => hoursOf(b)))];
  // 帯の入口で確かめる（12/15 意味の鍵の再審査 MK-03 の残り・R03）：その日の行で、時刻が 1〜24 の観測だけを使う。予報の時間は観測の集計に入れない（C11）。
  // 同じ時刻の行が 2 つあれば、どちらが正しいか決められないので、その時刻は欠けとする（前は後の行が勝ち、並びだけで和が変わった）。
  const hours = h.rows.filter((r) => r.date === date && HOUR_NS.has(r.n) && r.type !== "forecast");
  const twice = new Set(hours.filter((r, i) => hours.findIndex((x) => x.n === r.n) !== i).map((r) => r.n));
  const at = new Map(hours.filter((r) => !twice.has(r.n)).map((r) => [r.n, r] as const));
  // 予定した時刻が 1 つでも欠けた（値が無い・資料不足）項目は null：取れた時間の和を帯の 1 日分の確定の値にしない（12/14 意味の鍵の独立審査
  // MK-03・C10）。null の日は欠けに数えるので月の合計は「少なくとも」、前年との差には入らない。日照の夜の空欄は理由のある空欄なので 0。
  const whyAt = (k: string, n: number): string | null => {
    if (twice.has(n)) return "同じ時刻が2つ";
    const r = at.get(n);
    if (!r) return "予定の時刻に行が無い";
    if (isInsufficient(r, k)) return "資料不足";
    if (num(r[k]) != null || (k === "sun" && r[k] == null && nightHour(date, n, stationLatLon(station) ?? DEFAULT_LAT_LON))) return null;
    return "値が無い";
  };
  const missing: BandDay["missing"] = {};
  const v = (k: (typeof BAND_KEYS)[number]): number[] | null => {
    const bad = want.flatMap((n) => {
      const why = whyAt(k, n);
      return why ? [{ hour: n, why }] : [];
    });
    if (!bad.length) return want.map((n) => num(at.get(n)![k]) ?? 0);
    missing[k] = { why: "予定の時刻が欠けた", hours: bad };
    return null;
  };
  const [t, rn, sn, hu, wi, pr] = (["temp", "rain", "sun", "humidity", "wind", "pressure"] as const).map(v);
  if (!t) for (const k of ["max", "min"] as const) missing[k] = missing.temp;
  // Every value of the band from its hours (humidity, wind and pressure too), so a band's day is one picture.
  // 品質の印も時間ごとの値から（R04）：帯の値は、資料不足の時間があれば null にしたので、日の行の「]」（1 日分の資料不足）を帯の値に引き継がない。
  const quality = Object.fromEntries(Object.entries(row.quality ?? {}).filter(([k]) => !(BAND_KEYS as readonly string[]).includes(k)));
  return { row: { ...row, quality, rain: rn && sum(rn), sun: sn && sum(sn), temp: t && mean(t), max: t?.length ? Math.max(...t) : null, min: t?.length ? Math.min(...t) : null, humidity: hu && mean(hu), wind: wi && mean(wi), pressure: pr && mean(pr) }, missing };
}

/**
 * A day's values over the chosen time bands only (from its hours): rain and sunshine added up, the
 * temperature's mean, highest and lowest. All bands chosen: the day's own row, as recorded.
 * 中身は bandDayOf（値にしなかったわけも要る所はそちらを使う）。
 */
export function rowIn(store: WeatherStore | null, station: string, date: string, parts: ReadonlySet<SunBandId> | null): WeatherRow | null {
  return bandDayOf(store, station, date, parts).row;
}

/**
 * 集計の入口に渡す日（行・確定か・取得時刻）。月・年の集計、組の差、曜日のページで同じ形。
 * 時間帯で絞った行（parts）は、時間ごとの記録の確定か・取得時刻を使う（12/15 意味の鍵の再審査 R12：前は日の記録のものを借りたので、
 * 時間ごとの記録がまだ確定前でも、帯の値が確定の形になった）。
 */
export const aggDayOf = (store: WeatherStore | null, station: string, date: string, row: WeatherRow | null, parts: ReadonlySet<SunBandId> | null = null): AggDay => {
  const v = parts ? store?.getHours(station, date) : store?.getDay(station, date);
  return { date, row, fixed: v?.kind === "fixed", ...(v?.fetchedAt === undefined ? {} : { fetchedAt: v.fetchedAt }) };
};
