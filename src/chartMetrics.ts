// What the table and the comparison graph can show: one value (or two) per day, for the
// target days and their partner days. One chip row chooses it for both.

import { isInsufficient, MIN_HOURS, minHoursFor } from "../shared/availability";
import { hasAllHours } from "../shared/fixed";
import { daytimeFeel, type FeelSettings, MJ_PER_HOUR_TO_W, radiationOf } from "../shared/feel";
import { formatNumber } from "../shared/numbers";
import type { WeatherRow } from "../shared/types";
import { run } from "../shared/wpe/op";
import { radiationMidday } from "../shared/wpe/ops/radiation";
import { valOfItem } from "../shared/wpe/series";
import type { Series } from "../shared/wpe/types";
import { censorOf } from "../shared/wpe/vars";
import { DEFAULT_LAT_LON, radiationNightHour, stationLatLon } from "../shared/sunTimes";
import { digitsOf } from "./design/format";
import type { DataColor } from "./design/tokens";
import { dayBrightness, usualShort } from "../shared/brightness";

export type ChartMetricId =
  | "temp"
  | "rain"
  | "radiation"
  | "light"
  | "humidity"
  | "visibility"
  | "wind"
  | "pressure";

export interface ChartSeries {
  key: string;
  label: string;
  /** Data colour (design tokens): one colour, one meaning, everywhere. */
  tone: DataColor;
  /** The day's value; `hours` is that day's hourly rows (empty until loaded). */
  /** `station`: whose sun divides the day (the 肌感 bands, shared/dayParts.ts). */
  value: (row: WeatherRow | null | undefined, hours: WeatherRow[] | null, feel: FeelSettings, station: string | null) => number | null;
  /** β: the value needs the days before (the 最近の基準); the chart reads it through the store. */
  history?: "baseline" | "usualLight";
  /** Only a row of numbers under the graph (neither a line nor a table row). */
  underOnly?: boolean;
  /** Shorter name for the narrow table label column. */
  tableLabel?: string;
  /** Drawn in the graph only, not given a row in the table. */
  graphOnly?: boolean;
  /** A thin line without dots (a reference, such as the mean). */
  thin?: boolean;
  /**
   * The target day's value written by its point (design-system.md 4.1): "above" for the high side
   * of a pair (最高), "below" for the low side (最低), "auto" for a line alone (above at a peak,
   * below in a dip). Left out: no labels (the 肌感 line, references).
   */
  valueLabel?: "above" | "below" | "auto";
  /** A table row only (the graph shows it another way, such as the spread band). */
  tableOnly?: boolean;
  /** A secondary table row, set smaller. */
  minor?: boolean;
  /**
   * The value is the day's own observation even on a forecast day (today's 10〜14時 radiation once JMA has measured it):
   * no Open-Meteo mark (the dotted line, omValue) on that cell.
   */
  observedValue?: (row: WeatherRow | null | undefined, hours: WeatherRow[] | null) => boolean;
  /** Unit when it differs from the item's (snow in cm under rain in mm). */
  unit?: string;
  /** Only forecasts have it: past days leave the cell empty instead of "—". */
  forecastOnly?: boolean;
}

export interface ChartMetric {
  id: ChartMetricId;
  /** The chip's name (about three characters: seven chips share the row). */
  label: string;
  /** The full name for headings when the chip's is short (日照 → 日照時間と明るさ). */
  title?: string;
  unit: string;
  chart: "line" | "bar";
  /** The axis starts at zero. */
  zero: boolean;
  /** Fixed top of the axis (percentages of a chance go to 100). */
  max?: number;
  series: ChartSeries[];
  /** Daily values come from the hourly rows (JMA's daily table has no such column). */
  needsHours?: boolean;
  /** Only forecasts have it: the comparison days (past) never do. */
  forecastOnly?: boolean;
  /** Shown when nothing in the seven days has a value above zero. */
  emptyNote?: string;
  /** Shade between the first two series and print their difference under each day (寒暖差). */
  spread?: string;
  /** Series (and the spread, key "spread") hidden until turned on in the legend. */
  hiddenByDefault?: string[];
  /** Small rows of numbers under the graph, from table-only series (rain chance, snowfall). */
  under?: UnderRow[];
}

