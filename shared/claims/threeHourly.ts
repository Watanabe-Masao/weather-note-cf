// 主張：前の日 17 時の 3 時間ごとの予報と、記録を、時刻をそろえて並べる（12/28 渡辺さんの札「この順で全部進める」の 3 番目。記事から出た型の候補）。
// 画面にはつながない（毎日の記事の材料が使う）。
// 決まり（何が壊れるか、から）：
//   - 気温の予報は「その時刻」の値なので、同じ時刻の毎正時の記録と比べる（0 時は前の日の 24 時の行）。差は 記録 − 予報。
//   - 天気の予報は「その時刻からの 3 時間」。記録は、その間の 3 回の毎正時の天気と、3 つの 1 時間の雨を並べる。
//   - 当たった・外れたは言わない（予報は 3 時間の代表の言葉で、記録は 1 時間ごとの空。同じ物差しではない）。
//   - 欠けた時刻は「分からない」（null）で残し、いちばん大きい差は言わない。
import { addDays } from "../dates";
import { roundJma } from "../numbers";
import { digitsOf } from "../shownDigits";
import type { WeatherRow } from "../types";

const DIGITS = digitsOf("℃");
/** 3 時間ごとの予報は 1 日に 8 つ。 */
const SLOTS = 8;
const SLOT_HOURS = 3;
export interface TempGap {
  hour: number;
  forecast: number;
  observed: number | null;
  d: number | null;
}
export interface SkySlot {
  hour: number;
  forecast: string;
  /** その間の毎正時の天気（3 回）。無い時刻は null。 */
  sky: (string | null)[];
  /** 0.5mm 以上の雨があった 1 時間の数と、3 時間の合計。値の無い時刻があれば null。 */
  wet: { n: number; mm: number } | null;
}
export type ThreeHourlyClaim =
  | {
      kind: "ok";
      temp: TempGap[];
      /** 差がいちばん大きい時刻（同じ大きさなら全部）。欠けた時刻があるか、どの時刻も差が 0 なら空。 */
      widest: TempGap[];
      sky: SkySlot[];
    }
  | { kind: "none"; why: "noForecast" };
type Slot<V> = { hour: number; v: V };
/** 0・3・…・21 時が 1 つずつ、順に並んでいるか。 */
const isWhole = (slots: readonly Slot<unknown>[]) => slots.length === SLOTS && slots.every((s, i) => s.hour === i * SLOT_HOURS);
/** rows：この日と前の日の、1 時間ごとの観測の行。 */
export function threeHourlyOf(x: { date: string; temp: readonly Slot<number>[]; weather: readonly Slot<string>[]; rows: readonly WeatherRow[] }): ThreeHourlyClaim {
  if (!isWhole(x.temp) || !isWhole(x.weather)) return { kind: "none", why: "noForecast" };
  const at = new Map(x.rows.map((r) => [`${r.date}/${r.n}`, r]));
  const row = (n: number) => at.get(n === 0 ? `${addDays(x.date, -1)}/24` : `${x.date}/${n}`);
  const num = (n: number, k: "temp" | "rain") => {
    const r = row(n);
    return typeof r?.[k] === "number" && r.quality[k] !== "insufficient" ? (r[k] as number) : null;
  };
  const temp = x.temp.map(({ hour, v }): TempGap => {
    const observed = num(hour, "temp");
    return { hour, forecast: v, observed, d: observed === null ? null : roundJma(observed - v, DIGITS) };
  });
  const most = temp.every((t) => t.d !== null) ? Math.max(...temp.map((t) => Math.abs(t.d!))) : 0;
  const sky = x.weather.map(({ hour, v }): SkySlot => {
    const hours = Array.from({ length: SLOT_HOURS }, (_, i) => hour + i + 1);
    const rain = hours.flatMap((n) => num(n, "rain") ?? []);
    return {
      hour,
      forecast: v,
      sky: hours.map((n) => (typeof row(n)?.weather === "string" ? (row(n)!.weather as string) : null)),
      wet: rain.length === SLOT_HOURS ? { n: rain.filter((r) => r > 0).length, mm: roundJma(rain.reduce((a, b) => a + b, 0), digitsOf("mm")) } : null,
    };
  });
  return { kind: "ok", temp, widest: most > 0 ? temp.filter((t) => Math.abs(t.d!) === most) : [], sky };
}
