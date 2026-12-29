// Forecast (8 days, daily + hourly) and sunrise/sunset from Open-Meteo.

import { type Confidence, confidenceOf, ensembleSpreads, type Spread } from "../../shared/confidence";
import { hasAllHours } from "../../shared/fixed";
import type { Station, WeatherRow } from "../../shared/types";
import { SourceError } from "./errors";
import { wmoText } from "../../shared/wmoWeather";

/** 番号の文（shared/wmoWeather.ts。画面側の正本管理と同じ変換）。 */
export const weatherCodeText = wmoText;

type Series = Record<string, (number | string | null)[] | undefined>;
interface ForecastPayload {
  hourly?: Series & { time?: string[] };
  daily?: Series & { time?: string[]; sunrise?: string[]; sunset?: string[] };
  hourly_units?: Record<string, string>;
  daily_units?: Record<string, string>;
}

const num = (arr: unknown[] | undefined, i: number): number | null => {
  const v = arr?.[i];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
};

function fill(row: WeatherRow, fields: Record<string, string>, src: Series, i: number) {
  for (const [k, name] of Object.entries(fields)) {
    let v = num(src[name], i);
    if (k === "sun" && v != null) v /= 3600;
    row[k] = v;
    row.raw[k] = v == null ? "" : String(Math.round(v * 10) / 10);
    row.quality[k] = v == null ? "missing" : "normal";
  }
}

const HOURLY_FIELDS = {
  temp: "temperature_2m",
  humidity: "relative_humidity_2m",
  rain: "precipitation",
  wind: "wind_speed_10m",
  sun: "sunshine_duration",
  pressure: "pressure_msl",
  probability: "precipitation_probability",
  direction: "wind_direction_10m",
  // Global (shortwave) radiation, W/m², mean of the preceding hour — same window as JMA's hourly 日射量.
  solar: "shortwave_radiation",
};
/** Asked for when the API accepts them; a forecast without them still works (see fetchForecast). */
const OPTIONAL_HOURLY = {
  snow: "snowfall",
  gust: "wind_gusts_10m",
  // 視程（m、モデルの値）：km にして、観測（視程計の上限 約20 km）にそろえて 20 で止める。止める前は visibilityFull（normalizeForecast）。
  visibility: "visibility",
  // 全雲量（%、その正時の瞬時の値。モデルの値）：空の絵（β、#532）の雲の量。行 n（n−1〜n 時）では n 時ちょうどの値。
  cover: "cloud_cover",
  // 層ごとの雲量（%、瞬時の値。モデルの値。下層＝〜3 km、中層＝3〜8 km、上層＝8 km〜）：空の予報の履歴（skyHistory.ts）に、
  // 受け取った時点の値として残す（11/27 渡辺さん「1・2・3 を貯める仕組み」。過去の予報の API は前日の予報ではないため、自分で貯める）。
  // 気象庁のモデルでは、湿度から近似した値（Open-Meteo の説明）。画面ではまだ使わない。
  coverLow: "cloud_cover_low",
  coverMid: "cloud_cover_mid",
  coverHigh: "cloud_cover_high",
};
const DAILY_FIELDS = {
  temp: "temperature_2m_mean",
  max: "temperature_2m_max",
  min: "temperature_2m_min",
  rain: "precipitation_sum",
  sun: "sunshine_duration",
  probability: "precipitation_probability_max",
};

/**
 * Normalise an Open-Meteo forecast into JMA-shaped rows.
 * Hourly rows use JMA's convention: hour n covers (n-1):00–n:00, and 00:00 is hour 24 of the previous day.
 */
/**
 * 受け取る欄の単位（Open-Meteo の書き方。M6 試験 B-13）：返ってきた単位（hourly_units・daily_units）がこれと違う欄は、
 * 値として使わない（欠測と同じ扱い）。取得の URL で単位を指定していても、返ってきた物で確かめる（知らないものは既定で通さない）。
 * ここに書くのは、実際の応答（test/fixtures/forecast.json）で書き方を確かめた欄だけ。ほかの欄（降水確率・風向・日射・降雪・突風・
 * 視程・雲量）は、書き方を確かめるまで照らさない（思い込みの書き方の違いで正しい値を落とさないため。記録して保留）。
 * 時別の欄は、取得の契約（shared/wpe/vars.ts の open-meteo）の単位と同じであることを試験（test/wpe/m6-format.test.ts）で確かめる。
 */
export const OM_UNITS: Record<string, string> = {
  temperature_2m: "°C", relative_humidity_2m: "%", precipitation: "mm", wind_speed_10m: "m/s", sunshine_duration: "s", pressure_msl: "hPa",
  temperature_2m_mean: "°C", temperature_2m_max: "°C", temperature_2m_min: "°C", precipitation_sum: "mm",
};
/** 返ってきた単位が OM_UNITS と違う欄を除いた写し（単位の書かれていない欄はそのまま）。 */
function withKnownUnits<T extends Series>(series: T | undefined, units: Record<string, string> | undefined): T {
  const out = { ...(series ?? {}) } as T;
  for (const [k, u] of Object.entries(units ?? {})) if (OM_UNITS[k] && u !== OM_UNITS[k]) delete (out as Series)[k];
  return out;
}

