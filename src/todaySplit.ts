// 今日の「ここまで（観測）／このあと（予報）」の入口：分け方と状態（shared/claims/todaySplit.ts）と、文（shared/words/todaySplit.ts）をつなぐ。
import { type Part, rainPartOf, restRainState, restTempState, type Shown } from "../shared/claims/todaySplit";
import { formatNumber } from "../shared/numbers";
import type { Said } from "../shared/said";
import { rainPartSaid, restRainSaid, restTempSaid } from "../shared/words/todaySplit";

export { type Part, rainCoverage, type Shown, shownOf, splitToday } from "../shared/claims/todaySplit";
export { type RestTemp, restTempOf } from "../shared/restTemp";

export const t1 = (v: number | null | undefined) => (v == null ? "—" : formatNumber(v, 1));
/** 時間の値も日の行の値も小数1桁（表と同じ書き方。11/29 から気象庁の日の値も「20.0」）。 */
export const fig = (m: { v: number; n: number | null }) => formatNumber(m.v, 1);

/** 「ここまで／このあと」で出す仲間（帯の仲間：気温は最高・最低、雨・風は降水・風）。 */
export type SplitGroup = "temp" | "rainwind";
type Halves = { obs: Part; fc: Shown; now?: number | null };

/**
 * One line about the rest of the day, for the chosen group: 気温 — has the high already been, and how cold
 * tomorrow morning gets (nextMin: tomorrow's low as the table writes it; 2026-11-24 渡辺さん C — the night's
 * low comes at dawn, and the table already has it); 雨・風 — will it get wetter.
 */
export const restLine = (s: Halves, group: SplitGroup = "temp", nextMin: number | null = null, nowTemp: number | null = null): Said | null =>
  group === "temp" ? restTempSaid(restTempState(s, nextMin, nowTemp)) : restRainSaid(restRainState(s));

/** 雨の合計に添える言葉：そろっていなければ「（N時間分）」（1 日のまとめの雨の行と同じ書き方）。 */
export const rainPart = (s: { obs: Part; fc: Part | Shown; now?: number | null }, kind: "obs" | "fc"): Said | null => rainPartSaid(rainPartOf(s, kind));
