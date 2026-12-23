// 日の天気の種類と、その日数（12/22 型×要素の表の「数え・割合・最多」の 3 つ目「最多」）。
// 種類は気象庁の天気概況（昼）の初めの言葉（「後・時々・一時・、」より前）で決める：晴れ・くもり・雨・雪の 4 つ。
// 気象庁の晴れ・くもりは雲の量で決まる（予報用語「天気」）。このアプリは雲を測っていないので、雨や日照の数値からは決めない。
// 概況のまだ無い日（雨と日照からの推定は数えない）・予報の日・行の無い日は「分からない」とし、わけを返す。
// 読み方は天気の id（shared/ids/weather.ts）。比べる画面の晴れ系・くもり系・雨系（weatherGroupOf）と同じ分け方で、雪だけ雨から分ける。
import { isSnowSky, leadSky, weatherGroupOf, weatherOf } from "./ids/weather";
import type { WeatherRow } from "./types";

export type DayKind = "sun" | "cloud" | "rain" | "snow";
export const DAY_KINDS: readonly DayKind[] = ["sun", "cloud", "rain", "snow"];
export const DAY_KIND_NAME: Record<DayKind, string> = { sun: "晴れ", cloud: "くもり", rain: "雨", snow: "雪" };

/** 概況の文から種類（天気の id の初めの空で決める）。読めなければ null。もやだけは、雲の様子を言わないので分からない。 */
export function dayKindOfText(text: unknown): DayKind | null {
  const wx = weatherOf(text);
  const group = weatherGroupOf(wx);
  return group === "rain" && isSnowSky(leadSky(wx!)) ? "snow" : group;
}

export interface DayKindState {
  t: string;
  kind: DayKind | null;
  why?: "no-row" | "forecast" | "no-summary" | "unreadable";
}

/** 予定の日ごとの種類（並びは渡した日の順）。観測の行の気象庁の概況だけを読む。 */
export function dayKindsOf(days: readonly { date: string; row: WeatherRow | null | undefined }[]): DayKindState[] {
  return days.map(({ date, row }): DayKindState => {
    if (!row) return { t: date, kind: null, why: "no-row" };
    if (row.type === "forecast") return { t: date, kind: null, why: "forecast" };
    const text = typeof row.dayWeather === "string" && row.dayWeather ? row.dayWeather : null;
    if (!text) return { t: date, kind: null, why: "no-summary" };
    const kind = dayKindOfText(text);
    return kind ? { t: date, kind } : { t: date, kind: null, why: "unreadable" };
  });
}

/** 種類ごとの日数（0 の種類も持つ）と、分からない日の数。 */
export interface KindTally {
  counts: Record<DayKind, number>;
  unknownDays: number;
  expected: number;
}
export function tallyKinds(states: readonly DayKindState[]): KindTally {
  const counts = Object.fromEntries(DAY_KINDS.map((k) => [k, 0])) as Record<DayKind, number>;
  for (const s of states) if (s.kind) counts[s.kind] += 1;
  return { counts, unknownDays: states.filter((s) => s.kind == null).length, expected: states.length };
}