export function normalizeForecast(data: ForecastPayload): { rows: WeatherRow[]; hourlyRows: WeatherRow[] } {
  const hourly = withKnownUnits(data.hourly, data.hourly_units);
  const daily = withKnownUnits(data.daily, data.daily_units);
  const hourlyRows: WeatherRow[] = (hourly.time ?? []).map((time, i) => {
    const code = num(hourly.weather_code, i);
    let date = time.slice(0, 10);
    let n = +time.slice(11, 13);
    if (n === 0) {
      date = new Date(Date.parse(date + "T00:00:00Z") - 86_400_000).toISOString().slice(0, 10);
      n = 24;
    }
    const row: WeatherRow = {
      date,
      n,
      type: "forecast",
      provider: "Open-Meteo",
      weather: weatherCodeText(code),
      weatherCode: code,
      raw: {},
      quality: {},
    };
    fill(row, HOURLY_FIELDS, hourly, i);
    if (hourly.snowfall || hourly.wind_gusts_10m || hourly.visibility || hourly.cloud_cover || hourly.cloud_cover_low) fill(row, OPTIONAL_HOURLY, hourly, i);
    if (typeof row.visibility === "number") {
      // 画面（グラフ・比べ）は観測にそろえて 20 km で止める。止める前の値（km）は判定用に visibilityFull に残す
      // （澄んだ日どうしの違いは予報にしか無い。2026-11-22 渡辺さん「グラフは20で止めて、内部では判定用に」）。
      const full = Math.round(row.visibility / 100) / 10;
      row.visibilityFull = full;
      row.raw.visibilityFull = String(full);
      row.visibility = Math.min(20, full);
      row.raw.visibility = String(row.visibility);
    }
    return row;
  });

  const rows: WeatherRow[] = (daily.time ?? []).map((date, i) => {
    const code = num(daily.weather_code, i);
    const row: WeatherRow = {
      date,
      n: +date.slice(8),
      type: "forecast",
      provider: "Open-Meteo",
      weatherCode: code,
      dayWeather: weatherCodeText(code),
      raw: {},
      quality: {},
    };
    fill(row, DAILY_FIELDS, daily, i);
    // 1 日の値は、1〜24 時がちょうど 1 回ずつある日だけ（数が 24 でも、同じ時刻が 2 つあって別の時刻が無い日は作らない）。
    const day = hourlyRows.filter((h) => h.date === date);
    const whole = hasAllHours(date, day);
    const valuesOf = (k: string) => (whole ? day.filter((h) => typeof h[k] === "number").map((h) => h[k] as number) : []);
    for (const k of ["humidity", "wind", "pressure"]) {
      const values = valuesOf(k);
      const v = values.length === 24 ? values.reduce((a, b) => a + b, 0) / 24 : null;
      row[k] = v;
      row.raw[k] = v == null ? "" : String(Math.round(v * 10) / 10);
      row.quality[k] = v == null ? "missing" : "normal";
    }
    // Totals from the hourly forecast, in JMA's daily units: radiation MJ/㎡, snowfall cm.
    const total = (k: string, scale: number) => {
      const values = valuesOf(k);
      return values.length === 24 ? Math.round((values.reduce((a, b) => a + b, 0) * scale) * 100) / 100 : null;
    };
    const extreme = (k: string, pick: (...v: number[]) => number) => {
      const values = valuesOf(k);
      return values.length === 24 ? pick(...values) : null;
    };
    for (const [k, v] of [
      ["radiation", total("solar", 3600 / 1e6)],
      ["snow", total("snow", 1)],
      ["humidityMin", extreme("humidity", Math.min)],
      ["gust", extreme("gust", Math.max)],
      // The day's strongest (mean) wind, as JMA's daily 最大風速: the 強風／暴風 mark reads it (#175).
      ["windMax", extreme("wind", Math.max)],
    ] as const) {
      row[k] = v;
      row.raw[k] = v == null ? "" : String(v);
      row.quality[k] = v == null ? "missing" : "normal";
    }
    row.sunrise = daily.sunrise?.[i] ?? null;
    row.sunset = daily.sunset?.[i] ?? null;
    row.raw.dayWeather = (row.dayWeather as string | null) ?? "";
    return row;
  });
  return { rows, hourlyRows };
}

/** 予報を頼む座標（stations.json の度・分）。空の予報の履歴（skyHistory.ts）も同じ座標で頼む。 */
export const coords = (s: Station) => ({
  latitude: String(s.lat[0] + s.lat[1] / 60),
  longitude: String(s.lon[0] + s.lon[1] / 60),
});

