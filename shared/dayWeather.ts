// The day's weather to show while JMA's 天気概況 is not out yet.
//
// JMA writes the day's weather summary (天気概況) a while after the day: for the latest day or two
// the table has every measured value but no weather, so the day showed "—". Until it arrives,
// the weather is estimated from what was measured — precipitation, and sunshine against the
// length of the day — and shown as an estimate. It is never stored as the day's weather: JMA's
// summary replaces it as soon as it comes, and nothing that decides whether a day is fixed reads it.

import { sunshineDayHours } from "./brightness";
import { dayEdges, type Where } from "./dayParts";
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
const sunWord = (share: number) => (meets(TH.estimatedSunny, share) ? "晴" : meets(TH.estimatedPartlySunny, share) ? "曇時々晴" : "曇");

/** The weather estimated from a measured day's values, or null when they are not enough. */
export function estimateDayWeather(row: WeatherRow, station: Where): string | null {
  if (row.type !== "actual") return null;
  const rain = num(row.rain);
  const snow = num(row.snow);
  const sun = num(row.sun);
  const share = sun == null ? null : sun / sunshineDayHours(row.date, station); // against the sunshine it could have had (#132)
  if (snow != null && snow > 0) return "雪";
  if (rain != null && meets(TH.estimatedRainyDay, rain)) return share == null ? "雨" : { 晴: "晴時々雨", 曇時々晴: "曇時々雨", 曇: "雨" }[sunWord(share)];
  if (share == null) return null;
  return sunWord(share);
}

/**
 * What to show for a day's weather: JMA's summary, or else the estimate (marked).
 * forecast：予報の日の天気（点線で描く。点線は予報だけ、Q177 B、12/7 渡辺さん）。推定は estimated（下に点の印）。
 */
export function dayWeatherOf(row: WeatherRow | null | undefined, station: Where): { text: string | null; estimated: boolean; forecast?: boolean } {
  if (!row) return { text: null, estimated: false };
  const jma = typeof row.dayWeather === "string" && row.dayWeather ? row.dayWeather : null;
  if (jma) return { text: jma, estimated: false, ...(row.type === "forecast" ? { forecast: true } : {}) };
  const guess = estimateDayWeather(row, station);
  return { text: guess, estimated: guess != null };
}

/**
 * The weather of a few hours (a band of the day) from the hourly rows: the weather text the rows
 * carry (JMA's hourly 天気, or the forecast's), else an estimate from precipitation and sunshine
 * in daylight. Null when neither is there (e.g. a night band without weather text).
 */
export function hoursWeather(rows: WeatherRow[], hours: readonly number[], station: Where, minSun = 2): { text: string | null; estimated: boolean; forecast?: boolean } {
  const all = rows.filter((r) => hours.includes(r.n));
  if (!all.length) return { text: null, estimated: false };
  // Hours already observed speak for the band: a forecast's text for the rest would be shown as if seen.
  const observed = all.filter((r) => r.type !== "forecast");
  const inBand = observed.length ? observed : all;
  // A forecast's weather lent to an observed hour (正本管理) is not what was seen: left out.
  const lent = (r: WeatherRow) => r.type !== "forecast" && (r.origin as Record<string, string> | undefined)?.weather === "forecast";
  const texts = inBand.map((r) => (typeof r.weather === "string" && r.weather && !lent(r) ? r.weather : null)).filter((t): t is string => t != null);
  if (texts.length) {
    // 時間帯の印は「悪いもの」を優先して出す（12/3 渡辺さん）：帯の中にいちばん悪い天気が1時間でもあれば、それを出す。
    // 同じ悪さが並べば、多い方、それも同じなら早い方。
    const worst = Math.max(...texts.map(badness));
    const top = texts.filter((t) => badness(t) === worst);
    const count = new Map<string, number>();
    for (const t of top) count.set(t, (count.get(t) ?? 0) + 1);
    // 観測の時間が1つも無ければ、予報の天気（点線で描く、Q177 B）
    return { text: [...count.entries()].sort((a, b) => b[1] - a[1])[0][0], estimated: false, ...(observed.length ? {} : { forecast: true }) };
  }
  if (inBand.some((r) => r.type === "forecast")) return { text: null, estimated: false };
  const rain = inBand.map((r) => num(r.rain)).filter((v): v is number => v != null);
  const snow = inBand.some((r) => (num(r.snow) ?? 0) > 0);
  if (snow) return { text: "雪", estimated: true };
  if (rain.length && rain.reduce((a, b) => a + b, 0) >= 0.5) return { text: "雨", estimated: true };
  // Sunshine only means something in daylight (JMA hour n covers n−1 to n o'clock).
  // An hour counts as daylight when its middle is at least half an hour after sunrise and before
  // sunset at the station (shared/dayParts.ts; not a noon fixed at 12時).
  const e = dayEdges(inBand[0].date, station);
  const day = inBand.filter((r) => (r.n - 0.5) * 60 > e.rise + 30 && (r.n - 0.5) * 60 < e.set - 30);
  const sun = day.map((r) => num(r.sun)).filter((v): v is number => v != null);
  if (sun.length < minSun) return { text: null, estimated: false };
  const share = sun.reduce((a, b) => a + b, 0) / sun.length;
  return { text: sunWord(share), estimated: true };
}