export interface UnderRow {
  key: string;
  label: string;
  format: (v: number) => string;
  /** Also a muted row for the comparison days. */
  compare?: boolean;
  /** Left out entirely unless one of the days has a value above zero. */
  onlyWhenAny?: boolean;
}

/** Rows the table shows for an item. `past`: the comparison side, whose days have no forecast-only values. */
export const tableSeries = (m: ChartMetric, past = false) => m.series.filter((s) => !s.graphOnly && !s.underOnly && !(past && s.forecastOnly));

/** Lines the graph draws for an item. */
export const graphSeries = (m: ChartMetric) => m.series.filter((s) => !s.tableOnly && !s.underOnly);

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const field =
  (key: string) =>
  (row: WeatherRow | null | undefined): number | null =>
    num(row?.[key]);

/** Hours a day needs before its highest/lowest hourly value is shown (a partial day would mislead). */
export const EXTREME_MIN_HOURS = MIN_HOURS.extreme;

/**
 * 日の最高・最低・中央値に使う時間の値。観測の時間が1つでもある日（実績の日・今日）は、観測の時間だけを使う：
 * 予報の時間（type: "forecast"）と、観測の行に予報から借りた値（origin[key] === "forecast"）は入れない（12/4 監査、優先度 B。
 * 観測 20 時間 1012 hPa と予報 4 時間 995 hPa で最低が 995 になっていた）。時間の数（minHoursFor）も観測の時間だけで数えるので、
 * 観測が足りない日は一部の値ではなく空になる。すべて予報の時間の日（予報の日）は、これまでどおり予報の値で出す。
 */
function hourValues(hours: WeatherRow[] | null, key: string): number[] {
  const all = hours ?? [];
  const forecastDay = all.length > 0 && all.every((h) => h.type === "forecast");
  const use = forecastDay
    ? all
    : all.filter((h) => h.type !== "forecast" && (h.origin as Record<string, string> | undefined)?.[key] !== "forecast");
  // 資料不足（「]」）の時間は統計に入れない（DS-10、外部レビュー第8回 R8-05）。要る時間数は変えないので、外した分だけ足りなくなる。
  return use.filter((h) => !isInsufficient(h, key)).map((h) => num(h[key])).filter((v): v is number => v != null);
}

/**
 * The day's highest or lowest hourly value of `key` (JMA publishes only the mean sea-level pressure
 * per day, so its extremes come from the hours). Null until enough hours exist (observed hours only on a day with observations).
 */
export function hourlyExtreme(hours: WeatherRow[] | null, key: string, pick: "max" | "min"): number | null {
  const values = hourValues(hours, key);
  if (values.length < minHoursFor(key, hours?.[0]?.date, EXTREME_MIN_HOURS)) return null;
  const v = pick === "max" ? Math.max(...values) : Math.min(...values);
  // 打ち切りのある値（視程の 20 km で止まる）は丸めない：上限か（20 km以上）を、表・文が丸める前の値で見るため（19.97 km を 20 km以上と
  // 取り違えない。12/4 レビュー）。表示の桁は表と文が決める。
  if (censorOf(`hour.${key}`)?.bound === "atLeast") return v;
  return Math.round(v * 10) / 10;
}

/** 添え書きで言う、時間から出す日の最高・最低の名前（12/4 16:30 渡辺さん）。 */
const EXTREME_NOTE_NAME: Record<string, string> = { pressure: "気圧の最高・最低", visibility: "視程の最小・最大" };

export type ExtremeNote = { kind: "waiting"; text: string } | { kind: "partial"; hours: number; text: "観測できた範囲" } | null;

