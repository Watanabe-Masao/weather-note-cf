// 1 日の概要の札（src/ui/day/DayTiles.tsx・src/ui/DayGlance.tsx）の見出しと根拠の行の状態。名前と値だけを決め、文は持たない（文は shared/words/dayTile.ts）。
import type { WindDirId } from "../ids/windDir";
import { type StormLevel, stormOfRow } from "../storm";
import type { WeatherRow } from "../types";
import { meets, TH } from "../weatherThresholds";
import { dayValueClaim } from "./day";
import type { DayScope } from "./dayDiff";
import type { Claim } from "./types";

export type TempKey = "max" | "min" | "temp";

/**
 * 気温の欄の見出し（12/16 渡辺さん、案 A）：今日ここまでの観測（soFar）は「ここまでの最高」。今日の札で予報の値（outlook）は「最高の見込み」と言い、
 * 同じ札に並ぶ観測と見分ける（決定 ①：「見込み」は予報の値にだけ）。ほかの日の札はまるごと予報か実績なので、見出しはそのまま。
 */
export interface TempHead {
  key: TempKey | "rain";
  as: "soFar" | "outlook" | "plain";
}
export function tempHeadOf(row: WeatherRow, station: string, date: string, today: string, key: TempKey): TempHead {
  const c = key === "temp" ? null : dayValueClaim(row, station, key);
  if (c?.marks.soFar) return { key, as: "soFar" };
  const fc = date === today && (c ? c.guarantee === "forecast" : row.type === "forecast");
  return { key, as: fc ? "outlook" : "plain" };
}

/** 比べのまとめの行の見出し：値の範囲（shared/claims/dayDiff.ts dayScope）から、札と同じ決め方で。「見込み」は今日の気温の予報の値にだけ。 */
export function rowHeadOf(key: "max" | "min" | "rain", target: DayScope["target"], isToday: boolean): TempHead {
  switch (target) {
    case "soFar":
      return { key, as: "soFar" };
    case "forecast":
      return { key, as: key !== "rain" && isToday ? "outlook" : "plain" };
    case "settled":
      return { key, as: "plain" };
  }
}

/** 1 行に畳んだまとめの、2 つの見出し。最高と最低がそろって同じ添え方なら一度に言える（soFar・outlook）。ほかは 1 つずつ（each）。 */
export type HeadPair = { as: "soFar" } | { as: "outlook" } | { as: "each"; first: TempHead; second: TempHead };
export const headPairOf = (first: TempHead, second: TempHead): HeadPair =>
  first.key === "max" && second.key === "min" && first.as === second.as && first.as !== "plain" ? { as: first.as } : { as: "each", first, second };

/** 事実として言える値か（確定か、0 より大きい下限）。上限・推定・不明は「雨あり」などの言葉の材料にしない（段3 条件 5）。 */
export const isFactValue = (c: Claim): boolean => c.value.v != null && (c.value.kind === "fixed" || (c.value.kind === "lower" && c.value.v > 0));

/** 雨の札の言葉：0 より多ければ seen、実績の「--」なら none、ほかは言わない（null）。 */
export type DayRainSeen = "seen" | "none" | null;
export function dayRainSeen(c: Claim): DayRainSeen {
  const v = c.value.v;
  if (v == null || !isFactValue(c)) return null;
  return meets(TH.dayRainAny, v) ? "seen" : c.marks.noPhenomenon ? "none" : null;
}

/** 日照の、昼の長さに対する割合（%）。昼の長さか日照が無ければ null。 */
export const sunShareOf = (sun: number | null, dayLength: number): number | null => (sun != null && dayLength > 0 ? (sun / dayLength) * 100 : null);

/** 日のいちばん多い風向。 */
export interface MainWind {
  dir: WindDirId;
}

/** 強風・暴風の日か（shared/storm.ts）。予報の日は outlook。 */
export interface DayStorm {
  level: StormLevel;
  outlook: boolean;
}
export function dayStormOf(row: WeatherRow): DayStorm | null {
  const level = stormOfRow(row);
  return level && { level, outlook: row.type === "forecast" };
}
