// 今月の雨の日と、前年の同じ曜日の日々の材料（言葉は shared/words/monthRainDays.ts）：月の概要と同じ計画（planFor("sameWeekday")）・
// 同じ入口（pairDiffOf、意味 period.rainDays）で組にする（外部設計レビュー MR-05：同じ入力なら月の概要と同じ答え）。
// 使った日のうち、その日の終わりより前に受け取った行（途中の雨の量）を partial に返す（MR-04。言葉の側で札にしない）。
import { addDays } from "../dates";
import { sameWeekdayBack } from "../prevYear";
import { type AggDay, type PairDiff, pairDiffOf } from "../wpe/publicPeriod";
import { planFor } from "./plan";

export const MONTH_RAIN_MEANING = "period.rainDays";

/** 入口（pairDiffOf）を呼んだときの引数と、返ってきた組の差。 */
export interface MonthRainInput {
  meaning: string;
  where: string;
  /** 計画の日（今年＝今月の 1 日〜昨日、前年＝それぞれの 364 日前）。並びは組の順。 */
  plan: { partner: string; a: readonly string[]; b: readonly string[] };
  pair: PairDiff;
  /** 使った日のどれかが、その日の終わりより前に受け取った行（途中の雨の量）。MR-04・T17。 */
  partial: readonly string[];
}

/** 今年の日（今月の 1 日〜昨日）と前年の同じ曜日の日。今日が 1 日なら空。 */
export function monthRainDates(today: string): { a: string[]; b: string[] } {
  const a: string[] = [];
  for (let d = `${today.slice(0, 8)}01`; d < today; d = addDays(d, 1)) a.push(d);
  return { a, b: a.map(sameWeekdayBack) };
}

const frameOf = (ds: readonly string[]) => ({ from: ds[0]!, to: addDays(ds[ds.length - 1]!, 1) });
/** その日の終わり（翌日 0 時、日本時間）の時刻。 */
const endOf = (d: string) => Date.parse(`${addDays(d, 1)}T00:00:00+09:00`);

/** dayOf は日付ごとの行。組が足りない・断られた・今日が 1 日なら null。 */
export function monthRainOf(station: string, today: string, dayOf: (date: string) => AggDay, now?: string): MonthRainInput | null {
  const { a: days } = monthRainDates(today);
  if (!days.length) return null;
  const plan = planFor("sameWeekday", days); // 月の概要と同じ計画（前年の日は計画から。MR-02）
  const [a, b] = [[...plan.a], [...plan.b]];
  const [da, db] = [a.map(dayOf), b.map(dayOf)];
  const r = pairDiffOf(MONTH_RAIN_MEANING, station, { a: da, b: db }, { a: frameOf(a), b: frameOf(b) }, now ? { now } : {});
  if (!r.answer.ok || !r.result || !("d" in r.result)) return null;
  const pair = r.result;
  const byDate = new Map([...da, ...db].map((x) => [x.date, x]));
  const partial = [...pair.used.a, ...pair.used.b].filter((d) => {
    const f = byDate.get(d)?.fetchedAt;
    return f != null && f < endOf(d);
  });
  return { meaning: MONTH_RAIN_MEANING, where: station, plan: { partner: plan.partner, a, b }, pair, partial };
}
