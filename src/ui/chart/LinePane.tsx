// 並べるの「まとめ」（1/1 渡辺さん「一旦これで実装」）：期間を重ねて見る面と、並べた日の全体の中の位置の面。「比べる」のまとめ（2 日の比べ）とは別の物。
import type { WeatherStore } from "../../data/store";
import type { MetricId } from "../../metrics";
import { Segmented } from "../kit";
import { PERIODS, PeriodStack } from "../PeriodStack";
import { type LineProp, LineSize } from "./LineSize";
import { LineSummary } from "./LineSummary";

/** 面の選び。App が持つので、項目へ行って戻っても残る（端末には覚えない）。 */
export interface LinePaneState {
  way: "period" | "place";
  /** 並べた日の前後の日数。 */
  span: number;
  /** 重ねる札の数。 */
  count: number;
  /** 「日付を足す」で足した日。 */
  added: string[];
}
const FIRST: LinePaneState = { way: "period", span: 7, count: 3, added: [] };

export function LinePane({ store, station, today, last, target, line, state = FIRST, onState, onPick }: {
  store: WeatherStore | null;
  station: string;
  today: string;
  last: string;
  target: string;
  line: LineProp;
  state?: LinePaneState;
  onState: (s: LinePaneState) => void;
  onPick: (id: MetricId) => void;
}) {
  const put = (p: Partial<LinePaneState>) => onState({ ...state, ...p });
  return (
    <>
      <div className="cs-face">
        <Segmented label="まとめの見方" value={state.way} onChange={(way) => put({ way })} options={[{ id: "period", label: "期間を重ねる" }, { id: "place", label: "全体の中の位置" }]} />
      </div>
      {state.way === "period" ? (
        <PeriodStack store={store} station={station} today={today} last={last} lineup={line.lineup} target={target} state={state} onState={put}
          control={
            <select className="chip sm mode" aria-label="前後の日数" value={state.span} onChange={(e) => put({ span: +e.target.value })}>
              {PERIODS.map((n) => <option key={n} value={n}>前後{n}日</option>)}
            </select>
          } />
      ) : (
        <LineSummary store={store} station={station} target={target} lineup={line.lineup} mode={line.state.mode} size={<LineSize line={line} />} onPick={onPick} />
      )}
    </>
  );
}
