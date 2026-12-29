// 主張：風をよけられる日なたなら、ポカポカする昼過ぎ（2026-12-29 渡辺さん「なんか逆に風が当たらないひなたの場所では暖かく感じられるかもみたいなものも作れそうですね」、
// 12-30「25以上になれば暖かくで良いと思います」「暖かくを避けるならポカポカとか」）。前の日との比べではなく、その日の昼過ぎだけの話。
// 風だけを UTCI の式の下限（utci.ts が端に寄せる）に替えて計算する。壁の照り返し・すき間の風・車の中の熱は入らない。
import { type FeelHour, readFeelHour, utciOf } from "../feelHour";
import { hoursOf } from "../timeBands";
import type { WeatherRow } from "../types";
import { type FeelReason, isGap } from "./feelReason";

/** 線：体感（℃、UTCI）は渡辺さんの決め。日照は、1 時間あたりの平均がこれ以上（日差しの言葉なので。仮）。 */
export const COZY_LINES = { feel: 25, sun: 0.5 } as const;

export interface CozySun {
  from: number;
  to: number;
  /** 昼過ぎが過ぎたか。 */
  over: boolean;
  /** 予報が入るか。 */
  forecast: boolean;
}

const mean = (v: readonly number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/**
 * 風が無ければ体感が 25 以上、開けた日なたでは 25 未満の昼過ぎ。当たらない・昼過ぎの値が 1 つでも欠けた日は null。
 * 開けた日なたでもう 25 以上の日は、風をよける話にならないので言わない。reason は同じ日の時間帯ごとの比べ（昼過ぎの範囲と、過ぎたかを読む）。
 */
export function cozySunOf(station: string, rows: readonly WeatherRow[], reason: FeelReason): CozySun | null {
  const noon = reason.bands.find((b) => b.id === "noon");
  if (!noon || isGap(noon)) return null;
  const hours = hoursOf({ from: noon.from * 60, to: noon.to * 60 }).map((n) => rows.find((r) => r.n === n)).map((r) => (r ? readFeelHour(r, station) : null));
  if (!hours.length || !hours.every((h): h is FeelHour => h !== null && typeof h === "object")) return null;
  const still = mean(hours.map((h) => utciOf({ ...h, wind: { ...h.wind, v: 0 } }, "sun")));
  const open = mean(hours.map((h) => utciOf(h, "sun")));
  const { feel, sun } = COZY_LINES;
  if (still < feel || open >= feel || mean(hours.map((h) => h.sun.hours)) < sun) return null;
  return { from: noon.from, to: noon.to, over: noon.over, forecast: noon.forecast };
}
