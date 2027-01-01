// 並べるの空気の読み取り：PM2.5・黄砂・視程が、並べた日の全体の中でどこにあるか（ほかの項目の読み取りと同じ LinePlaces）。
import { useContext } from "react";
import { AIR_FIRST, useAirDays } from "../../data/air";
import type { WeatherStore } from "../../data/store";
import { dateLabel } from "../../design/format";
import { lineTitle, othersOf, placeOf } from "../../lineupRead";
import { metricById } from "../../metrics";
import { FeelContext } from "../FeelBar";
import { COLORS } from "./ChartMarks";
import { LinePlaces, type PlaceRow } from "./LinePlaces";
import { type LineProp, LineSize } from "./LineSize";
import { placeRows } from "./placeRows";
import { lineWait, useLineDays } from "./useLineDays";

export function AirPlaces({ store, station, target, line }: { store: WeatherStore | null; station: string; target: string; line: LineProp }) {
  const feel = useContext(FeelContext);
  const days = othersOf(line.lineup, target);
  useLineDays(store, station, days, true);
  const air = useAirDays(station, [target, ...days]);
  const cams = (key: "pmMean" | "dustMax", label: string, color: string): PlaceRow => ({
    ...placeOf(key, air.get(target)?.[key] ?? null, days.map((d) => air.get(d)?.[key] ?? null), 0, false),
    label, unit: "µg/m³", digits: 0, color, forecast: air.get(target)?.kind === "forecast", soFar: false, early: false,
  });
  const wait = lineWait(store, station, days, true);
  const rows = [
    cams("pmMean", "PM2.5", COLORS.pm25),
    cams("dustMax", "黄砂", COLORS.dust),
    ...placeRows({ store, station, target, days, feel, metric: metricById("visibility"), keys: ["visibilityMin"] }).map((r) => ({ ...r, label: "視程" })),
  ];
  return (
    <>
      <LinePlaces title={lineTitle(target, line.lineup, line.state.mode, dateLabel)} size={<LineSize line={line} />} rows={rows} {...wait} waiting={wait.waiting || (air.loading ? days.length : 0)} missing={0} />
      {days.some((d) => d < `${AIR_FIRST.slice(0, 4)}`) && <p className="chart-note">PM2.5・黄砂（CAMS）は{AIR_FIRST.slice(0, 4)}年からなので、それより前の年は数えていません。</p>}
    </>
  );
}
