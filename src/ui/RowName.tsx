// グラフの読み取りの表の、行の名前。今日ここまでの値なら範囲を付ける（「今日ここまでの最高」、K4-01）。ほかは表の名前のまま。
import type { ReactNode } from "react";
import { jstToday } from "../../shared/dates";
import type { ChartSeries } from "../chartMetrics";
import type { WeatherStore } from "../data/store";
import { dayScope, isSoFarItem, soFarName } from "../dayDiff";
import { SaidText } from "./SaidText";

export function rowNameOf(store: WeatherStore | null | undefined, station: string, day: string, { key, label }: Pick<ChartSeries, "key" | "label">): ReactNode {
  if (!isSoFarItem(key)) return label;
  const said = soFarName(dayScope(store?.getDay(station, day).row, station, key, { a: null, b: null, digits: 1, day, today: jstToday(), rest: null }), key);
  return said ? <SaidText said={said} /> : label;
}
