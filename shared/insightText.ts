// 1 日の気づきに文を付ける所：見つけたこと（shared/insights）の状態を、言葉の層（shared/words/dayInsight.ts）へ渡すだけ。
// 端末と Worker（AI の言い回し、worker/src/summaryText.ts）が同じ文を持つように、shared に 1 つだけ置く。計算・線・日本語は持たない（見張り join.only）。
import { dayFindings } from "./insights";
import type { DayInput, Finding, Insight } from "./insights";
import { foundText } from "./words/dayInsight";

export const worded = ({ found, ...rest }: Finding): Insight => ({ ...rest, ...foundText(found) });
/** 1日の候補すべて（選ぶ前）。 */
export const dayInsights = (x: DayInput): Insight[] => dayFindings(x).map(worded);
