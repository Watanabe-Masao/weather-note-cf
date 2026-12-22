// The day's weather to show while JMA's 天気概況 is not out yet.
//
// JMA writes the day's weather summary (天気概況) a while after the day: for the latest day or two
// the table has every measured value but no weather, so the day showed "—". Until it arrives,
// the weather is estimated from what was measured — precipitation, and sunshine against the
// length of the day — and shown as an estimate. It is never stored as the day's weather: JMA's
// summary replaces it as soon as it comes, and nothing that decides whether a day is fixed reads it.

import { sunshineDayHours } from "./brightness";
import { dayEdges, type Where } from "./dayParts";
import { hidesSky, type Weather, weatherBadness, weatherOf } from "./ids/weather";
import type { WeatherRow } from "./types";
import { meets, TH } from "./weatherThresholds";

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Hours between sunrise and sunset (standard formula with refraction; within a few minutes). */
export function dayLengthHours(date: string, station: Where): number {
  const e = dayEdges(date, station);
  return (e.set - e.rise) / 60;
}

/**
 * 推定の天気の線は、判定条件の正本（shared/weatherThresholds.ts の estimatedSunny・estimatedPartlySunny・estimatedRainyDay）。
 * 日照の割合が estimatedSunny 以上で 晴、estimatedPartlySunny 以上で 曇時々晴、それ未満は 曇（表示の矛盾の審査 V15、12/18）。
 */
const sunWord = (share: number) => (meets(TH.estimatedSunny, share) ? "晴れ" : meets(TH.estimatedPartlySunny, share) ? "曇り時々晴れ" : "曇り");

/** The weather estimated from a measured day's values, or null when they are not enough. */
export function estimateDayWeather(row: WeatherRow, station: Where): string | null {
  if (row.type !== "actual") return null;
  const rain = num(row.rain);
  const snow = num(row.snow);
  const sun = num(row.sun);
  const share = sun == null ? null : sun / sunshineDayHours(row.date, station); // against the sunshine it could have had (#132)
  if (snow != null && snow > 0) return "雪";
  if (rain != null && meets(TH.estimatedRainyDay, rain)) return share == null ? "雨" : { 晴れ: "晴れ時々雨", 曇り時々晴れ: "曇り時々雨", 曇り: "雨" }[sunWord(share)];
  if (share == null) return null;
  return sunWord(share);
}

/**
 * その日・その時間の天気：id（wx。絵・数え・比べはこれを読む）と、画面の言葉（text。id の言葉なので、取得元で言い方が変わらない）。
 * 読めない文は wx が無く、text は元の文のまま（気象庁が書いたことは見せるが、種類は「分からない」）。
 */
export interface ShownWeather {
  wx: Weather | null;
  text: string | null;
  estimated: boolean;
  forecast?: boolean;
}
const NONE: ShownWeather = { wx: null, text: null, estimated: false };
const shown = (text: string, estimated = false, forecast = false): ShownWeather => {
  const wx = weatherOf(text);
  return { wx, text: wx?.words ?? text, estimated, ...(forecast ? { forecast: true } : {}) };
};

/**
 * What to show for a day's weather: JMA's summary, or else the estimate (marked).
 * forecast：予報の日の天気（点線で描く。点線は予報だけ、Q177 B、12/7 渡辺さん）。推定は estimated（下に点の印）。
 */
export function dayWeatherOf(row: WeatherRow | null | undefined, station: Where): ShownWeather {
  if (!row) return NONE;
  const jma = typeof row.dayWeather === "string" && row.dayWeather ? row.dayWeather : null;
  if (jma) return shown(jma, false, row.type === "forecast");
  const guess = estimateDayWeather(row, station);
  return guess == null ? NONE : shown(guess, true);
}

/**
 * The weather of a few hours (a band of the day) from the hourly rows: the weather text the rows
 * carry (JMA's hourly 天気, or the forecast's), else an estimate from precipitation and sunshine
 * in daylight. Null when neither is there (e.g. a night band without weather text).
 */
