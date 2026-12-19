// 今日のページの最高気温の札の言葉（12/19 渡辺さん「残りもちょっと画面に繋げたい」）。
// 昨日と一昨日・今日と昨日・明日と今日の 3 組を、日の順に。どの組も X1 の比べ（nearAll）の 1 つを言葉の台帳（shared/words/maxNear.ts）で言う。
// 昨日と一昨日は「見ている日＝昨日」の 1 日前の比べ（日の最高どうし、観測）。どれも成り立つときだけ（組の日と基準日の関係は条件が確かめる）。
import { addDays } from "../../../shared/dates";
import { MAX_NEAR_BY_ID } from "../../../shared/words/maxNear";
import { sayOneOf } from "../../../shared/words/rule";
import { nearAll } from "../../../shared/x1/near";
import type { WeatherStore } from "../../data/store";
import { x1InputOf } from "../../data/x1/input";

const PAST_PAIR = ["temp.max.pastPair.higher", "temp.max.pastPair.lower", "temp.max.pastPair.same"];
const TODAY_VS_YESTERDAY = ["temp.max.todayVsYesterday.higher", "temp.max.todayVsYesterday.lower", "temp.max.todayVsYesterday.same"];
const TOMORROW_VS_TODAY = ["temp.max.tomorrowVsToday.higher", "temp.max.tomorrowVsToday.lower", "temp.max.tomorrowVsToday.same"];
/** nearAll の並び（OFFSETS -7・-1・+1・+7）の中の、1 日前と 1 日後。 */
const PREV = 1;
const NEXT = 2;

/** 最高気温の札の 1 行：比べた 2 つの日（根拠の段に書く）と言葉。 */
export interface MaxLine {
  pair: "昨日と一昨日" | "今日と昨日" | "明日と今日";
  text: string;
}

/** 最高気温の札の言葉（日の順。成り立たない組は出さない）。now は読み取りの時点（ms）。 */
export function maxLinesOf(store: WeatherStore, station: string, today: string, now: number): MaxLine[] {
  const ctx = { baseDate: today };
  const yday = addDays(today, -1);
  const seenToday = nearAll(x1InputOf(store, station, today, today, now), today, today);
  const seenYday = nearAll(x1InputOf(store, station, yday, today, now), yday, today);
  const said = (pair: MaxLine["pair"], ids: string[], compared: (typeof seenToday)[number]): MaxLine | null => {
    const r = sayOneOf(ids, MAX_NEAR_BY_ID, { compared }, ctx);
    return r.kind === "accepted" ? { pair, text: r.text } : null;
  };
  return [said("昨日と一昨日", PAST_PAIR, seenYday[PREV]!), said("今日と昨日", TODAY_VS_YESTERDAY, seenToday[PREV]!), said("明日と今日", TOMORROW_VS_TODAY, seenToday[NEXT]!)].filter((t): t is MaxLine => t != null);
}
