// 差を作る所（src/ui/chartDiff.ts・src/hourCompareRead.ts）の答えを、試験で読む文字にする。画面は Said のまま描く（src/ui/DiffText.tsx）。
// 差を書かないとき（null）は "" とする。
import { readSaid } from "../../shared/said";
import * as hours from "../../src/hourCompareRead";
import { type DiffSaid, minutesDiffOf } from "../../src/shownDiff";
import * as chart from "../../src/ui/chartDiff";

const text = (d: DiffSaid | null) => (d ? readSaid(d.signed) : "");
const cells = ({ a, b, diff }: ReturnType<typeof chart.tableCells>) => ({ a, b, diff: text(diff) });

export const tableCells = (...x: Parameters<typeof chart.tableCells>) => cells(chart.tableCells(...x));
export const summaryCells = (...x: Parameters<typeof chart.summaryCells>) => cells(chart.summaryCells(...x));
export const hourDiff = (...x: Parameters<typeof hours.hourDiff>) => text(hours.hourDiff(...x));
export const pairDiff = (...x: Parameters<typeof hours.pairDiff>) => text(hours.pairDiff(...x));
/** 日の出の差。 */
export const sunMinutes = (a: number | null, b: number | null): string => {
  const said = minutesDiffOf(a, b);
  return said ? readSaid(said) : "";
};
/** 時刻ごとの視程の差。 */
export const visibilityDiff = (a: number | null, b: number | null) => hourDiff("visibility", "km", a, b);
