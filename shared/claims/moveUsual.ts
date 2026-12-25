// 状態：何日前かの予報が、これまで、そのあと何℃動いたか（「ふだんの動き」。12/25 渡辺さん「進めて、先に見本を作る」「案A」）。
// いまの予報がこれから動くかの見立てではない。その日の手がかり（shared/claims/forecastMove.ts）は見ず、同じ季節・同じ日数前の過去の予報を数えた物だけ。
//
// 数え方（research/forecast-move/README.md「ふだんの動き」、fm02.py）：高知、対象日 2021-11〜2026-10。
//   最高は前日の発表まで、最低は 2 日前の発表まで。前日の最低は朝 0〜9 時の値で、2 日前までの一日の最低とは量が違うので、つなげない。
//   だから 2 日前の最低は「数えない」（last）。季節で割合が違うので（最高の 3 日前の 1℃ 以内：冬 85%・春 75%）、対象日の季節で分ける。
import { seasonOf } from "../seasonCalendar";
import type { MoveItem } from "./forecastMove";
import { MOVE_GROUNDS } from "./moveGrounds";

type Season = "winter" | "spring" | "summer" | "autumn";
/** 動きごとの日数：3℃ 以上下がった・−2・−1・同じ・+1・+2・3℃ 以上上がった。 */
type Counts = readonly [number, number, number, number, number, number, number];
/** 数えた地点。ほかの地点には使わない。 */
const STATION = "47893";
/** 図の列の動きの大きさ（step ℃、more は 3℃ 以上）と、COUNTS のどの欄を足すか。上へと下へは分けない：左右の偏りが 2 つの期間でそろったのは
 *  44 組のうち 4 組だけで、点を左右に置くと「上がる・下がる」の見込みに見えるため（独立レビュー CH-03）。 */
const SIZES = [
  { size: "same", step: 0, at: [3] },
  { size: "one", step: 1, at: [2, 4] },
  { size: "two", step: 2, at: [1, 5] },
  { size: "more", step: 3, at: [0, 6] },
] as const;
export type MoveSize = (typeof SIZES)[number]["size"];
const { near: NEAR, dots: DOTS } = MOVE_GROUNDS["move.usual"].value;

const COUNTS: Readonly<Record<MoveItem, Readonly<Record<number, Readonly<Record<Season, Counts>>>>>> = {
  max: {
    7: { winter: [49, 57, 91, 115, 91, 29, 19], spring: [35, 40, 84, 96, 89, 63, 53], summer: [30, 35, 66, 104, 96, 70, 59], autumn: [31, 36, 89, 110, 99, 50, 30] },
    6: { winter: [32, 58, 94, 135, 92, 29, 11], spring: [25, 48, 79, 104, 97, 61, 46], summer: [30, 32, 61, 102, 117, 72, 46], autumn: [27, 38, 81, 126, 110, 39, 25] },
    5: { winter: [24, 48, 97, 153, 88, 26, 15], spring: [30, 44, 87, 114, 97, 51, 37], summer: [30, 28, 68, 117, 116, 67, 34], autumn: [20, 33, 107, 131, 101, 36, 19] },
    4: { winter: [18, 43, 104, 154, 94, 28, 10], spring: [21, 49, 95, 121, 91, 48, 35], summer: [21, 38, 74, 123, 125, 55, 24], autumn: [19, 27, 106, 140, 114, 26, 16] },
    3: { winter: [15, 28, 98, 186, 100, 20, 4], spring: [21, 39, 85, 142, 117, 32, 24], summer: [15, 33, 84, 138, 125, 48, 17], autumn: [14, 36, 93, 165, 105, 30, 6] },
    2: { winter: [10, 20, 95, 207, 104, 15, 0], spring: [19, 33, 98, 161, 105, 33, 11], summer: [13, 39, 87, 147, 126, 37, 11], autumn: [9, 37, 87, 180, 118, 15, 4] },
  },
  min: {
    7: { winter: [34, 44, 99, 138, 80, 35, 21], spring: [27, 48, 78, 101, 101, 60, 45], summer: [6, 28, 83, 157, 139, 41, 6], autumn: [36, 60, 95, 128, 71, 32, 23] },
    6: { winter: [28, 45, 98, 146, 98, 25, 11], spring: [22, 44, 82, 117, 104, 55, 36], summer: [6, 27, 78, 185, 126, 32, 6], autumn: [25, 65, 95, 142, 70, 35, 14] },
    5: { winter: [16, 33, 100, 175, 98, 21, 8], spring: [15, 36, 85, 139, 101, 60, 24], summer: [5, 25, 77, 210, 119, 21, 3], autumn: [7, 49, 96, 172, 88, 29, 6] },
    4: { winter: [9, 29, 110, 178, 95, 23, 7], spring: [8, 32, 91, 154, 124, 37, 14], summer: [4, 22, 91, 222, 107, 11, 3], autumn: [4, 30, 106, 188, 94, 22, 4] },
    3: { winter: [5, 26, 100, 228, 75, 13, 4], spring: [7, 18, 81, 187, 134, 30, 3], summer: [2, 11, 89, 260, 92, 5, 1], autumn: [6, 17, 94, 223, 89, 19, 1] },
  },
};
const SEASON: Readonly<Record<12 | 3 | 6 | 9, Season>> = { 12: "winter", 3: "spring", 6: "summer", 9: "autumn" };

