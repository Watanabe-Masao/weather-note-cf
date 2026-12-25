// 言葉：何日前かの予報が、これまでそのあとどれくらい動いたか（状態 shared/claims/moveUsual.ts）。過去の数だけを過去の形で言い、これからどうなるかは言わない。
// 「安定」「確定」「変わる」「ふつう」は使わない（ふつうは今の時季の気温の幅の言葉、shared/usual.ts）。最低は「一日の最低」と「朝の最低」を分けて呼ぶ。
import type { MoveSize, MoveUsual } from "../claims/moveUsual";
import { type Said, say, sayNumber } from "../said";
import { seasonNameOf } from "../wordNames";

type Counted = Extract<MoveUsual, { kind: "ok" }>;

export const moveUsualHeadSaid = (lead: number): Said => say`${lead}日前の予報は、これまでどれくらい動いたか`;
export const moveItemSaid = (item: "max" | "min"): Said => (item === "max" ? say`最高` : say`一日の最低`);
/** 答えの 2 行。 */
export const moveNearSaid = (m: Counted): Said => say`10日に${m.nearDays}日は`;
/** 比べる先の予報（最高は前日、一日の最低は 2 日前）。途中の動きではなく、2 つの予報の差（独立レビュー CH-04）。 */
export const moveUntilSaid = (item: "max" | "min"): Said => (item === "max" ? say`前日の予報との差が` : say`2日前の予報との差が`);
export const MOVE_WITHIN: Said = say`1℃以内`;
export const MOVE_LAST: Said = say`「一日の最低」の予報は、これが最後です。次の発表からは「朝の最低」に替わります。`;
export const MOVE_MARKS: Said = say`横＝差の大きさ（上へも下へも）。点1つ＝10日に1日`;
/** 図の列の名前。 */
export const MOVE_SIZE_NAME: Readonly<Record<MoveSize, Said>> = { same: say`同じ`, one: say`1℃`, two: say`2℃`, more: say`3℃〜` };
/** いまの予報に当てはめた幅。 */
export const MOVE_AROUND: Said = say`いまの予報なら`;
export const moveAroundSaid = (m: Counted): Said => say`${sayNumber(m.around.lo, 0)}〜${sayNumber(m.around.hi, 0, "℃")}`;
/** 誰の数か・いつの何日か・どこまでの動きか。 */
export const moveSourceSaid = (m: Counted): Said =>
  say`Weather Note の集計（高知の${seasonNameOf(m.day)}、2021年11月〜2026年10月の${m.days}日）。途中で動いて戻った日も、1℃以内に入ります。実際の気温に当たる割合ではありません。`;
/** 図の読み上げ。 */
export const moveFigureSaid = (m: Counted, issue: number): Said => say`${moveItemSaid(m.item)}：いまの予報は${sayNumber(issue, 0, "℃")}。過去の同じ日数前の予報は、${moveNearSaid(m)}${moveUntilSaid(m.item)}${MOVE_WITHIN}でした`;
