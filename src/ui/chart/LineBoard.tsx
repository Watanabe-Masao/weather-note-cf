// 並べるの引き出しの中身：まとめ、空気（3 段の図）、ほかの項目（切り替えの無い 1 枚）のどれを出すか。App に置くと最初に読む JS が増えるので、ここで分ける。
import type { WeatherStore } from "../../data/store";
import { type MetricId, metricById } from "../../metrics";
import { AirCompareDays } from "../AirCompare";
import { LineFlow } from "./LineFlow";
import { LinePane } from "./LinePane";
import type { LineProp } from "./LineSize";

export function LineBoard({ summary, metric, onPick, onOpenHours, ...p }: {
  store: WeatherStore | null;
  station: string;
  today: string;
  target: string;
  line: LineProp;
  summary: boolean;
  metric: MetricId;
  /** まとめで項目を押した。 */
  onPick: (id: MetricId) => void;
  onOpenHours: (date: string) => void;
}) {
  if (summary) return <LinePane {...p} onPick={onPick} />;
  if (metric === "visibility") return <AirCompareDays {...p} partner={() => null} onPickDay={onOpenHours} />;
  return <LineFlow {...p} metric={metricById(metric)} onOpenHours={onOpenHours} />;
}