/** 図の 1 列：動きの大きさと、10 日のうちの日の数。 */
export interface MoveColumn {
  size: MoveSize;
  dots: number;
  /** 1℃ 以内の動きか。 */
  near: boolean;
}
export type MoveUsual =
  | {
      kind: "ok";
      item: MoveItem;
      lead: number;
      /** 対象日（季節の名前はここから）。 */
      day: string;
      /** 数えた日数。 */
      days: number;
      /** 10 日のうち、1℃ 以内の動きだった日の数。 */
      nearDays: number;
      columns: readonly MoveColumn[];
      /** いまの予報から 1℃ 以内の気温。 */
      around: { lo: number; hi: number };
      groundsIds: readonly ["move.usual"];
    }
  /** 2 日前の最低：一日の最低の予報は、これが最後。 */
  | { kind: "last"; item: "min" }
  | { kind: "none"; why: "station" | "lead" | "value" };

/** 全部で total 個になるように、割合の大きさで分ける（端数の大きい順に 1 つずつ足す。同じなら動きの小さい方）。 */
function shareOut(counts: readonly { i: number; n: number }[], total: number): Map<number, number> {
  const all = counts.reduce((a, c) => a + c.n, 0);
  const parts = counts.map(({ i, n }) => ({ i, whole: Math.floor((total * n) / all), rest: (total * n) % all }));
  const left = total - parts.reduce((a, p) => a + p.whole, 0);
  const order = [...parts].sort((a, b) => b.rest - a.rest || a.i - b.i);
  return new Map(parts.map((p) => [p.i, p.whole + (order.indexOf(p) < left ? 1 : 0)]));
}

/** 対象日 day の lead 日前の週間予報（最高・一日の最低）が issue℃ のとき、これまでの同じ季節の予報はどう動いたか。 */
export function moveUsualOf(q: { station: string; item: MoveItem; day: string; lead: number; issue: number | null }): MoveUsual {
  if (q.station !== STATION) return { kind: "none", why: "station" };
  if (q.issue == null || !Number.isInteger(q.issue)) return { kind: "none", why: "value" };
  if (q.item === "min" && q.lead === 2) return { kind: "last", item: "min" };
  const counts = COUNTS[q.item][q.lead]?.[SEASON[seasonOf(q.day).startMonth]];
  if (!counts) return { kind: "none", why: "lead" };
  const issue = q.issue;
  const cells = SIZES.map(({ size, step, at }, i) => ({ i, size, n: at.map((c) => counts[c]).reduce((a, c) => a + c, 0), near: step <= NEAR }));
  const days = cells.reduce((a, c) => a + c.n, 0);
  // 1℃ 以内かどうかで先に 10 日を分け、その中を列に分ける（文の「10 日に N 日」と、図の色の点の数が必ず合う）。
  const nearDays = Math.round((DOTS * cells.reduce((a, c) => a + (c.near ? c.n : 0), 0)) / days);
  const dots = new Map([...shareOut(cells.filter((c) => c.near), nearDays), ...shareOut(cells.filter((c) => !c.near), DOTS - nearDays)]);
  return { kind: "ok", item: q.item, lead: q.lead, day: q.day, days, nearDays, columns: cells.map((c) => ({ size: c.size, dots: dots.get(c.i)!, near: c.near })), around: { lo: issue - NEAR, hi: issue + NEAR }, groundsIds: ["move.usual"] };
}