export function forecastUrl(station: Station, optional = true): string {
  return (
    "https://api.open-meteo.com/v1/forecast?" +
    new URLSearchParams({
      ...coords(station),
      timezone: "Asia/Tokyo",
      forecast_days: "16", // today + 15 days (the most Open-Meteo gives)
      wind_speed_unit: "ms",
      hourly: [...Object.values(HOURLY_FIELDS), ...(optional ? Object.values(OPTIONAL_HOURLY) : []), "weather_code"].join(","),
      daily: [...Object.values(DAILY_FIELDS), "weather_code", "sunrise", "sunset"].join(","),
    })
  );
}

/** The ensemble used for 信頼度: ECMWF IFS (51 runs, 15 days), daily max/min and rain per run. */
export function ensembleUrl(station: Station): string {
  return (
    "https://ensemble-api.open-meteo.com/v1/ensemble?" +
    new URLSearchParams({
      ...coords(station),
      timezone: "Asia/Tokyo",
      models: "ecmwf_ifs025",
      forecast_days: "16",
      daily: "temperature_2m_max,temperature_2m_min,precipitation_sum",
    })
  );
}

/** 信頼度 per forecast day; an empty map when the ensemble is unavailable (the forecast still works). */
async function fetchConfidence(station: Station): Promise<Map<string, { confidence: Confidence; spread: Spread }>> {
  const out = new Map<string, { confidence: Confidence; spread: Spread }>();
  try {
    const r = await fetch(ensembleUrl(station), { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) return out;
    const data = (await r.json()) as { daily?: Record<string, unknown> };
    for (const [date, spread] of ensembleSpreads(data.daily ?? {})) out.set(date, { confidence: confidenceOf(spread), spread });
  } catch {
    // No 信頼度 this time.
  }
  return out;
}

/** 予報の取得の差し替え（テスト・定時処理）：取りに行く関数・時計・信頼度（アンサンブル）を取るか。 */
export interface ForecastFetchOptions {
  get?: (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
  clock?: () => number;
  confidence?: boolean;
}
const plainGet = async (url: string) => fetch(url, { signal: AbortSignal.timeout(25_000) });

/**
 * 予報（画面の /api/forecast と、空の予報の履歴 skyHistory.ts の定時取得が、同じこの関数で取る）。
 * receivedAt は応答を受け取り終えた時刻（頼んだ時刻ではない。前日14時の締め切りに使う、#540）、grid は応答の格子の座標。
 */
export async function fetchForecast(station: Station, opt: ForecastFetchOptions = {}) {
  const get = opt.get ?? plainGet;
  const clock = opt.clock ?? Date.now;
  const confidence = opt.confidence === false ? Promise.resolve(new Map<string, { confidence: Confidence; spread: Spread }>()) : fetchConfidence(station);
  let source = forecastUrl(station);
  let variant = "full";
  let r = await get(source);
  // An unknown variable makes Open-Meteo answer 400: the forecast matters more than the extras.
  if (r.status === 400) {
    source = forecastUrl(station, false);
    variant = "without-optional"; // 全雲量・層ごとの雲量・視程を外して取り直した（履歴では、その回の値が missing になる理由として残す）
    r = await get(source);
  }
  if (!r.ok) throw new SourceError(`予報の取得に失敗しました（${r.status}）。`);
  const body = await r.text();
  const receivedAt = new Date(clock()).toISOString(); // 本文を受け取り終えた時刻（読み解く前。11/27 レビュー）
  const data = JSON.parse(body) as ForecastPayload & { error?: boolean; reason?: string; latitude?: unknown; longitude?: unknown };
  if (data.error || !data.daily?.time?.length) throw new SourceError("予報データがありません。");
  const forecast = normalizeForecast(data);
  const conf = await confidence;
  for (const row of forecast.rows) {
    const c = conf.get(row.date);
    if (c) Object.assign(row, { confidence: c.confidence, spread: c.spread });
  }
  const grid = { lat: typeof data.latitude === "number" ? data.latitude : null, lon: typeof data.longitude === "number" ? data.longitude : null };
  // model：models を指定しないので Open-Meteo の既定（best_match）。
  return { ...forecast, source, provider: "Open-Meteo", receivedAt, grid, variant, model: "best_match" };
}

export async function fetchSunTimes(station: Station, day: string, today: string) {
  const archive = day < new Date(Date.parse(today + "T00:00:00Z") - 7 * 86_400_000).toISOString().slice(0, 10);
  const source =
    (archive ? "https://archive-api.open-meteo.com/v1/archive" : "https://api.open-meteo.com/v1/forecast") +
    "?" +
    new URLSearchParams({
      ...coords(station),
      timezone: "Asia/Tokyo",
      start_date: day,
      end_date: day,
      daily: "sunrise,sunset",
    });
  const r = await fetch(source, { signal: AbortSignal.timeout(25_000) });
  if (!r.ok) throw new SourceError("日の出・日の入りを取得できませんでした。");
  const data = (await r.json()) as { daily?: { sunrise?: string[]; sunset?: string[] } };
  return { date: day, sunrise: data.daily?.sunrise?.[0] ?? null, sunset: data.daily?.sunset?.[0] ?? null, source };
}
