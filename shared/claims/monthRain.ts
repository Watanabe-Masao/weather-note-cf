// 今月の雨の日と、前年の同じ曜日の日々の材料（言葉は shared/words/monthRainDays.ts）：月の概要と同じ計画（planFor("sameWeekday")）・
// 同じ入口（pairDiffOf、意味 period.rainDays）で組にする（外部設計レビュー MR-05：同じ入力なら月の概要と同じ答え）。
// 降った量（12/28 渡辺さん 案A「いまの札に量を足す」）は、同じ計画・同じ日を意味 period.rainTotal で組にした差。組にした日が雨の日の組と違うときや、
// 日ごとの量を足しても合計に合わないときは、量を言わない（now.amount が null。雨の日だけの札になる）。1 mm に届かない日の雨も合計に入る。
// 使った日のうち、その日の終わりより前に受け取った行（途中の雨の量）を partial に返す（MR-04。言葉の側で札にしない）。
import { addDays } from "../dates";
import { sameWeekdayBack } from "../prevYear";
import { type AggDay, type PairDiff, pairDiffOf } from "../wpe/publicPeriod";
import { r1 } from "../wpe/ops/standing";
import { planFor } from "./plan";

export const MONTH_RAIN_MEANING = "period.rainDays";
export const MONTH_RAIN_AMOUNT = "period.rainTotal";

/** 組の 1 日：今年の日と前年の相手の日。seen は、組にした日が 1 mm 以上の雨の日だったか。比べられず外した日は null。 */
export interface MonthRainDay {
  date: string;
  partner: string;
  seen: { a: boolean; b: boolean } | null;
}
/** 片側の降った量：合計と、組にした日ごとの量（日の順、0 の日は入れない）。mm。 */
export interface MonthRainSum {
  total: number;
  days: readonly { date: string; v: number }[];
  /** 棒の長さと、1 日ごとの区切りの場所（%。今年・前年の多い方の合計を 100 とする、両側で同じ目盛り）。 */
  bar: { width: number; cuts: readonly number[] };
}
/** 降った量の比べ。d は今年 − 前年。 */
export interface MonthRainAmount {
  a: MonthRainSum;
  b: MonthRainSum;
  d: number;
  way: "fewer" | "more" | "same";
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
  /** 降った量の比べ。雨の日と同じ組で言えないときは null。 */
  amount: MonthRainAmount | null;
}
/** 入口（pairDiffOf）を呼んだときの引数と、返ってきた組の差。 */
export interface MonthRainRaw {
  meaning: string;
  where: string;
  /** 計画の日（今年＝今月の 1 日〜昨日、前年＝それぞれの 364 日前）。並びは組の順。 */
  plan: { partner: string; a: readonly string[]; b: readonly string[] };
  pair: PairDiff;
  /** 降った量（period.rainTotal）の組の差と、日付ごとの量。組が作れなければ null。 */
  total: { pair: PairDiff; mm: ReadonlyMap<string, number> } | null;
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
const same = (x: readonly string[], y: readonly string[]) => x.length === y.length && x.every((d, k) => d === y[k]);
/** 区切りどうし・区切りと棒の端のいちばん狭い間（%）。これより近い所は区切らない（区切りの線だけで、短い棒が消えるため）。 */
const CUT_GAP = 1.5;
/** 棒の長さと区切り。most は、今年・前年の多い方の合計。 */
export function barOf({ total, days }: Pick<MonthRainSum, "total" | "days">, most: number): MonthRainSum["bar"] {
  if (most <= 0) return { width: 0, cuts: [] };
  const width = (total / most) * 100;
  const cuts: number[] = [];
  let sum = 0;
  let last = 0;
  for (const { v } of days) {
    sum += v;
    const x = (sum / most) * 100;
    if (x - last < CUT_GAP || width - x < CUT_GAP) continue;
    cuts.push(x);
    last = x;
  }
  return { width, cuts };
}
/** 降った量の比べ：雨の日と同じ組で、日ごとの量の和が合計に合うときだけ。 */
function amountOf({ pair, total }: MonthRainRaw): MonthRainAmount | null {
  if (!total || !same(total.pair.used.a, pair.used.a) || !same(total.pair.used.b, pair.used.b)) return null;
  const side = (dates: readonly string[], sum: number): Omit<MonthRainSum, "bar"> | null => {
    const all = dates.map((date) => ({ date, v: total.mm.get(date) }));
    const known = all.filter((x): x is { date: string; v: number } => x.v !== undefined);
    if (known.length !== all.length || r1(known.reduce((s, x) => s + x.v, 0)) !== r1(sum)) return null;
    return { total: r1(sum), days: known.filter((x) => x.v > 0) };
  };
  const [a, b] = [side(pair.used.a, total.pair.a), side(pair.used.b, total.pair.b)];
  if (!a || !b) return null;
  const d = r1(a.total - b.total);
  const most = a.total > b.total ? a.total : b.total;
  return { a: { ...a, bar: barOf(a, most) }, b: { ...b, bar: barOf(b, most) }, d, way: d < 0 ? "fewer" : d > 0 ? "more" : "same" };
}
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
      amount: amountOf(i),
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
  const ask = (meaning: string) => pairDiffOf(meaning, station, { a: da, b: db }, { a: frameOf(a), b: frameOf(b) }, now ? { now } : {});
  const r = ask(MONTH_RAIN_MEANING);
  if (!r.answer.ok || !r.result || !("d" in r.result)) return null;
  const pair = r.result;
  const byDate = new Map([...da, ...db].map((x) => [x.date, x]));
  const sum = ask(MONTH_RAIN_AMOUNT);
  const mm = new Map([...byDate.values()].flatMap((x) => (typeof x.row?.rain === "number" ? [[x.date, x.row.rain] as const] : [])));
  const total = sum.answer.ok && sum.result && "d" in sum.result ? { pair: sum.result, mm } : null;
  const partial = [...pair.used.a, ...pair.used.b].filter((d) => {
    const f = byDate.get(d)?.fetchedAt;
    return f != null && f < endOf(d);
  });
  return withMonthRainNow({ meaning: MONTH_RAIN_MEANING, where: station, plan: { partner: plan.partner, a, b }, pair, total, partial });
}
