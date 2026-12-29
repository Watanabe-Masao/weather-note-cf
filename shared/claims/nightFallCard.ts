// 夜の冷え方の札の中身（12/29 渡辺さん「前の30日でいちばん下がった朝だけ」）：昨日の 17 時から今朝 9 時までのいちばん低い毎正時までに、気温が何℃下がったか。下がりの決まりは prevHours.ts の nightFallOf のまま。
// 決まり：
//   - 話すのは、今朝 9 時までの観測がそろった日だけ。1 時間でも欠けていれば出さない。
//   - 出すのは、下がりが前の NIGHTS 夜のどれよりも大きい日だけ（同じ大きさなら出さない）。前の夜が 1 つでも分からなければ、「いちばん」と言えないので出さない。
//   - 下がったわけ（晴れて放射で冷えた、寒気が入った、など）は言わない。
//   - 図の点は、昨日の 17 時から今朝 9 時までの 17 個（upTo は何時の値か）。いちばん低い時刻に印（top）を付ける。
import { addDays } from "../dates";
import type { Day, StationId } from "../facts";
import type { PlotPoint } from "../plotted";
import type { WeatherRow } from "../types";
import { NIGHT_FALL, nightFallOf } from "./prevHours";

/** 比べる夜の数。 */
export const NIGHTS = 30;

export interface NightFallSay {
  /** 17 時からの下がり（℃）と、いちばん低い時刻（同じ値が続くときは先の 1 つ）。 */
  fall: number;
  from: number;
  hour: number;
  /** 前の NIGHTS 夜でいちばん大きい下がりと、その朝の日。 */
  nights: number;
  before: number;
  beforeDate: string;
}
export interface NightFallCard {
  say: NightFallSay;
  points: PlotPoint[];
}

export function nightFallCardOf(today: Day, station: StationId, hours: readonly WeatherRow[]): NightFallCard | null {
  const lowOf = (date: string) => {
    const c = nightFallOf({ station, date, rows: hours });
    return c.kind === "ok" ? c.low : null;
  };
  const low = lowOf(today);
  if (!low) return null;
  const others = Array.from({ length: NIGHTS }, (_, i) => addDays(today, -1 - i)).map((date) => ({ date, all: lowOf(date)?.all ?? null }));
  const known = others.filter((o): o is { date: string; all: number } => o.all !== null);
  if (known.length !== NIGHTS) return null;
  const best = known.reduce((a, b) => (b.all > a.all ? b : a));
  if (low.all <= best.all) return null;

  const hour = low.at[0]!;
  const yesterday = addDays(today, -1);
  const at = [...Array.from({ length: NIGHT_FALL.to - NIGHT_FALL.from + 1 }, (_, i) => ({ date: yesterday, n: NIGHT_FALL.from + i })), ...Array.from({ length: NIGHT_FALL.until }, (_, i) => ({ date: today, n: i + 1 }))];
  const points = at.flatMap(({ date, n }): PlotPoint[] => {
    const v = hours.find((r) => r.date === date && r.n === n)?.temp;
    return typeof v === "number" ? [{ date, v, how: "observed", upTo: n, ...(date === today && n === hour ? { mark: "top" as const } : {}) }] : [];
  });
  if (points.length !== at.length) return null;
  return { say: { fall: low.all, from: NIGHT_FALL.from, hour, nights: NIGHTS, before: best.all, beforeDate: best.date }, points };
}