/**
 * 降るものの言葉（12/2 渡辺さん）：気象庁の天気の言葉のうち、雨のなかま・雪のなかまを1か所で決める（決まり「意味の正本は1つにする」）。
 * 高知は 2020-02-03 から自動観測で、1時間ごとの天気に「降水」「しゅう雨または止み間のある雨」「みぞれ」「ひょう」「細氷」なども出る
 * （気象庁「天気欄と記事欄の記号の説明」の自動観測の列）。「雨」「雪」の字が無い言葉も、降るものとして扱う。
 *   雪のなかま：雪・みぞれ・細氷（霧雪・しゅう雪…も「雪」の字で入る）
 *   雨のなかま：雨・降水（種類の分からない降水）・ひょう・あられ（霧雨・凍雨・着氷性の雨…も「雨」の字で入る）
 * 雷は別（雷は雷として見せる）。
 */
export const isSnowy = (t: string): boolean => /雪|みぞれ|細氷/.test(t);
export const isRainy = (t: string): boolean => /雨|降水|ひょう|あられ/.test(t);
/** 降るもの（雨・雪のなかま）か、雷。 */
export const isWet = (t: string): boolean => isSnowy(t) || isRainy(t) || /雷/.test(t);

/**
 * 天気の悪さ（時間帯の印で、悪いものを優先して出すため。12/3 渡辺さん）。大きいほど悪い。
 *   6 雷 ＞ 5 ひょう・あられ ＞ 4 雪のなかま（雪・みぞれ・細氷） ＞ 3 雨のなかま（雨・降水・霧雨…）
 *   ＞ 2 霧のなかま（霧・もや・煙霧） ＞ 1 曇 ＞ 0 晴・そのほか
 */
export function badness(t: string): number {
  if (/雷/.test(t)) return 6;
  if (/ひょう|あられ/.test(t)) return 5;
  if (isSnowy(t)) return 4;
  if (isRainy(t)) return 3;
  if (/霧|もや/.test(t)) return 2;
  if (/曇|くもり/.test(t)) return 1;
  return 0;
}

/** 合成の絵の1つの区切り：主の空と、時々・一時で入る従（いちばん悪いもの1つ）。 */
export interface WxSeg {
  main: string;
  sub?: string;
}

/**
 * 天気概況・日の予報の言葉を、合成の絵の形に分ける（2026-12-03 渡辺さん）。1日のまとめと日の予報だけに使い、時間帯には使わない。
 *   - 「後」（のち）で区切り、区切りごとに主の空と、時々・一時の従（同じ扱い）。従が2つ以上なら悪い方（badness）を1つ。
 *   - 「曇後時々雨」のように区切りの頭が時々・一時なら、主は前の区切りの空。「雨時々止む」の「止む」は空ではないので従にしない。
 *   - 区切りが4つ以上なら、最初・間でいちばん悪いもの・最後の3つ（omitted: 間を省いた）。
 *   - 「、雷を伴う」「所により…」は本体から外し、雷・大雨（激しく）は印で添える（本体の絵に雷が出ていれば雷の印は付けない）。
 */
export function compoundOf(text: string | null | undefined): { segs: WxSeg[]; omitted: boolean; thunder: boolean; heavy: boolean } {
  const t = (text ?? "").replace(/くもり/g, "曇").replace(/晴れ/g, "晴").replace(/のち/g, "後").replace(/[\s　​]/g, "");
  const body = t.split(/、|所により/)[0];
  const raw: WxSeg[] = [];
  for (const part of body.split("後").filter(Boolean)) {
    const [head, ...rest] = part.split(/時々|一時/);
    const subs = rest.filter((w) => w && !/止む|止み/.test(w));
    const sub = subs.reduce<string | undefined>((best, w) => (best == null || badness(w) > badness(best) ? w : best), undefined);
    const main = head || raw[raw.length - 1]?.main || sub || "";
    if (main) raw.push(sub && sub !== main ? { main, sub } : { main });
  }
  let segs = raw;
  const omitted = raw.length > 3;
  if (omitted) {
    const mid = raw.slice(1, -1).reduce((best, s) => (Math.max(badness(s.main), badness(s.sub ?? "")) > Math.max(badness(best.main), badness(best.sub ?? "")) ? s : best));
    segs = [raw[0], mid, raw[raw.length - 1]];
  }
  const drawn = segs.some((s) => /雷/.test(s.main) || /雷/.test(s.sub ?? ""));
  return { segs, omitted, thunder: /雷/.test(t) && !drawn, heavy: /大雨|激しく/.test(t) };
}

/** 晴れ系 / 曇り系 / 雨系 from the JMA daytime summary or the forecast label (the first part decides). */
export function weatherGroup(text: unknown): "sun" | "cloud" | "rain" | null {
  if (typeof text !== "string" || !text) return null;
  const first = text.split(/後|時々|一時|、/)[0];
  if (isWet(first)) return "rain";
  if (/晴/.test(first)) return "sun";
  if (/曇|霧/.test(first)) return "cloud";
  return isSnowy(text) || isRainy(text) ? "rain" : null;
}

/** 雲で月や星が見えにくい天気（晴れの入らない曇り・霧・雨・雪・雷）。「曇時々晴」は見える時間があるので入れない。 */
export const hidesSky = (text: string | null): boolean => !!text && !/晴/.test(text) && (/曇|くもり|霧/.test(text) || isWet(text));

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
      const text = hoursWeather(rows, [h], station, 1).text;
      if (text) return { hidden: hidesSky(text), text, hour: h };
    }
  }
  return null;
}
