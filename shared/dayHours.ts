// 今日の観測と予報を、1 時間ごとの 1 日につなぐ決まり（2026-12-29、設計書「計算した値の台帳と表、体感を比べるAPI」の 7 章）。
// 1 時間の行ごとに、次の 5 つのどれか 1 つに決める。気温だけ観測・湿度だけ予報のような混ぜ方はしない。
//   observed … 観測が届いて、値がある          → 観測
//   missing  … 観測が届いたが、値が欠けている    → 欠け（予報で埋めない）
//   waiting  … 時刻は過ぎたが、観測が届いていない → まだ（予報で埋めない、計算しない）
//   forecast … これからの時刻で、予報がある      → 予報
//   none     … これからの時刻で、予報がない      → 欠け
// 時計は読まない（今の時刻は呼ぶ側から受け取る）。
import type { WeatherRow } from "./types";

export type HourState = "observed" | "missing" | "waiting" | "forecast" | "none";
export interface DayHour {
  n: number;
  state: HourState;
  /** 計算に渡す行。waiting は無し。none は、値の無い予報の行（これからの時刻だと分かるように）。 */
  row: WeatherRow | null;
}

/** その日の n 時（1〜24）が終わる時刻（ms、日本時間）。 */
const endOf = (date: string, n: number) => Date.parse(`${date}T00:00:00+09:00`) + n * 3_600_000;

/**
 * 1 日の 1〜24 時。usable は、その行で計算できるか（呼ぶ側の計算の入口で決める）：できなければ missing（行はそのまま渡し、計算する側も使わない）。
 * 同じ時刻の行が 2 つあるときは、2 つとも渡さず、欠けにする。
 */
export function dayHoursOf(date: string, observed: readonly WeatherRow[], forecast: readonly WeatherRow[], now: number, usable: (row: WeatherRow) => boolean): DayHour[] {
  const at = (rows: readonly WeatherRow[], n: number) => rows.filter((r) => r.date === date && r.n === n);
  return Array.from({ length: 24 }, (_, i): DayHour => {
    const n = i + 1;
    const seen = at(observed, n);
    if (seen.length) {
      const row = seen.length === 1 ? seen[0]! : null;
      return { n, state: row && usable(row) ? "observed" : "missing", row };
    }
    if (now >= endOf(date, n)) return { n, state: "waiting", row: null };
    const coming = at(forecast, n);
    if (coming.length === 1) return { n, state: "forecast", row: coming[0]! };
    return { n, state: "none", row: { date, n, type: "forecast", provider: "", raw: {}, quality: {} } };
  });
}
