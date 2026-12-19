// 今月の雨の日の札の入力（shared/words/monthRainDays.ts）：今月の 1 日〜昨日と、前年の同じ曜日の日々を、月の概要と同じ計画（planFor("sameWeekday")）・
// 同じ入口（pairDiffOf、意味 period.rainDays）・同じ行（aggDayOf、時間帯なし）で組にする（外部設計レビュー MR-05：同じ入力なら月の概要と同じ答え）。
// 読み込み中の日があれば "loading"（欠けと取り違えない）。組が足りない・断られたら null（札にしない）。
// 使った日のうち、その日の終わりより前に受け取った行（途中の雨の量）を partial に返す（MR-04。言葉の側で札にしない）。
import { addDays } from "../../../shared/dates";
import { planFor } from "../../../shared/claims/plan";
import { sameWeekdayBack } from "../../../shared/prevYear";
import type { MonthRainInput } from "../../../shared/words/monthRainDays";
import { type AggDay, pairDiffOf } from "../../../shared/wpe/publicPeriod";
import { aggDayOf } from "../../bandRow";
import type { WeatherStore } from "../../data/store";

export const MONTH_RAIN_MEANING = "period.rainDays";

/** 今年の日（今月の 1 日〜昨日）と前年の同じ曜日の日。今日が 1 日なら空。 */
export function monthRainDates(today: string): { a: string[]; b: string[] } {
  const a: string[] = [];
  for (let d = `${today.slice(0, 8)}01`; d < today; d = addDays(d, 1)) a.push(d);
  return { a, b: a.map(sameWeekdayBack) };
}

const frameOf = (ds: readonly string[]) => ({ from: ds[0]!, to: addDays(ds[ds.length - 1]!, 1) });
/** その日の終わり（翌日 0 時、日本時間）の時刻。 */
const endOf = (d: string) => Date.parse(`${addDays(d, 1)}T00:00:00+09:00`);

export function monthRainInputOf(store: WeatherStore, station: string, today: string, now?: string): MonthRainInput | "loading" | null {
  const { a: days } = monthRainDates(today);
  if (!days.length) return null;
  const plan = planFor("sameWeekday", days); // 月の概要と同じ計画（前年の日は計画から。MR-02）
  const [a, b] = [[...plan.a], [...plan.b]];
  if ([...a, ...b].some((d) => store.getDay(station, d).state === "empty")) return "loading";
  const side = (ds: string[]): AggDay[] => ds.map((d) => aggDayOf(store, station, d, store.getDay(station, d).row ?? null));
  const [da, db] = [side(a), side(b)];
  const r = pairDiffOf(MONTH_RAIN_MEANING, station, { a: da, b: db }, { a: frameOf(a), b: frameOf(b) }, now ? { now } : {});
  if (!r.answer.ok || !r.result || !("d" in r.result)) return null;
  const pair = r.result;
  const byDate = new Map([...da, ...db].map((x) => [x.date, x]));
  const partial = [...pair.used.a, ...pair.used.b].filter((d) => {
    const f = byDate.get(d)?.fetchedAt;
    return f != null && f < endOf(d);
  });
  return { meaning: MONTH_RAIN_MEANING, where: station, plan: { partner: plan.partner, a: [...plan.a], b: [...plan.b] }, pair, partial };
}