/**
 * 時間から出す日の最高・最低（hourlyExtreme）に添える言葉（12/4 16:30 渡辺さん）。
 * - waiting：今日だけ。観測の時間が足りず値が空のとき、理由を 1 行。過去の欠けた日には出さない。観測の値が 1 時間も無いとき
 *   （その地点に気圧が無い、日付が変わった直後）も出さない（そろう見込みが言えない）。
 * - partial：20〜23 時間の観測から出した値（今日も過去の日も）。24 時間そろえば何も付けない。目視の区間（3時間ごと）は付けない。
 * - すべて予報の時間の日（予報の日）は何も付けない。数え方は hourlyExtreme と同じ（hourValues：予報の時間・借りた値は数えない）。
 */
export function extremeNote(hours: WeatherRow[] | null, key: string, date: string, today: string): ExtremeNote {
  const all = hours ?? [];
  if (!all.length || all.every((h) => h.type === "forecast")) return null;
  const n = hourValues(all, key).length;
  const need = minHoursFor(key, date, EXTREME_MIN_HOURS);
  if (n < need) return date === today && n > 0 ? { kind: "waiting", text: `${EXTREME_NOTE_NAME[key] ?? "最高・最低"}は、観測が${need}時間分そろってから表示します。` } : null;
  if (need === EXTREME_MIN_HOURS && n < MIN_HOURS.fullDay) return { kind: "partial", hours: n, text: "観測できた範囲" };
  return null;
}

/**
 * 時間から出した日の極値が、そろわない時間（20〜23 時間）から出たか。極値（hourlyExtreme）と同じ数え方（hourValues：予報の時間・
 * 借りた値・資料不足の時間は数えない）で決める。まとめの文が時間を自分で数えないための入口（12/13 段1 の完了審査 R1-04：前は
 * まとめの文が「数がある時間」を数え、資料不足の時間も入れていた。23 時間から出した極値を 24 時間そろった値のように言っていた）。
 * 目視の時代の視程（要る回数 7、3 時間ごと）は付けない。予報の日も、欠けた時間があれば付ける（極値はその時間にあったかもしれない。
 * グラフの添え書き extremeNote は予報の日に付けないが、まとめの文は前から付けていた）。
 */
export function extremePartial(hours: WeatherRow[] | null, key: string): boolean {
  const all = hours ?? [];
  if (!all.length) return false;
  const n = hourValues(all, key).length;
  const need = minHoursFor(key, all[0]?.date, EXTREME_MIN_HOURS);
  return n >= need && need === EXTREME_MIN_HOURS && n < MIN_HOURS.fullDay;
}

/**
 * The day's median of an hourly value (needs EXTREME_MIN_HOURS hours, like the extremes). For 視程 the
 * median, not the mean (2026-11-22 渡辺さん「平均はあまり意味がない、中央値では」): the values stop at
 * 20 km and a few hazy hours pull a mean down, while the median is the day's usual view.
 */
export function hourlyMedian(hours: WeatherRow[] | null, key: string): number | null {
  const values = hourValues(hours, key).sort((a, b) => a - b);
  if (values.length < minHoursFor(key, hours?.[0]?.date, EXTREME_MIN_HOURS)) return null;
  const m = values.length / 2;
  const v = values.length % 2 ? values[Math.floor(m)] : (values[m - 1] + values[m]) / 2;
  return Math.round(v * 10) / 10;
}

/**
 * Daily 全天日射量 (MJ/㎡): the forecast row has it; for observations, the 24 hours added up.
 * 実績の日は、24 時間すべてが観測の日射（測った値か、夜の空欄）のときだけ合計する。予報から借りた日射・予報の時間・欠測（×・///）・
 * 未公表・日射の項目が無い時間が1時間でもあれば出さない（DS-01、計画 3.7「観測の統計に借りた予報値を入れない」。12/4 渡辺さん、案1）。
 */
