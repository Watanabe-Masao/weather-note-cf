import { dayFlow, dayOwn } from "./day";
import { dayMonth } from "./month";
import type { DayInput, Finding } from "./types";

/** 1日の候補すべて（選ぶ前、文になる前）。文を付けた形は shared/insightText.ts dayInsights。 */
export const dayFindings = (x: DayInput): Finding[] => [...dayOwn(x), ...dayFlow(x), ...dayMonth(x)];
export { pairInsights } from "./pair";
export { type ActualValue, issueInsights, type IssueInput, type IssueSlot } from "./issue";
export { glance, pick, sectionLabel, type Where, whereOf } from "./pick";
export { P } from "./params";
export type { Brief, DayInput, Finding, Insight, PairInput, Picked, Section, Sky } from "./types";
