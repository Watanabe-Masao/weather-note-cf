// 並べる数を選ぶ欄（読み取りの欄の右上）。下の表・グラフ・まとめが、同じ数で並ぶ。
import type { Lineup, LineState } from "../../lineup";
import { LINE_SIZES, sizeText } from "../../lineupRead";

/** 並べるの並びと選びを、グラフとまとめに渡す形。 */
export interface LineProp {
  lineup: Lineup;
  state: LineState;
  onLine: (key: "line", v: LineState) => void;
}

export function LineSize({ line: { state: line, onLine } }: { line: LineProp }) {
  if (line.mode === "custom") return null;
  return (
    <select className="chip sm mode" aria-label="並べる数" value={line.size} onChange={(e) => onLine("line", { ...line, size: +e.target.value })}>
      {[...LINE_SIZES, 0].map((n) => <option key={n} value={n}>{n ? sizeText(line.mode, n) : "全部"}</option>)}
    </select>
  );
}