export function dailyRadiation(row: WeatherRow | null | undefined, hours: WeatherRow[] | null, _feel?: unknown, station?: string | null): number | null {
  const own = num(row?.radiation);
  if (own != null && (row?.type === "forecast" || (row?.origin as Record<string, string> | undefined)?.radiation !== "forecast")) return own;
  if (!hours || hours.length < MIN_HOURS.fullDay) return null;
  if (row?.type === "forecast") {
    // 予報の日：予報としての日射量。空欄を 0 と数えるのは夜（日射の観測時間の外、shared/sunTimes.ts の radiationNightHour）だけ。
    // 昼の空欄は欠けなので、合計を出さない（12/13 試験の在り方の外の審査 T1-02、D-P7-02：前は昼の欠けも 0 として足していた）。
    const at = stationLatLon(station) ?? DEFAULT_LAT_LON;
    let total = 0;
    let any = false;
    for (const h of hours) {
      const w = radiationOf(h);
      if (w == null) {
        if (!isNight(h.date, h.n, at)) return null;
        continue;
      }
      total += w / MJ_PER_HOUR_TO_W;
      any = true;
    }
    return any ? Math.round(total * 100) / 100 : null;
  }
  // 1〜24 時がちょうど1回ずつ、その日の行（12/4 12:21 監査 A1：24 行でも重複・別の日の行で 23 時刻のまま合計していた）。
  const date = row?.date ?? hours[0]?.date;
  if (!date || !hasAllHours(date, hours)) return null;
  let total = 0;
  let any = false;
  const at = stationLatLon(station) ?? DEFAULT_LAT_LON;
  for (const h of hours) {
    const mj = observedRadiation(h, at);
    if (mj === undefined) return null;
    if (mj != null) {
      total += mj;
      any = true;
    }
  }
  return any ? Math.round(total * 100) / 100 : null;
}

/**
 * 平均日射（10〜14時、W/㎡）：WPE の演算 radiation.midday@1（shared/wpe/ops/radiation.ts、12/6 外部審査）。
 * 1時間ごとの行から、1つの出どころだけの系列を作って渡す（観測と予報を混ぜない、審査 ⑤⑥）：
 *   - 観測：気象庁の時別の全天日射量（MJ/㎡）。日の行が予報でも（今日）、窓の4時間が観測なら出る。
 *     気象庁の観測でない時間（予報から借りた・予報の時間・速報）は「値なし」。
 *   - 予報：観測の系列で出せず、窓の4時間がすべて Open-Meteo の予報の行なら、その日射（W/m²、前1時間の平均）を、取得の契約の換算で
 *     MJ/㎡ にした系列（12/6 渡辺さん「変数は1つ・換算を契約に」。換算は shared/wpe/series.ts の valOfItem だけ）。
 *     今日の朝のように窓の一部がもう観測なら、予報の系列も観測の系列も4つそろわないので出さない。
 * 品質・疑問値・資料不足の扱いは演算が決める。
 */
export function middayRadiation(row: WeatherRow | null | undefined, hours: WeatherRow[] | null): number | null {
  return middayRadiationOf(row, hours)?.mean ?? null;
}

