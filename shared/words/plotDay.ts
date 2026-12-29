// 図の下の日の字（最高気温の続きの札の図、src/ui/todayAnswer/RunCard.tsx）と、その札の出どころの印。
// 日・観測か予報か・何時までの観測かは、Worker の状態の側が決めた点（shared/plotted.ts）のまま。ここは字にするだけ。
import { addDays } from "../dates";
import { type Said, say, sayNumber } from "../said";

/** 昨日・今日・明日と、それより前は月/日。 */
export const plotDaySaid = (date: string, today: string): Said => {
  if (date === today) return say`今日`;
  if (date === addDays(today, -1)) return say`昨日`;
  return date === addDays(today, 1) ? say`明日` : say`${+date.slice(5, 7)}/${+date.slice(8, 10)}`;
};
/** 日の字の下：予報の日は「予報」、今日ここまでの観測は「〜17時」、締めた日は無し。 */
export const plotHowSaid = (how: "observed" | "forecast", upTo?: number): Said | null => {
  if (how === "forecast") return say`予報`;
  return upTo === undefined ? null : say`〜${upTo}時`;
};
/** 年ごとの点の図の、昨日の線の字（「昨日 12/27」）。 */
export const yearDotNowSaid = (date: string): Said => say`昨日 ${+date.slice(5, 7)}/${+date.slice(8, 10)}`;
/** 年ごとの点の図の、昨日の線の字：値で並べる図（「昨日 26.7℃」「昨日 85.0mm」）。 */
export const yearDotDegreeSaid = (v: number): Said => say`昨日 ${sayNumber(v, 1, "℃")}`;
export const yearDotHoursSaid = (v: number): Said => say`昨日 ${sayNumber(v, 1)}時間`;
export const yearDotRainSaid = (v: number): Said => say`昨日 ${sayNumber(v, 1)}mm`;
/** 1 時間ごとの棒の図：いちばん多い 1 時間の量（強まったのが 1 時間だけの日は「最大」と言わない）と、目盛りの時刻。 */
export const hourTopSaid = (v: number, mark: "top" | "only"): Said => (mark === "only" ? say`1時間に ${sayNumber(v, 1)}mm` : say`1時間に最大 ${sayNumber(v, 1)}mm`);
export const degreeSaid = (v: number): Said => say`${sayNumber(v, 1, "℃")}`;
/** 1 時間ごとの夜の線の図の、いちばん低い時刻の字（「7時 5.5℃」）。 */
export const hourDegreeSaid = (h: number, v: number): Said => say`${h}時 ${sayNumber(v, 1, "℃")}`;
export const hourTickSaid = (h: number): Said => say`${h}時`;
/** 一日の気温の線の図の、いつもの時間帯の名前。 */
export const dayBandSaid: Said = say`日中`;
export const morningBandSaid: Said = say`朝`;
/** 札の印：昨日の観測を話す札。 */
export const pastSourceSaid: Said = say`昨日までの観測`;
/** 札の印：昨日の夕方から今朝までを話す札。 */
export const nightSourceSaid: Said = say`今朝までの観測`;
/** 札の印：昨日の一日だけを話す札。 */
export const ydaySourceSaid: Said = say`昨日の観測`;
/** 札の印：この先の予報も言う日は「観測と予報」。 */
export const runSourceSaid = (ahead: boolean): Said => (ahead ? say`観測と予報` : say`観測`);
