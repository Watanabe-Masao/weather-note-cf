// 並べるの「まとめ」：項目ごとに 1 行で、並べた日の全体の中での対象日の位置。行を押すと、その項目の並びへ。
import { type ReactNode, useContext } from "react";
import type { CompareMode } from "../../../shared/facts";
import type { WeatherStore } from "../../data/store";
import { dateLabel } from "../../design/format";
import type { Lineup } from "../../lineup";
import { lineTitle, othersOf } from "../../lineupRead";
import { type MetricId, metricById } from "../../metrics";
import { FeelContext } from "../FeelBar";
import { LinePlaces } from "./LinePlaces";
import { placeRows } from "./placeRows";
import { lineWait, useLineDays } from "./useLineDays";

const ITEMS: { id: MetricId; keys: string[]; name?: string }[] = [
  { id: "temp", keys: ["max", "min"] },
  { id: "light", keys: ["sun"] },
  { id: "rain", keys: ["rain"] },
  { id: "wind", keys: ["wind"], name: "風速" },
  { id: "humidity", keys: ["humidity"], name: "湿度" },
  { id: "pressure", keys: ["pressure"], name: "気圧" },
];

export function LineSummary({ store, station, target, lineup, mode, size, onPick }: { store: WeatherStore | null; station: string; target: string; lineup: Lineup; mode: CompareMode; size: ReactNode; onPick: (id: MetricId) => void }) {
  const feel = useContext(FeelContext);
  const days = othersOf(lineup, target);
  useLineDays(store, station, days);
  const rows = ITEMS.flatMap(({ id, keys, name }) => placeRows({ store, station, target, days, feel, metric: metricById(id), keys }).map((r) => ({ ...r, label: name ?? r.label, onPick: () => onPick(id) })));
  return (
    <>
      <LinePlaces brief title={lineTitle(target, lineup, mode, dateLabel)} size={size} rows={rows} {...lineWait(store, station, days)} missing={0} />
      <p className="chart-note">行を押すと、その項目の並びへ移ります。</p>
    </>
  );
}
