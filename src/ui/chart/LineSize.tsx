// 並べる数を選ぶ欄（読み取りの欄の右上）。下の表・グラフ・まとめが、同じ数で並ぶ。
import type { Lineup, LineState } from "../../lineup";
import { LINE_SIZES, sizeText } from "../../lineupRead";

/** 面の選び。App が持つので、項目を行き来しても残る（端末には覚えない）。 */
export interface LinePaneState {
  /** まとめの面。 */
  way: "period" | "place";
  /** 項目の面（全項目で共通）。 */
  item: "period" | "place";
  /** 位置の面の下の図：時刻ごとの濃淡か、一日の値の棒。 */
  mark: "hours" | "day";
  /** 並べた日の前後の日数。 */
  span: number;
  /** 重ねる札の数。 */
  count: number;
  /** 「日付を足す」で足した日。 */
  added: string[];
}
const FIRST: LinePaneState = { way: "period", item: "place", mark: "hours", span: 7, count: 3, added: [] };

/** 並べるの並びと選びを、グラフとまとめに渡す形。 */
export interface LineProp {
  lineup: Lineup;
  state: LineState;
  onLine: (key: "line", v: LineState) => void;
  /** 予報のある最後の日。 */
  last: string;
  pane?: LinePaneState;
  onPane: (s: LinePaneState) => void;
}
export const paneOf = (line: LineProp): LinePaneState => line.pane ?? FIRST;

export function LineSize({ line: { state: line, onLine } }: { line: LineProp }) {
  if (line.mode === "custom") return null;
  return (
    <select className="chip sm mode" aria-label="並べる数" value={line.size} onChange={(e) => onLine("line", { ...line, size: +e.target.value })}>
      {[...LINE_SIZES, 0].map((n) => <option key={n} value={n}>{n ? sizeText(line.mode, n) : "全部"}</option>)}
    </select>
  );
}
