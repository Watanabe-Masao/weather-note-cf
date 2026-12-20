import { dayFlow, dayOwn } from "./day";
import { dayMonth } from "./month";
import type { DayInput, Insight } from "./types";

/** 1日の候補すべて（選ぶ前）。 */
export const dayInsights = (x: DayInput): Insight[] => [...dayOwn(x), ...dayFlow(x), ...dayMonth(x)];
export { pairInsights } from "./pair";
export { type ActualValue, issueInsights, type IssueInput, type IssueSlot } from "./issue";
export { glance, pick, sectionLabel, type Where, whereOf } from "./pick";
export { P } from "./params";
export type { Brief, DayInput, Insight, PairInput, Picked, Section, Sky } from "./types";
