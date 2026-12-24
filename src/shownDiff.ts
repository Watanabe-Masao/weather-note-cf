// 画面に見せる差の入口：状態（shared/claims/shownDiff.ts）を作り、言葉（shared/words/shownDiff.ts）で書く。
// 比べのグラフとまとめ・日ごとの札・今日の札（src/ui/chartDiff.ts）と、時刻ごとの読み取り（src/hourCompareRead.ts）がここを通る。
import { pairDiffState, type ShownDiffOptions } from "../shared/claims/shownDiff";
import type { Said } from "../shared/said";
import { type DiffSaid, diffSaid, minutesDiffSaid } from "../shared/words/shownDiff";

export { comfortPlaceSaid, spanDiffSaid } from "../shared/words/shownDiff";
export type { DiffSaid };

/** a − b の書き方。差を書かないとき（値が無い・資料不足）は null。unit は、向きだけを言うときの言葉（長い・大きい）を選ぶ。 */
export const shownDiffOf = (a: unknown, b: unknown, digits: number, { unit, ...opts }: ShownDiffOptions & { unit?: string } = {}): DiffSaid | null => diffSaid(pairDiffState(a, b, digits, opts), unit === "km" ? "length" : "size");

/** 時刻（0 時からの分）の差。表に出す丸めた時刻どうしの差。片方が無ければ null。 */
export const minutesDiffOf = (a: number | null, b: number | null): Said | null => minutesDiffSaid(pairDiffState(a, b, 0));