/** 平均日射（10〜14時）と、その出どころ（obs：気象庁の観測、fc：Open-Meteo の予報）。出せなければ null。 */
export function middayRadiationOf(row: WeatherRow | null | undefined, hours: WeatherRow[] | null): { mean: number; origin: "obs" | "fc" } | null {
  if (!row || !hours?.length) return null;
  const date = row.date ?? hours[0]?.date;
  if (!date) return null;
  const next = new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const stamp = (n: number) => (n === 24 ? `${next}T00:00` : `${date}T${String(n).padStart(2, "0")}:00`);
  const own = hours.filter((h) => h.date === date && Number.isInteger(h.n) && h.n >= 1 && h.n <= 24).sort((a, b) => a.n - b.n);
  // 同じ時刻の行が2つあれば、どちらが正しいか分からないので出さない
  if (new Set(own.map((h) => h.n)).size !== own.length) return null;
  const frame = { from: `${date}T00:00`, to: `${next}T00:00` };
  const meanOf = (s: Series) => {
    const r = run(radiationMidday, s);
    return "finding" in r && typeof r.finding.claim.mean === "number" ? r.finding.claim.mean : null;
  };
  const observed = (h: WeatherRow) => h.type !== "forecast" && h.provider === "JMA" && (h.origin as Record<string, string> | undefined)?.radiation !== "forecast";
  const obs = meanOf({
    var: "hour.radiation",
    key: "radiation",
    unit: "MJ/㎡",
    grain: "1h",
    source: "jma.hourly",
    origin: "obs",
    frame,
    points: own.map((h) => ({ t: stamp(h.n), val: observed(h) ? valOfItem(h, "jma.hourly", "hour.radiation") : { none: "absent" } })),
  });
  if (obs != null) return { mean: obs, origin: "obs" };
  const forecast = (h: WeatherRow) => h.type === "forecast" && h.provider === "Open-Meteo";
  const fc = meanOf({
    var: "hour.radiation",
    key: "radiation",
    unit: "MJ/㎡",
    grain: "1h",
    source: "open-meteo",
    origin: "fc",
    frame,
    points: own.map((h) => ({ t: stamp(h.n), val: forecast(h) ? valOfItem(h, "open-meteo", "hour.radiation") : { none: "absent" } })),
  });
  return fc != null ? { mean: fc, origin: "fc" } : null;
}

/**
 * 観測時間の外の空欄の決まりは shared/sunTimes.ts の radiationNightHour（値が無い理由と同じ）：その1時間が、気象庁の日射の観測時間
 * （日の出の 30 分前〜日の入りの 30 分後）と少しも重ならないときだけ 0 と数える（12/6 渡辺さん・外部審査 7-2。前は太陽が地平線の下なら
 * 夜としていて、観測時間に重なる 17〜18 時の空欄も 0 にしていた）。昼の空欄は欠測として扱う（12/4 12:03）。
 */
const isNight = radiationNightHour;

/** 1時間の観測の日射（MJ/㎡）。夜の空欄は null（0 と数える）。観測の日射と言えない時間（昼の空欄を含む）は undefined。 */
function observedRadiation(h: WeatherRow, at: { lat: number; lon: number }): number | null | undefined {
  const origin = (h.origin as Record<string, string> | undefined) ?? {};
  if (h.type === "forecast" || origin.solar === "forecast" || h.solarSource === "forecast" || origin.radiation === "forecast") return undefined;
  // 資料不足（]）の時間は統計に入れない（DS-10）。部分合計を1日分にしないので、その日は出さない。準正常（)）は数える。
  if (isInsufficient(h, "radiation") || isInsufficient(h, "solar")) return undefined;
  if (typeof h.solar === "number") return h.solar / MJ_PER_HOUR_TO_W;
  const mj = num(h.radiation);
  if (mj != null) return mj;
  // 夜の空欄（気象庁の表に日射の項目があり、値も記号も無い、未公表でない）だけを 0 と数える。欠測・未公表・項目なしは数えない。
  if (!("radiation" in h) || h.raw?.radiation !== "" || (h.unpublished ?? []).includes("radiation")) return undefined;
  // 日射の列が無い表（行の columns に無い、12/6）：空欄は「日射が無い」ではなく、その項目が無い。数えない（日の合計を出さない）。
  if (Array.isArray(h.columns) && !h.columns.includes("radiation")) return undefined;
  return isNight(h.date, h.n, at) ? null : undefined;
}

