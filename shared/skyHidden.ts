// 月や星が雲で見えにくいか。開いたときだけ使う画面（月・太陽・空の出来事・満月の物語）が読むので、最初に読む dayWeather.ts と分ける。
import type { Where } from "./dayParts";
import { hoursWeather } from "./dayWeather";
import { hidesSky } from "./ids/skyKind";
import type { WeatherRow } from "./types";

/** How far (hours) an hour without its own weather looks for a neighbour's (as the sky's colour does, shared/brightness.ts dayLights). */
export const NEAR_HOURS = 2;

/**
 * 空が雲で見えにくいか（2026-11-20 渡辺さん「雲の多い時間に、月を「雲で見えにくい」と出す」）：JMA の時間 n（n−1〜n 時）の
 * 天気（天気の文、無ければ雨・雪、日のある間は日照から）。その時間で分からない夜は、前後 NEAR_HOURS 時間の天気から
 * （夕方の最後の日照が宵の雲を、朝の最初が明け方の雲を言う。空の色と同じ考え）。分からないときは null。
 * 文はあるが読めない時間は hidden が null（隠れるとも見えるとも言わない）。
 */
export function skyHidden(rows: WeatherRow[], n: number, station: Where): { hidden: boolean | null; text: string; hour: number } | null {
  const has = (h: number) => rows.some((r) => r.n === h);
  for (let k = 0; k <= NEAR_HOURS; k++) {
    for (const h of k ? [n - k, n + k] : [n]) {
      if (h < 1 || h > 24 || !has(h)) continue;
      const { wx, text } = hoursWeather(rows, [h], station, 1);
      if (text) return { hidden: hidesSky(wx), text, hour: h };
    }
  }
  return null;
}

/**
 * 見る時間ぜんぶの見通しの一言。「よく見えそう」は、全部の時間が読めて、どれも隠れないときだけ。
 * 読めない時間（hidden が null）があれば、分からないと言う（全部が隠れるときを除く）。
 */
export function skyVerdict(seen: readonly { hidden: boolean | null }[]): string {
  if (seen.every((x) => x.hidden === false)) return "よく見えそう";
  if (seen.every((x) => x.hidden)) return "雲で見えにくいかも";
  return seen.some((x) => x.hidden == null) ? "天気の分からない時間あり" : "雲の切れ間から見えそう";
}
