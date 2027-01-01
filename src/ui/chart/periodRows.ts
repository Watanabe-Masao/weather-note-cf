// 並べるの「期間を重ねる」の札の行（src/ui/PeriodStack.tsx）：まとめは天気の要る 4 つ、項目ごとは比べる表と同じ行。値の読み方は表・グラフと同じ ChartSeries.value。
import type { FeelSettings } from "../../../shared/feel";
import type { ChartMetric, ChartSeries } from "../../chartMetrics";
import { tableSeries } from "../../chartMetrics";
import { seriesField, seriesInsufficient } from "../../compareBoardRead";
import type { AirDays } from "../../data/air";
import { dayStateOf, hoursStateOf } from "../../data/dayStates";
import type { WeatherStore } from "../../data/store";
import { digitsOf } from "../../design/format";
import { metricById } from "../../metrics";
import { COLORS } from "./ChartMarks";

export interface PeriodRow {
  key: string;
  label: string;
  /** 知らせの文で使う名前（「風速」）。 */
  name: string;
  unit: string;
  digits: number;
  color: string;
  /** 測り方の変わり目の台帳の項目。 */
  field: string;
  /** 数の上に、0 からの棒を描く。 */
  bar: boolean;
  /** 棒の目盛りの上の端（決まっている項目だけ）。 */
  top?: number;
  /** 0 より大きい日が無ければ行を出さない（降雪）。 */
  onlyWhenAny: boolean;
  at: (date: string) => { v: number | null; loading: boolean; insufficient: boolean };
}
export interface PeriodItem {
  rows: PeriodRow[];
  /** 最高から最低までの棒にする行。 */
  range: { top: PeriodRow; bottom: PeriodRow } | null;
}

/** 幅の棒にする項目の、上と下の行。 */
const ENDS: Partial<Record<ChartMetric["id"], [string, string]>> = { temp: ["max", "min"], pressure: ["pressureMax", "pressureMin"] };
/** 時間ごとの値が要る項目か（日の値だけで全部の行が出る項目は頼まない）。 */
export const periodHours = (metric?: ChartMetric) => !!metric?.needsHours;

export function periodItem({ store, station, feel, metric, air }: { store: WeatherStore | null; station: string; feel: FeelSettings; metric?: ChartMetric; /** 空気だけが使う。 */ air?: AirDays }): PeriodItem {
  const rowOf = (m: ChartMetric, s: ChartSeries, over: Partial<PeriodRow> = {}): PeriodRow => {
    const unit = s.unit ?? m.unit, hourly = periodHours(metric);
    return {
      key: s.key, label: s.tableLabel ?? s.label, name: m.label, unit, digits: digitsOf(unit), color: COLORS[s.tone], field: seriesField(s.key), bar: false, onlyWhenAny: s.key === "snow",
      at: (d) => {
        const row = store?.getDay(station, d).row;
        return { v: s.value(row, store?.getHours(station, d).rows ?? null, feel, station), loading: dayStateOf(store, station, d) === "loading" || (hourly && hoursStateOf(store, station, d) === "loading"), insufficient: seriesInsufficient(row, s.key) };
      },
      ...over,
    };
  };
  const of = (id: "temp" | "rain" | "light", { key, label }: { key: string; label: string }) => {
    const m = metricById(id);
    return rowOf(m, m.series.find((s) => s.key === key)!, { label, name: label });
  };
  if (!metric) return { rows: [of("temp", { key: "max", label: "最高" }), of("temp", { key: "min", label: "最低" }), of("rain", { key: "rain", label: "降水" }), of("light", { key: "sun", label: "日照" })], range: null };
  if (metric.id === "visibility") {
    const cams = (key: "pmMean" | "dustMax", label: string, color: string): PeriodRow => ({
      key, label, name: label, unit: "µg/m³", digits: 0, color, field: key, bar: true, onlyWhenAny: false,
      at: (d) => ({ v: air?.get(d)?.[key] ?? null, loading: !!air?.loading && !air.get(d), insufficient: false }),
    });
    return { rows: [cams("pmMean", "PM2.5", COLORS.pm25), cams("dustMax", "黄砂", COLORS.dust), rowOf(metric, metric.series[0]!, { label: "視程", bar: true, top: metric.max })], range: null };
  }
  const ends = ENDS[metric.id];
  const rows = tableSeries(metric, true).filter((s) => !s.history).map((s, i) => rowOf(metric, s, { bar: !ends && i === 0 }));
  const find = (k: string) => rows.find((r) => r.key === k)!;
  return { rows, range: ends ? { top: find(ends[0]), bottom: find(ends[1]) } : null };
}
