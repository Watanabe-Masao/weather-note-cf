// ひと目の気温の差の棒（src/ui/nearBars）と日の値の棒（src/ui/DayBars.tsx）が言うことの状態。何の値か・どこまでの値か・差が出せないわけを名前で決め、
// 文は持たない（文は shared/words/diffBars.ts）。差そのものの言葉は 1 日の画面の比べの行と同じ所（shared/insights/day.ts nearShort）。
import type { NearView } from "../x1/near";
import type { TempKey } from "./dayTile";

/** 見ている日の呼び方：今日・この日・今日ここまで（観測）。予報の値だと添えるときは outlook。 */
export interface HereDay {
  name: "today" | "day" | "soFar";
  outlook: boolean;
}
/** 図に書く値。下限（atLeast）・資料不足（insufficient）の印つき。 */
export interface BarValue {
  v: number;
  digits: number;
  mark: "atLeast" | "insufficient" | null;
}
/** 何の値か：◯時まで・予報・予報どうし・日の最高・項目の名前だけ。 */
export type BarBasis = { kind: "upTo"; T: number } | { kind: "forecast" } | { kind: "bothForecast" } | { kind: "dayMax" } | { kind: "item"; key: TempKey };
/** 差が出せないわけ：観測待ち・値が無い・比べない・向きが決まらない・この日の値が無い・資料不足。 */
export type NoGap = "wait" | "none" | "refused" | "range" | "noSelf" | "insufficient";
/** 図の中の予報の行：予報どうしで比べる・予報の値がある・無い。 */
export type OutlookRows = "paired" | "some" | "none";

/** 最高の差の棒の行が、何の値どうしの比べか。 */
export const nearBasis = (v: Pick<NearView, "T" | "fc">): BarBasis => (v.T != null ? { kind: "upTo", T: v.T } : v.fc ? { kind: "bothForecast" } : { kind: "dayMax" });
/** 見ている日の側の値が、何の値か。 */
export const seenBasis = (v: Pick<NearView, "T" | "fc">): BarBasis => (v.T != null ? { kind: "upTo", T: v.T } : v.fc ? { kind: "forecast" } : { kind: "item", key: "max" });
/** 相手と同じ高さか（「と 同じ」「より ◯℃高い」のつなぎを選ぶ）。 */
export type GapLink = "level" | "apart";
export const gapLink = (d: number): GapLink => (d === 0 ? "level" : "apart");