export function hoursWeather(rows: WeatherRow[], hours: readonly number[], station: Where, minSun = 2): ShownWeather {
  const all = rows.filter((r) => hours.includes(r.n));
  if (!all.length) return NONE;
  // Hours already observed speak for the band: a forecast's text for the rest would be shown as if seen.
  const observed = all.filter((r) => r.type !== "forecast");
  const inBand = observed.length ? observed : all;
  // A forecast's weather lent to an observed hour (正本管理) is not what was seen: left out.
  const lent = (r: WeatherRow) => r.type !== "forecast" && (r.origin as Record<string, string> | undefined)?.weather === "forecast";
  const texts = inBand.map((r) => (typeof r.weather === "string" && r.weather && !lent(r) ? r.weather : null)).filter((t): t is string => t != null);
  if (texts.length) {
    // 時間帯の印は「悪いもの」を優先して出す（12/3 渡辺さん）：帯の中にいちばん悪い天気が1時間でもあれば、それを出す。
    // 同じ悪さが並べば、多い方、それも同じなら早い方。
    const bad = (t: string) => { const w = weatherOf(t); return w ? weatherBadness(w) : 0; };
    const worst = Math.max(...texts.map(bad));
    const top = texts.filter((t) => bad(t) === worst);
    // 同じ天気は、書き方が違っても（「晴」と「晴れ」）1 つに数える
    const count = new Map<string, number>();
    for (const t of top) { const k = weatherOf(t)?.id ?? t; count.set(k, (count.get(k) ?? 0) + 1); }
    const [most] = [...count.entries()].sort((a, b) => b[1] - a[1])[0]!;
    // 観測の時間が1つも無ければ、予報の天気（点線で描く、Q177 B）
    return shown(top.find((t) => (weatherOf(t)?.id ?? t) === most)!, false, !observed.length);
  }
  if (inBand.some((r) => r.type === "forecast")) return NONE;
  const rain = inBand.map((r) => num(r.rain)).filter((v): v is number => v != null);
  const snow = inBand.some((r) => (num(r.snow) ?? 0) > 0);
  if (snow) return shown("雪", true);
  if (rain.length && rain.reduce((a, b) => a + b, 0) >= 0.5) return shown("雨", true);
  // Sunshine only means something in daylight (JMA hour n covers n−1 to n o'clock).
  // An hour counts as daylight when its middle is at least half an hour after sunrise and before
  // sunset at the station (shared/dayParts.ts; not a noon fixed at 12時).
  const e = dayEdges(inBand[0].date, station);
  const day = inBand.filter((r) => (r.n - 0.5) * 60 > e.rise + 30 && (r.n - 0.5) * 60 < e.set - 30);
  const sun = day.map((r) => num(r.sun)).filter((v): v is number => v != null);
  if (sun.length < minSun) return NONE;
  const share = sun.reduce((a, b) => a + b, 0) / sun.length;
  return shown(sunWord(share), true);
}

/** How far (hours) an hour without its own weather looks for a neighbour's (as the sky's colour does, shared/brightness.ts dayLights). */
export const NEAR_HOURS = 2;

/**
 * 空が雲で見えにくいか（2026-11-20 渡辺さん「雲の多い時間に、月を「雲で見えにくい」と出す」）：JMA の時間 n（n−1〜n 時）の
 * 天気（天気の文、無ければ雨・雪、日のある間は日照から）。その時間で分からない夜は、前後 NEAR_HOURS 時間の天気から
 * （夕方の最後の日照が宵の雲を、朝の最初が明け方の雲を言う。空の色と同じ考え）。分からないときは null。
 */
export function skyHidden(rows: WeatherRow[], n: number, station: Where): { hidden: boolean; text: string; hour: number } | null {
  const has = (h: number) => rows.some((r) => r.n === h);
  for (let k = 0; k <= NEAR_HOURS; k++) {
    for (const h of k ? [n - k, n + k] : [n]) {
      if (h < 1 || h > 24 || !has(h)) continue;
      const { wx, text } = hoursWeather(rows, [h], station, 1);
      if (text) return { hidden: hidesSky(wx), text, hour: h };
    }
  }
  return null;
}
