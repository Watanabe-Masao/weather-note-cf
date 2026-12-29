// 夜の冷え方の札の中身（12/29 渡辺さん「前の30日でいちばん下がった朝だけ」）：昨日の 17 時から今朝 9 時までのいちばん低い毎正時までに、気温が何℃下がったか。今朝の下がりは prevHours.ts の nightFallOf、夜の 17 個は nightTempsOf。
// 決まり：
//   - 話すのは、今朝 9 時までの観測がそろった日だけ。1 時間でも欠けていれば出さない。
//   - いちばん低い値は、夕方も含めた 17 個から選ぶ（記事の材料の nightFallOf の low は 1〜9 時だけなので、夕方に底があった夜の下がりが小さく出る）。
//   - 時刻は、今朝 1〜9 時の中でいちばん低い、先の時刻を言う。夕方にも同じ低さがあれば今朝の方を採るので、「夜の中で最初に下がりきった時刻」ではない。
//   - 今朝でなく昨日の夕方がいちばん低かった夜は出さない（文は「今朝何時まで」。2021-12〜2026-11 の高知で、いちばん下がった 61 夜の底はどれも 1〜9 時）。
//   - 出すのは、下がりが前の NIGHTS 夜のどれよりも大きい日だけ（同じ大きさなら出さない）。前の夜に 1 時間でも欠けがあれば、「いちばん」と言えないので出さない。
//   - 下がったわけ（晴れて放射で冷えた、寒気が入った、など）は言わない。
//   - 図の点は、昨日の 17 時から今朝 9 時までの 17 個（upTo は何時の値か）。いちばん低い時刻に印（top）を付ける。
import { addDays } from "../dates";
import type { Day, StationId } from "../facts";
import type { PlotPoint } from "../plotted";
import type { WeatherRow } from "../types";
import { r1 } from "../wpe/ops/standing";
import { NIGHT_FALL, nightFallOf, nightTempsOf } from "./prevHours";

/** 比べる夜の数。 */
export const NIGHTS = 30;

export interface NightFallSay {
  /** 17 時からの下がり（℃）と、いちばん低い時刻（今朝の中で、同じ値なら先の 1 つ）。 */
  fall: number;
  from: number;
  hour: number;
  /** 前の NIGHTS 夜でいちばん大きい下がりと、その夜が始まった夕方の日（底は夕方のことも朝のこともあるので、「○日の朝まで」とは言わない。12/29 渡辺さん）。 */
  nights: number;
  before: number;
  beforeDate: string;
}
export interface NightFallCard {
  say: NightFallSay;
  points: PlotPoint[];
}

export function nightFallCardOf(today: Day, station: StationId, hours: readonly WeatherRow[]): NightFallCard | null {
  const nightOf = (date: string) => {
    const temps = nightTempsOf(date, hours);
    if (!temps) return null;
    const v = Math.min(...temps.map((t) => t.v));
    return { date, temps, v, fall: r1(temps[0]!.v - v) };
  };
  const night = nightOf(today);
  const c = nightFallOf({ station, date: today, rows: hours });
  if (!night || c.kind !== "ok" || !c.low || c.low.v > night.v) return null;
  const hour = c.low.at[0]!;
  const others = Array.from({ length: NIGHTS }, (_, i) => nightOf(addDays(today, -1 - i))).filter((o) => o !== null);
  if (others.length !== NIGHTS) return null;
  const best = others.reduce((a, b) => (b.fall > a.fall ? b : a));
  if (night.fall <= best.fall) return null;

  const points = night.temps.map((t): PlotPoint => ({ date: t.date, v: t.v, how: "observed", upTo: t.n, ...(t.date === today && t.n === hour ? { mark: "top" as const } : {}) }));
  return { say: { fall: night.fall, from: NIGHT_FALL.from, hour, nights: NIGHTS, before: best.fall, beforeDate: addDays(best.date, -1) }, points };
}
