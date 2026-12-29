// Latest AMeDAS observations (www.jma.go.jp/bosai/amedas), used for today and the two days
// before the daily tables are published.

import { addDays, jstToday } from "../../shared/dates";
import { windDirDeg, windDirOfAmedas } from "../../shared/ids/windDir";
import { amedasWeather } from "../../shared/amedasWeather";
import type { TenDay } from "../../shared/facts";
import type { LiveExtremes, SinceHour } from "../../shared/liveExtremes";
import type { Station, WeatherRow } from "../../shared/types";
import { SourceError } from "./errors";

type Pair = [number, number] | undefined;
type Point = Record<string, Pair | unknown>;
export type PointData = Record<string, Point>;

const value = (pair: unknown): number | null =>
  Array.isArray(pair) && pair[1] === 0 && Number.isFinite(pair[0]) ? (pair[0] as number) : null;

const FIELDS: Record<string, string> = {
  temp: "temp",
  humidity: "humidity",
  rain: "precipitation1h",
  wind: "wind",
  sun: "sun1h",
  pressure: "normalPressure",
};

const compact = (day: string) => day.replaceAll("-", "");

function toRow(key: string, source: Point, day: string): WeatherRow {
  const row: WeatherRow = {
    date: day,
    n: +key.slice(8, 10),
    observedAt: key.slice(8, 10) + ":" + key.slice(10, 12),
    type: "actual",
    provider: "JMA-amedas",
    provisional: true,
    raw: {},
    quality: {},
  };
  for (const [field, name] of Object.entries(FIELDS)) {
    const v = value(source[name]);
    row[field] = v;
    row.raw[field] = v == null ? "" : String(v);
    row.quality[field] = v == null ? "missing" : "normal";
  }
  const dir = windDirOfAmedas(value(source.windDirection));
  // 風向は16方位の番号（1 北北東 … 16 北）。0 は「静穏」（風が弱く向きが決まらない）で、値なしではない。
  // 角度にはできないので direction は null のまま、静穏であることを calm に残す。
  // 北は 360（番号 16 × 22.5。shared/wpe/vars.ts の換算と同じ。0 にすると保存した行と値が変わる）。
  row.direction = dir != null && dir !== "calm" ? windDirDeg(dir) || 360 : null;
  if (dir === "calm") row.calm = true;
  // 天気（自動観測、気象台など天気を観測する地点の正時だけ）：確かめた番号だけ文字に（shared/amedasWeather.ts）。
  const code = value(source.weather);
  const wx = amedasWeather(code);
  if (wx) {
    row.weather = wx;
    row.raw.weather = wx;
    row.quality.weather = "normal";
  } else if (code != null) {
    // 確かめていない番号は文字にしないが、番号は残す（12/2 0〜1時の天気が無かった件：何の番号だったかを後で確かめるため）。
    row.raw.weatherCode = String(code);
  }
  // 視程（m → 過去の気象データの表と同じ km）。視程計のある官署だけ（高知は 74182、KC-04）。
  const vis = value(source.visibility);
  if (vis != null) {
    row.visibility = vis / 1000;
    row.raw.visibility = String(vis / 1000);
    row.quality.visibility = "normal";
  }
  return row;
}

/** Hourly rows (values on the hour) for one day, plus the latest 10-minute observation. */
export function parseLivePoint(data: PointData, day: string): { rows: WeatherRow[]; latest: WeatherRow | null } {
  const keys = Object.keys(data)
    .filter((k) => k.startsWith(compact(day)))
    .sort();
  const last = keys.at(-1);
  const soFar = last ? soFarOf(last, data[last]) : null;
  return {
    rows: keys.filter((k) => k.slice(10) === "0000" && +k.slice(8, 10) >= 1).map((k) => toRow(k, data[k], day)),
    latest: last ? { ...toRow(last, data[last], day), ...(soFar ? { soFar } : {}), ...sinceOf(last, data) } : null,
  };
}

