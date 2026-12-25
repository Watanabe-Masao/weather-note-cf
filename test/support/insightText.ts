// 1 日の気づきを、文の付いた形で読む道具（作る側ごと）。画面と Worker は 3 つをまとめた shared/insightText.ts dayInsights を読む。
import type { DayInput, Insight } from "../../shared/insights";
import { dayFlow as flow, dayOwn as own } from "../../shared/insights/day";
import { dayMonth as month } from "../../shared/insights/month";
import { worded } from "../../shared/insightText";

export const dayOwn = (x: DayInput): Insight[] => own(x).map(worded);
export const dayFlow = (x: DayInput): Insight[] => flow(x).map(worded);
export const dayMonth = (x: DayInput): Insight[] => month(x).map(worded);
