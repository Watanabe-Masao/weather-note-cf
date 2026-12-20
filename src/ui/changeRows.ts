// 統計の面「前の日からの変わり幅」の入力を、店の行から作る（12/20 渡辺さん）。差・統計値・順位は WPE の入口
// （shared/wpe/publicPeriod.ts dayDeltaOf、演算 day.delta）が作る。ここは店から日を集めて渡し、答えを図の形に並べるだけで、
// 差を作らない・数え直さない。範囲は立ち位置の図と同じ 1週間・1か月・3か月（今日までで切る）。
// 今日の差は、日が終わるまで作られない（締めの前の値を使わない決まり）。先の日（予報）の差も作られない。
import { addDays } from "../../shared/dates";
import { roundJma } from "../../shared/numbers";
import type { WeatherRow } from "../../shared/types";
import { type DeltaStep, dayDeltaOf } from "../../shared/wpe/publicPeriod";
import { aggDayOf } from "../bandRow";
import type { WeatherStore } from "../data/store";
import { num } from "../design/format";
import type { ChangeDay } from "./ChangeBars";
import type { RulerRow } from "./StandRulers";
import { changeWordAt } from "./tempStanding";

type TempKey = "max" | "min" | "temp";
const SPANS = [
  [7, "この1週間"],
  [30, "この1か月"],
  [90, "この3か月"],
] as const;
/** 日付の順の棒に並べる範囲（1か月）。 */
const BARS = 30;

const n = (v: unknown) => (typeof v === "number" ? v : null);

export type ChangeInput = {
  /** ものさしの行（差の統計値がそろった範囲だけ）。 */
  rows: RulerRow[];
  /** 見ている日の、前の日との差（作られなければ null）。 */
  d: number | null;
  /** 日付の順の棒（1か月）と、棒の端にあたる差の大きさ。 */
  days: ChangeDay[];
  reach: number;
};

/** 範囲の終わりの日から n 日ぶんの、前の日との差の答え。 */
function deltaOf(store: WeatherStore, station: string, tk: TempKey, end: string, days: number) {
  const dates = Array.from({ length: days + 1 }, (_, i) => addDays(end, i - days));
  const got = dayDeltaOf(`delta.${tk}`, station, dates.map((t) => aggDayOf(store, station, t, store.getDay(station, t).row ?? null)), { from: dates[1], to: addDays(end, 1) });
  const claim = got.answer.ok && got.result && "finding" in got.result ? got.result.finding.claim : null;
  return { claim, steps: got.steps ?? [], viewed: got.viewed ?? null };
}

export function changeInputOf({ store, station, date, today, tk }: { store: WeatherStore | null; station: string; date: string; today: string; tk: TempKey }): ChangeInput | null {
  if (!store) return null;
  const end = date > today ? today : date;
  const rows: RulerRow[] = [];
  let d: number | null = null;
  let bars: DeltaStep[] = [];
  let reach = 1;
  for (const [span, name] of SPANS) {
    const { claim, steps, viewed } = deltaOf(store, station, tk, end, span);
    if (span === BARS) bars = steps;
    const [lo, q1, median, q3, hi, count] = [n(claim?.lo), n(claim?.q1), n(claim?.median), n(claim?.q3), n(claim?.hi), n(claim?.n)];
    if (lo == null || q1 == null || median == null || q3 == null || hi == null || count == null) continue;
    const self = date === end && viewed?.t === date && viewed.d != null ? viewed.d : null;
    const [low, high] = [n(claim?.low), n(claim?.high)];
    if (self != null) d = self;
    if (span === BARS) reach = -lo > hi ? -lo : hi;
    rows.push({ key: String(span), name, count: `${count}日の中で`, lo, q1, median, q3, hi, say: self != null && low != null && high != null ? changeWordAt(self, low, high) : null });
  }
  if (!rows.length) return null;
  const rowOf = (t: string): WeatherRow | null => store.getDay(station, t).row ?? null;
  const days: ChangeDay[] = bars.map((x) => {
    const v = num(rowOf(x.t)?.[tk]);
    return { date: x.t, d: x.d, v: v == null ? null : roundJma(v, 1), row: rowOf(x.t) };
  });
  return { rows, d, days, reach: reach || 1 };
}
