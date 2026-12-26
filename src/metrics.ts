// What the table and the comparison graph can show: one value (or two) per day, for the
// target days and their partner days. One chip row chooses it for both.
// 「比べる」「日ごと」だけが使うので、後から読む（src/ui/boardParts.ts）。項目の名前と単位は src/metricNames.ts。
import { dayBrightness, usualShort } from "../shared/brightness";
import { dayRangeOf } from "../shared/claims/dayRange";
import { daytimeFeel } from "../shared/feel";
import { formatNumber } from "../shared/numbers";
import type { WeatherRow } from "../shared/types";
import { type MiddayRadiation, middayRadiationOfDay } from "../shared/wpe/public";
import { type ChartMetric, dailyRadiation, hourlyExtreme, hourlyMedian } from "./chartMetrics";
import { digitsOf, num } from "./design/format";
import { metricHead, type MetricId } from "./metricNames";

export type { MetricId } from "./metricNames";
export type Metric = ChartMetric;

const field =
  (key: string) =>
  (row: WeatherRow | null | undefined): number | null =>
    num(row?.[key]);

/** 平均日射（10〜14時、W/㎡）。計算と、観測と予報を混ぜない決まりは WPE の公開の入口（shared/wpe/public.ts の middayRadiationOfDay）。 */
export function middayRadiation(row: WeatherRow | null | undefined, hours: WeatherRow[] | null): number | null {
  return middayRadiationOf(row, hours)?.mean ?? null;
}

/** 平均日射（10〜14時）と、その出どころ（obs：気象庁の観測、fc：Open-Meteo の予報）。出せなければ null。 */
export function middayRadiationOf(row: WeatherRow | null | undefined, hours: WeatherRow[] | null): MiddayRadiation | null {
  const date = row && hours?.length ? (row.date ?? hours[0]?.date) : null;
  return date && hours ? middayRadiationOfDay(date, hours) : null;
}

export const METRICS: ChartMetric[] = [
  {
    ...metricHead("temp"),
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
        value: (r) => dayRangeOf(num(r?.max), num(r?.min)),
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
    ...metricHead("rain"),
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
    ...metricHead("radiation"),
    chart: "bar",
    zero: true,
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
    ...metricHead("light"),
    chart: "bar",
    zero: true,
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
    ...metricHead("humidity"),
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
    ...metricHead("visibility"),
    chart: "line",
    zero: true,
    max: 20,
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
    ...metricHead("wind"),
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
    ...metricHead("pressure"),
    chart: "line",
    zero: false,
    // 平均 is off at first: 最高・最低 and their comparison days are four lines already (on in the legend).
    hiddenByDefault: ["pressure"],
    series: [
      { key: "pressureMax", label: "最高", tone: "pressureHigh", value: (_r, h) => hourlyExtreme(h, "pressure", "max"), valueLabel: "above" },
      { key: "pressureMin", label: "最低", tone: "pressureLow", value: (_r, h) => hourlyExtreme(h, "pressure", "min"), valueLabel: "below" },
      { key: "pressure", label: "平均", tone: "mean", value: field("pressure"), thin: true, minor: true },
    ],
  },
];

export const metricById = (id: MetricId): Metric => METRICS.find((m) => m.id === id)!;

/** Table and axis values: the design rule for digits per unit. */
export { formatValue } from "./design/format";
