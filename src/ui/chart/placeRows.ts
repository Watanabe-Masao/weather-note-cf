// 並べるの読み取りの行を、項目の線から作る（値の読み方はグラフと同じ ChartSeries.value）。項目の面（LineFlow.tsx）とまとめ（LineSummary.tsx）が使う。
import { jstToday } from "../../../shared/dates";
import { roundJma } from "../../../shared/numbers";
import type { ChartMetric, ChartSeries } from "../../chartMetrics";
import { seriesField, seriesInsufficient } from "../../compareBoardRead";
import type { WeatherStore } from "../../data/store";
import { dayScope, isSoFarItem } from "../../dayDiff";
import { digitsOf } from "../../design/format";
import type { FeelSettings } from "../../../shared/feel";
import { changeIn, placeOf } from "../../lineupRead";
import { COLORS } from "./ChartMarks";
import type { PlaceRow } from "./LinePlaces";

export function placeRows({ store, station, target, days, feel, metric, keys, spread }: {
  store: WeatherStore | null;
  station: string;
  target: string;
  /** 並べた日（対象日を除く）。 */
  days: readonly string[];
  feel: FeelSettings;
  metric: ChartMetric;
  /** 行にする線。 */
  keys: readonly string[];
  /** 1 日の最高と最低の差の行（線の名前 2 つと、行の名前）。 */
  spread?: { top: string; bottom: string; label: string } | null;
}): PlaceRow[] {
  const line = (k: string) => metric.series.find((s) => s.key === k)!;
  const at = (d: string, s: ChartSeries) => {
    const row = store?.getDay(station, d).row;
    return seriesInsufficient(row, s.key) ? null : s.value(row, store?.getHours(station, d).rows ?? null, feel, station);
  };
  const forecast = store?.getDay(station, target).row?.type === "forecast";
  const soFarOf = (k: string) => isSoFarItem(k) && dayScope(store?.getDay(station, target).row, station, k, { a: null, b: null, digits: 1, day: target, today: jstToday(), rest: null }).target === "soFar";
  const row = (key: string, label: string, unit: string, color: string, valueOf: (d: string) => number | null, soFar: boolean): PlaceRow => {
    const digits = digitsOf(unit);
    return { ...placeOf(key, valueOf(target), days.map(valueOf), digits, soFar, changeIn(seriesField(key), target, days)), label, unit: unit === "h" ? "時間" : unit, digits, color, forecast, soFar, early: target === jstToday() && !!metric.needsHours };
  };
  const out = keys.map(line).map((s) => row(s.key, s.label, s.unit ?? metric.unit, COLORS[s.tone], (d) => at(d, s), soFarOf(s.key)));
  if (spread) {
    const [a, b] = [line(spread.top), line(spread.bottom)];
    const gap = (d: string) => {
      const x = at(d, a), y = at(d, b);
      return x == null || y == null ? null : roundJma(x, 1) - roundJma(y, 1);
    };
    out.push(row("spread", spread.label, metric.unit, COLORS.mean, gap, soFarOf(a.key) || soFarOf(b.key)));
  }
  return out;
}