/** 最新の観測が正時でなければ、直前の正時のあとに増えた雨・日照（10 分ごとの量の和）。 */
function sinceOf(last: string, data: PointData): { since?: SinceHour } {
  const minute = +last.slice(10, 12);
  if (!minute) return {};
  const steps = [10, 20, 30, 40, 50].filter((m) => m <= minute).map((m) => data[`${last.slice(0, 10)}${m}00`]);
  const sum = (name: string) => steps.reduce<number | null>((t, p) => {
    const v = p ? value(p[name]) : null;
    return t == null || v == null ? null : t + v;
  }, 0);
  const [rain, sunMin] = [sum("precipitation10m"), sum("sun10m")];
  return { since: { from: +last.slice(8, 10), ...(rain == null ? {} : { rain }), ...(sunMin == null ? {} : { sun: sunMin / 60 }) } };
}

/** その日の 10 分ごとの記録の鍵 144 個（0:10〜23:50 と、24:00＝次の日の 0:00）。0:00 の記録は前の日の 24:00 なので入れない。1 日を数える所は、どれもこの並びだけを見る。 */
const tenKeysOf = (day: string): string[] => {
  const times = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0")).flatMap((h) => ["00", "10", "20", "30", "40", "50"].map((m) => `${h}${m}00`));
  return [...times.slice(1).map((t) => compact(day) + t), `${compact(addDays(day, 1))}000000`];
};