export const CHART_METRICS: ChartMetric[] = [
  {
    id: "temp",
    label: "気温",
    unit: "℃",
    chart: "line",
    zero: false,
    series: [
      { key: "max", label: "最高", tone: "hot", value: field("max"), valueLabel: "above" },
      { key: "min", label: "最低", tone: "cold", value: field("min"), valueLabel: "below" },
      { key: "temp", label: "平均", tone: "mean", value: field("temp"), thin: true, minor: true },
      {
        key: "range",
        label: "寒暖差",
        tone: "mean",
        value: (r) => {
          const max = num(r?.max);
          const min = num(r?.min);
          return max == null || min == null ? null : Math.round((max - min) * 10) / 10;
        },
        tableOnly: true,
        minor: true,
      },
      // 肌感 for the day: mean of the 日中・昼・夕方 band values (肌感（日なた） or 肌感（日かげ）).
      { key: "feel", label: "肌感", tone: "feel", value: (_r, hours, feel, station) => daytimeFeel(hours ?? [], feel, station), graphOnly: true },
      // β: the running mean of past daily means (src/beta/adaptation.ts), a thin reference line.
      { key: "baseline", label: "最近の基準β", tone: "mean", value: () => null, history: "baseline", graphOnly: true, thin: true },
    ],
    spread: "寒暖差",
    hiddenByDefault: ["temp"],
  },
  {
    id: "rain",
    label: "降水",
    unit: "mm",
    chart: "bar",
    zero: true,
    series: [
      { key: "rain", label: "降水量", tone: "rain", value: field("rain") },
      // Snow is in cm and rain chance in %: table rows and marks under the graph, never stacked on the bars.
      { key: "snow", label: "降雪", tone: "snow", value: field("snow"), tableOnly: true, minor: true, unit: "cm" },
      {
        key: "probability",
        label: "確率",
        tone: "rain",
        value: (r) => (r?.type === "forecast" ? num(r.probability) : null),
        tableOnly: true,
        minor: true,
        unit: "%",
        forecastOnly: true,
      },
    ],
    under: [
      { key: "probability", label: "確率", format: (v) => `${Math.round(v)}%` },
      { key: "snow", label: "雪", format: (v) => (v > 0 ? `❄${v}` : ""), compare: true, onlyWhenAny: true },
    ],
  },
  {
    // 日差し: 全天日射量, the sun's warming power (what 肌感（日なた） uses). 日照 and 明るさ are their own item.
    id: "radiation",
    label: "日差し",
    unit: "MJ/㎡",
    chart: "bar",
    zero: true,
    needsHours: true,
    series: [
      { key: "radiation", label: "日射量", tone: "radiation", value: dailyRadiation },
      // 平均日射（10〜14時、12/6 渡辺さん・外部審査）：正午に近い4時間の平均の強さ。表の行だけ（グラフは日射量の棒）。
      { key: "radiationMidday", label: "平均日射（10〜14時）", tableLabel: "10〜14", tone: "radiation", value: (r, h) => middayRadiation(r, h), observedValue: (r, h) => middayRadiationOf(r, h)?.origin === "obs", tableOnly: true, minor: true, unit: "W/㎡" },
    ],
  },
  {
    // 日照時間と明るさ: what the eye gets. 日照 (how long the sun shone) as the bars — the light is
    // computed from it (shared/brightness.ts: the same inputs for records and forecasts) — with
    // 明るさ under them: the hours that were 明るい or brighter (1,000 lx and up), and the day's
    // daylight against the 7 days before (順応 over days; the chart reads it through the store).
    id: "light",
    label: "日照",
    title: "日照と明るさ",
    unit: "h",
    chart: "bar",
    zero: true,
    needsHours: true,
    series: [
      { key: "sun", label: "日照", tone: "sun", value: field("sun") },
      { key: "usualLight", label: "いつも比", tone: "sun", value: () => null, history: "usualLight", underOnly: true },
      { key: "brightHours", label: "明るい時間", tableLabel: "明るい", tone: "sun", value: (_r, h, _f, station) => (h?.length ? dayBrightness(h, station).brightHours : null), tableOnly: true, minor: true, unit: "時間" },
    ],
    under: [
      { key: "brightHours", label: "明るい", format: (v) => `${v}h`, compare: true },
      { key: "usualLight", label: "いつも比", format: usualShort, compare: true },
    ],
  },
  {
    id: "humidity",
    label: "湿度",
    unit: "%",
    chart: "line",
    zero: false,
    series: [
      { key: "humidity", label: "平均", tone: "humidity", value: field("humidity"), valueLabel: "above" },
      { key: "humidityMin", label: "最小", tone: "humidityLow", value: field("humidityMin"), valueLabel: "below" },
    ],
  },
  {
    // 視程（見通しの距離、km）：気象台の視程計（高知など）と予報。日の値は1時間ごとから（最も見通しの悪い時間と中央値）。
    // 上限 20 km（それより遠くは 20）。視程計の無い地点は値なし。代表の値は平均ではなく中央値（上限で止まり、
    // 霞んだ数時間に引っぱられるため）。
    id: "visibility",
    label: "視程",
    // 帯とシートの名前は「空気」（11/25：PM2.5・黄砂と視程を1つの項目に。表の行は視程のまま）。
    title: "空気",
    unit: "km",
    chart: "line",
    zero: true,
    max: 20,
    needsHours: true,
    // 最大と中央値は、はじめは消しておく（気温の平均と同じ。最大は「幅」で棒の上の端、中央値は棒の印になる）。
    hiddenByDefault: ["visibilityMax", "visibilityMedian"],
    series: [
      { key: "visibilityMin", label: "最小", tone: "visibility", value: (_r, h) => hourlyExtreme(h, "visibility", "min"), valueLabel: "below" },
      // 最大は「幅」の棒の上の端（ほとんどの日は上限の 20）。線では出さない（ほぼ20の平らな線になる）。
      { key: "visibilityMax", label: "最大", tone: "visibility", value: (_r, h) => hourlyExtreme(h, "visibility", "max"), graphOnly: true },
      { key: "visibilityMedian", label: "中央値", tone: "mean", value: (_r, h) => hourlyMedian(h, "visibility"), thin: true, minor: true },
    ],
  },
  {
    // The mean wind is what you feel through the day, so it gets the axis; the strongest gust
    // (several times larger) would flatten it, so it is a row of numbers under the graph instead.
    id: "wind",
    label: "風速",
    unit: "m/s",
    chart: "line",
    zero: true,
    series: [
      { key: "wind", label: "平均", tone: "wind", value: field("wind"), valueLabel: "auto" },
      { key: "gust", label: "最大瞬間", tableLabel: "瞬間", tone: "gust", value: field("gust"), tableOnly: true, minor: true },
    ],
    under: [{ key: "gust", label: "瞬間", format: (v) => formatNumber(v, digitsOf("m/s")), compare: true }],
  },
  {
    // Like temperature: the day's highest and lowest (from the hours) with the mean as a thin line.
    id: "pressure",
    label: "気圧",
    unit: "hPa",
    chart: "line",
    zero: false,
    needsHours: true,
    // 平均 is off at first: 最高・最低 and their comparison days are four lines already (on in the legend).
    hiddenByDefault: ["pressure"],
    series: [
      { key: "pressureMax", label: "最高", tone: "pressureHigh", value: (_r, h) => hourlyExtreme(h, "pressure", "max"), valueLabel: "above" },
      { key: "pressureMin", label: "最低", tone: "pressureLow", value: (_r, h) => hourlyExtreme(h, "pressure", "min"), valueLabel: "below" },
      { key: "pressure", label: "平均", tone: "mean", value: field("pressure"), thin: true, minor: true },
    ],
  },
];

export const chartMetricById = (id: ChartMetricId) => CHART_METRICS.find((m) => m.id === id)!;
