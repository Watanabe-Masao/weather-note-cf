// 状態：見ている日・比べる日が、今日や対象日から見てどの日か。文は shared/words/dayRef.ts。
import { addDays } from "../dates";

/** 今日から見た日。それ以外の日は null。 */
export type DayRel = "today" | "yesterday" | "tomorrow";
export const DAY_RELS: readonly DayRel[] = ["today", "yesterday", "tomorrow"];
export function dayRelOf(date: string, today: string): DayRel | null {
  if (date === today) return "today";
  if (date === addDays(today, -1)) return "yesterday";
  return date === addDays(today, 1) ? "tomorrow" : null;
}

/** 前後の日・1 週前の日の呼び方。fromToday は対象日が今日か、weekday は 0＝日曜。 */
export interface PartnerRef {
  who: "prev" | "next" | "week";
  fromToday: boolean;
  weekday: number;
  forecast: boolean;
}
export const weekdayNumber = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

/** 比べる日が無いわけ：前年に 2/29 が無い・日が決まらない・1 週後の予報がまだ・その日の予報がまだ・記録の始まりより前。 */
export type CompareGap = { kind: "noLeapDay" | "noDay" | "nextWeek" | "beforeRecords" } | { kind: "noForecast"; month: number; day: number };