/** 1 日の 10 分ごとの気温（0:10 から 24:00 まで。24:00 は次の日の 0:00 の記録）と、締めの記録にある日の最高・最低・出た時刻。 */
export function tenDayOf(data: PointData, day: string): TenDay {
  const closing = data[`${compact(addDays(day, 1))}000000`];
  const temps = tenKeysOf(day).map((k) => value(data[k]?.temp));
  const edge = (name: string) => {
    const v = value(closing?.[name]);
    return v == null ? null : { v, at: timeOf(closing![`${name}Time`]) };
  };
  return { date: day, temps, max: edge("maxTemp"), min: edge("minTemp") };
}
/** 気象庁の時刻（世界時の時と分）を日本時間の "HH:MM" に。読めなければ null。 */
const timeOf = (raw: unknown): string | null => {
  const t = raw as { hour?: unknown; minute?: unknown } | undefined;
  if (!Number.isInteger(t?.hour) || !Number.isInteger(t?.minute)) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(((t!.hour as number) + 9) % 24)}:${pad(t!.minute as number)}`;
};

/**
 * 気象庁の、その時点の今日の最高・最低と、起きた時刻（日本時間。気象庁の maxTempTime・minTempTime は世界時）。
 * 0:00 の記録は前の日の締めなので使わない（aggregateRecentDay と同じ）。値か時刻が欠けた側は出さない。
 */
function soFarOf(key: string, source: Point): LiveExtremes | null {
  if (key.slice(8) === "000000") return null;
  const one = (name: string) => {
    const v = value(source[name]);
    const at = timeOf(source[`${name}Time`]);
    return v == null || at == null ? null : { v, at };
  };
  const [max, min] = [one("maxTemp"), one("minTemp")];
  return max || min ? { ...(max ? { max } : {}), ...(min ? { min } : {}) } : null;
}

/** Provisional daily values for a finished day, built from 10-minute observations. */
export function aggregateRecentDay(data: PointData, day: string): { daily: WeatherRow; hourly: WeatherRow[] } {
  const next = addDays(day, 1);
  const closingKey = compact(next) + "000000";
  const closing = data[closingKey];
  const hours = parseLivePoint(data, day).rows.slice();
  if (closing) {
    const r = parseLivePoint({ [closingKey]: closing }, next).latest;
    if (r) hours.push({ ...r, n: 24, date: day, observedAt: "24:00" });
  }
  const seen = tenKeysOf(day).filter((k) => data[k]);
  const samples = (name: string) =>
    seen
      .map((k) => value(data[k][name]))
      .filter((v): v is number => v != null);
  const closingValue = (name: string) => (closing ? value(closing[name]) : null);

  const out: WeatherRow = {
    date: day,
    n: +day.slice(8),
    type: "actual",
    provider: "JMA-recent",
    provisional: true,
    dayWeather: null,
    nightWeather: null,
    raw: {},
    quality: {},
    coverage: {},
  };
  const coverage = out.coverage as Record<string, { count: number; expected: number }>;
  const set = (k: string, v: number | null, count: number, expected: number) => {
    out[k] = v == null ? null : Math.round(v * 10) / 10;
    out.raw[k] = out[k] == null ? "" : String(out[k]);
    coverage[k] = { count, expected };
    out.quality[k] = out[k] == null ? "missing" : count < expected ? "partial" : "normal";
  };
  const mean = (vs: number[]) => (vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null);

  for (const [k, name] of Object.entries({ temp: "temp", humidity: "humidity", wind: "wind", pressure: "normalPressure" })) {
    const vs = samples(name);
    set(k, mean(vs), vs.length, 144);
  }
  // The day's strongest 10-minute mean wind so far, as the daily table's 最大風速 (#175).
  {
    const vs = samples("wind");
    set("windMax", vs.length ? Math.max(...vs) : null, vs.length, 144);
  }
  const temps = samples("temp");
  const max = closingValue("maxTemp");
  const min = closingValue("minTemp");
  // 締めが無いときの今日ここまで：その日のいちばん新しい記録の maxTemp・minTemp（気象庁のその時点の最高・最低。10 分ごとの記録と記録の
  // 間の山も拾う。0:10 の記録から数え直し、0:00 の記録は前の日の締め。12/24 確かめ）。10 分ごとの値の極値（sampled）はそれより低い
  // ことがある（高知 1 年で最高は最大 1.1℃）。どちらで作ったかを coverage の of に残す（続きの文は running だけを 18 時で出そろったとする。
  // 再レビュー 3 回目 必須 2、12/24 渡辺さんの札）。
  const lastKey = seen.filter((k) => k !== closingKey).at(-1);
  const runningValue = (name: string) => (lastKey ? value(data[lastKey][name]) : null);
  const runMax = runningValue("maxTemp");
  const runMin = runningValue("minTemp");
  // 締めの観測の最高・最低（気象庁の日の極値）が無いときは、10 分ごとの観測の極値で、最高は下限・最低は上限（10 分ごとより細かい観測の
  // 極値は 10 分ごとの値を超えうる）。144 点そろっていても確定にしない（数に締めの気温も入るので、前は 144/144 で normal になっていた。
  // 12/16 外部の点検 4、#1115 の記録して保留）。最高と最低は別々に見る（片方だけ締めにあることもある）。
  const tMax = temps.length ? Math.max(...temps) : null;
  const tMin = temps.length ? Math.min(...temps) : null;
  set("max", max ?? (runMax != null ? Math.max(runMax, tMax ?? runMax) : tMax), max != null ? 144 : temps.length, 144);
  set("min", min ?? (runMin != null ? Math.min(runMin, tMin ?? runMin) : tMin), min != null ? 144 : temps.length, 144);
  for (const [k, closed, run] of [["max", max, runMax], ["min", min, runMin]] as const)
    if (coverage[k]) (coverage[k] as { of?: string }).of = closed != null ? "day" : run != null ? "running" : "sampled";
  // 数（coverage）はそのまま、品質だけ partial にする（数は実際に使った点の数）。
  if (max == null && out.max != null) out.quality.max = "partial";
  if (min == null && out.min != null) out.quality.min = "partial";
  const rain24 = closingValue("precipitation24h");
  const hourRain = hours.filter((r) => typeof r.rain === "number");
  set(
    "rain",
    rain24 ?? (hourRain.length === 24 ? hourRain.reduce((s, r) => s + (r.rain as number), 0) : null),
    rain24 != null ? 24 : hourRain.length,
    24,
  );
  const sun = hours.filter((r) => typeof r.sun === "number");
  set("sun", sun.length === 24 ? sun.reduce((s, r) => s + (r.sun as number), 0) : null, sun.length, 24);
  return { daily: out, hourly: hours };
}

// The AMeDAS station table is metadata: keep it for the life of the Worker instance.
let amedasTable: Record<string, { kjName: string; type: string; lat: [number, number]; lon: [number, number] }> | null =
  null;

async function amedasStation(station: Station) {
  if (!amedasTable) {
    const r = await fetch("https://www.jma.go.jp/bosai/amedas/const/amedastable.json", {
      signal: AbortSignal.timeout(20_000),
    });
    if (!r.ok) throw new SourceError("観測所の一覧を取得できませんでした。");
    amedasTable = await r.json();
  }
  const entries = Object.entries(amedasTable!);
  let found =
    entries.find(([id, s]) => s.kjName === station.name && +id.slice(0, 2) === station.precNo) ??
    entries.find(([, s]) => s.kjName === station.name);
  if (!found) {
    const lat = station.lat[0] + station.lat[1] / 60;
    const lon = station.lon[0] + station.lon[1] / 60;
    const nearest = entries
      .filter(([, s]) => s.type === "A" || s.type === "S")
      .map(([id, s]) => ({ id, s, d: (lat - s.lat[0] - s.lat[1] / 60) ** 2 + (lon - s.lon[0] - s.lon[1] / 60) ** 2 }))
      .sort((a, b) => a.d - b.d)[0];
    if (nearest && nearest.d < 0.02) found = [nearest.id, nearest.s];
  }
  if (!found) throw new SourceError("この地点の最新観測所を対応付けできませんでした。");
  return { id: found[0], name: found[1].kjName, type: found[1].type };
}

/** Observations for today, or a provisional summary for one of the two previous days. */
export async function observations(station: Station, day: string = jstToday()) {
  const { id, name, type } = await amedasStation(station);
  const latestResponse = await fetch("https://www.jma.go.jp/bosai/amedas/data/latest_time.txt", {
    signal: AbortSignal.timeout(20_000),
  });
  if (!latestResponse.ok) throw new SourceError("最新の観測時刻を取得できませんでした。");
  const latestTime = (await latestResponse.text()).trim();
  const today = jstToday();
  const answer = (data: PointData) => ({ ...parseLivePoint(data, day), stationId: id, stationName: name, stationType: type, date: day, latestTime, provider: "JMA", source: "https://www.jma.go.jp/bosai/amedas/" });
  // Just after midnight JMA has observed nothing of the new day yet (the latest time is still the day
  // before, and the day's first file is not out): that is no observation yet, not a failure to fetch.
  if (day === today && latestTime.slice(0, 10) < day) return answer({});
  const lastHour = day < today ? 23 : latestTime.slice(0, 10) === day ? +latestTime.slice(11, 13) : 0;
  const blocks = Array.from({ length: Math.floor(lastHour / 3) + 1 }, (_, i) => String(i * 3).padStart(2, "0"));
  const results = await Promise.allSettled(
    blocks.map(async (block) => {
      const r = await fetch(`https://www.jma.go.jp/bosai/amedas/data/point/${id}/${compact(day)}_${block}.json`, {
        signal: AbortSignal.timeout(20_000),
      });
      if (!r.ok) throw new SourceError("観測データを取得できませんでした。");
      return (await r.json()) as PointData;
    }),
  );
  const joined: PointData = Object.assign(
    {},
    ...results.filter((r): r is PromiseFulfilledResult<PointData> => r.status === "fulfilled").map((r) => r.value),
  );
  if (!Object.keys(joined).length) throw new SourceError("最新観測データを取得できませんでした。");

  let recent: ReturnType<typeof aggregateRecentDay> | null = null;
  if (day < today) {
    const next = addDays(day, 1);
    try {
      const end = await fetch(`https://www.jma.go.jp/bosai/amedas/data/point/${id}/${compact(next)}_00.json`, {
        signal: AbortSignal.timeout(15_000),
      });
      if (end.ok) {
        const data = (await end.json()) as PointData;
        const key = compact(next) + "000000";
        if (data[key]) joined[key] = data[key];
      }
    } catch {
      // The closing 00:00 observation is optional.
    }
    recent = aggregateRecentDay(joined, day);
  }
  return {
    ...parseLivePoint(joined, day),
    ...(recent ? { rows: recent.hourly, daily: recent.daily } : {}),
    stationId: id,
    stationName: name,
    stationType: type,
    date: day,
    latestTime,
    provider: "JMA",
    source: "https://www.jma.go.jp/bosai/amedas/",
  };
}
