// 並べるの面の切り替え：期間を重ねて見る面と、並べた日の全体の中の位置の面（1/1 渡辺さん「一旦これで実装」「並べるを他の項目へ広げましょう」）。
// まとめ（LinePane）と、空気（LineFace。位置の面は空気の読み取りとグラフ）で同じ形。ほかの項目は切り替えの無い 1 枚（LineFlow.tsx）。「比べる」のまとめ（2 日の比べ）とは別の物。
import type { ReactNode } from "react";
import type { ChartMetric } from "../../chartMetrics";
import type { WeatherStore } from "../../data/store";
import type { MetricId } from "../../metrics";
import { Segmented } from "../kit";
import { PERIODS, PeriodStack } from "../PeriodStack";
import { type LineProp, LineSize, paneOf } from "./LineSize";
import { LineSummary } from "./LineSummary";

interface Props {
  store: WeatherStore | null;
  station: string;
  today: string;
  target: string;
  line: LineProp;
}
const WAYS: { id: "period" | "place"; label: string }[] = [{ id: "period", label: "期間を重ねる" }, { id: "place", label: "全体の中の位置" }];

/** metric が無ければ、まとめの行（天気・最高・最低・降水・日照）。 */
function Period({ line, metric, ...p }: Props & { metric?: ChartMetric }) {
  const pane = paneOf(line);
  const put = (s: Partial<typeof pane>) => line.onPane({ ...pane, ...s });
  return (
    <PeriodStack {...p} last={line.last} lineup={line.lineup} state={pane} onState={put} metric={metric}
      control={
        <select className="chip sm mode" aria-label="前後の日数" value={pane.span} onChange={(e) => put({ span: +e.target.value })}>
          {PERIODS.map((n) => <option key={n} value={n}>前後{n}日</option>)}
        </select>
      } />
  );
}

export function LinePane({ onPick, ...p }: Props & { onPick: (id: MetricId) => void }) {
  const pane = paneOf(p.line);
  return (
    <>
      <div className="cs-face">
        <Segmented label="まとめの見方" value={pane.way} onChange={(way) => p.line.onPane({ ...pane, way })} options={WAYS} />
      </div>
      {pane.way === "period" ? <Period {...p} /> : <LineSummary store={p.store} station={p.station} target={p.target} lineup={p.line.lineup} mode={p.line.state.mode} size={<LineSize line={p.line} />} onPick={onPick} />}
    </>
  );
}

/** 項目の面。children は「全体の中の位置」で出す、その項目の読み取りとグラフ。 */
export function LineFace({ metric, children, ...p }: Props & { metric: ChartMetric; children: ReactNode }) {
  const pane = paneOf(p.line);
  return (
    <>
      <div className="cs-face">
        <Segmented label="項目の見方" value={pane.item} onChange={(item) => p.line.onPane({ ...pane, item })} options={WAYS} />
      </div>
      {pane.item === "period" ? <Period {...p} metric={metric} /> : children}
    </>
  );
}
