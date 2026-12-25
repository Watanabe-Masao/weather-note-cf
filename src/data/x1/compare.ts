// X1 PR 2：店の材料から両側の値を作って比べる（問い・成立・演算の本体は shared/x1/question.ts）。画面はまだ読まない。
import type { OfficialDay } from "../../../shared/jmaOfficial";
import { type Compared, combine, type Question } from "../../../shared/x1/question";
import type { Got } from "../../../shared/x1/types";
import { forecastMax, miss, observedDayMax, type RawDay, type RawHours, upToTMax } from "./values";

/** 1 つの日の材料（店の rawDay・officialDay・getHours と比べの側の頼み、今日の観測の取り直しの時刻）。 */
export interface SideStuff {
  raw: RawDay;
  official: OfficialDay | null;
  hours: RawHours;
  liveAt: number | null;
}

/** 問いの量のとおりに、片側の値を作る。相手は見ない。 */
export function sideValue(q: Question, date: string, today: string, s: SideStuff, readAt: number): Got {
  if (date !== q.later && date !== q.earlier) return miss("refused", "notInQuestion");
  if (q.how === "forecast") return forecastMax(q.station, date, today, s.official, s.raw, readAt);
  if (q.quantity.q === "upToT") return upToTMax(q.station, date, today, q.quantity.T, s.hours, s.liveAt, readAt);
  return observedDayMax(q.station, date, today, s.raw, readAt);
}

/** 問いから両側を作り、確かめて、差を取る。 */
export function compare(q: Question, today: string, later: SideStuff, earlier: SideStuff, readAt: number): Compared {
  return combine(q, sideValue(q, q.later, today, later, readAt), sideValue(q, q.earlier, today, earlier, readAt));
}
