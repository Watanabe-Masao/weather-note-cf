// 今月の雨の日と、前年の同じ曜日の日々の材料（言葉は shared/words/monthRainDays.ts）：月の概要と同じ計画（planFor("sameWeekday")）・
// 同じ入口（pairDiffOf、意味 period.rainDays）で組にする（外部設計レビュー MR-05：同じ入力なら月の概要と同じ答え）。
// 使った日のうち、その日の終わりより前に受け取った行（途中の雨の量）を partial に返す（MR-04。言葉の側で札にしない）。
import { addDays } from "../dates";
import { sameWeekdayBack } from "../prevYear";
import { type AggDay, type PairDiff, pairDiffOf } from "../wpe/publicPeriod";
import { planFor } from "./plan";

export const MONTH_RAIN_MEANING = "period.rainDays";

/** 組の 1 日：今年の日と前年の相手の日。seen は、組にした日が 1 mm 以上の雨の日だったか。比べられず外した日は null。 */
export interface MonthRainDay {
  date: string;
  partner: string;
  seen: { a: boolean; b: boolean } | null;
}
/** 言葉と図が読む状態（計画と組の差から決める）。 */
export interface MonthRainNow {
  /** 今年の日が、この日の月の 1 日から前の日まで、とびなく並ぶ（今日は数えない）。そうでなければ null。 */
  base: string | null;
  /** 前年の日が、それぞれ前年の同じ曜日（364 日前）か。 */
  partner: "sameWeekday" | "other";
  /** 組の数と数えた日が、計画と組にした日に合う（図と読み上げが同じ答えを言う）。 */
  sound: boolean;
  /** 今年の雨の日が前年より少ない・多い。 */
  way: "fewer" | "more" | "same";
  /** 欠けた組が無い（all）・ある（part、MR-01）と、外した日の数。 */
  kept: "all" | "part";
  left: number;
  /** 両側の期間（計画の日の始まりと終わり）。 */
  span: { a: { from: string; to: string }; b: { from: string; to: string } };
  days: readonly MonthRainDay[];
}
/** 入口（pairDiffOf）を呼んだときの引数と、返ってきた組の差。 */
export interface MonthRainRaw {
  meaning: string;
  where: string;
  /** 計画の日（今年＝今月の 1 日〜昨日、前年＝それぞれの 364 日前）。並びは組の順。 */
  plan: { partner: string; a: readonly string[]; b: readonly string[] };
  pair: PairDiff;
  /** 使った日のどれかが、その日の終わりより前に受け取った行（途中の雨の量）。MR-04・T17。 */
  partial: readonly string[];
}
export type MonthRainInput = MonthRainRaw & { now: MonthRainNow };

/** とびの無い、月の 1 日からの日々なら、その次の日（基準日）。月の終わりまで並んだ日は、次の月の 1 日を基準日とみない（その日の計画は空なので）。 */
function baseOf(a: readonly string[]): string | null {
  const [first, last] = [a[0], a[a.length - 1]];
  if (!first || !last || first.slice(8) !== "01") return null;
  const base = addDays(last, 1);
  return base.slice(0, 7) === first.slice(0, 7) && a.every((d, k) => k === 0 || d === addDays(a[k - 1]!, 1)) ? base : null;
}
const ends = (ds: readonly string[]) => ({ from: ds[0]!, to: ds[ds.length - 1]! });
/** 計画と組の差から、言葉と図が読む状態を決めて添える。 */
export function withMonthRainNow(i: MonthRainRaw): MonthRainInput {
  const { plan, pair } = i;
  const { counted, used } = pair;
  const sameWeekday = plan.partner === "sameWeekday" && plan.b.length === plan.a.length && plan.a.every((d, k) => plan.b[k] === sameWeekdayBack(d));
  const sound = pair.expected === plan.a.length && counted != null && counted.a.length === pair.a && counted.b.length === pair.b && counted.a.every((d) => used.a.includes(d)) && counted.b.every((d) => used.b.includes(d));
  const days = plan.a.map((date, k): MonthRainDay => {
    const partner = plan.b[k]!;
    return { date, partner, seen: used.a.includes(date) ? { a: counted?.a.includes(date) ?? false, b: counted?.b.includes(partner) ?? false } : null };
  });
  return {
    ...i,
    now: {
      base: baseOf(plan.a),
      partner: sameWeekday ? "sameWeekday" : "other",
      sound,
      way: pair.d < 0 ? "fewer" : pair.d > 0 ? "more" : "same",
      kept: pair.pairs === pair.expected ? "all" : "part",
      left: pair.expected - pair.pairs,
      span: { a: ends(plan.a), b: ends(plan.b) },
      days,
    },
  };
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
  return withMonthRainNow({ meaning: MONTH_RAIN_MEANING, where: station, plan: { partner: plan.partner, a, b }, pair, partial });
}
