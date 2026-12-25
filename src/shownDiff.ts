// 画面に見せる差の入口：状態（shared/claims/shownDiff.ts）を作り、言葉（shared/words/shownDiff.ts）で書く。
// 比べのグラフとまとめ・日ごとの札・今日の札（src/ui/chartDiff.ts）と、時刻ごとの読み取り（src/hourCompareRead.ts）がここを通る。
import { pairDiffState, type ShownDiffOptions } from "../shared/claims/shownDiff";
import { formatNumber } from "../shared/numbers";
import type { Said } from "../shared/said";
import { type DiffSaid, diffSaid, minutesDiffSaid } from "../shared/words/shownDiff";
import { digitsOf } from "./design/format";

export { cappedText, comfortPlaceSaid, pairedDiffSaid, shareDiffSaid, spanDiffSaid } from "../shared/words/shownDiff";
export type { DiffSaid };

/** a − b の書き方。差を書かないとき（値が無い・資料不足）は null。unit は、向きだけを言うときの言葉（長い・大きい）を選ぶ。 */
export const shownDiffOf = (a: unknown, b: unknown, digits: number, { unit, ...opts }: ShownDiffOptions & { unit?: string } = {}): DiffSaid | null => diffSaid(pairDiffState(a, b, digits, opts), unit === "km" ? "length" : "size");

/** 時刻（0 時からの分）の差。表に出す丸めた時刻どうしの差。片方が無ければ null。 */
export const minutesDiffOf = (a: number | null, b: number | null): Said | null => minutesDiffSaid(pairDiffState(a, b, 0));

/**
 * a − b の書き方（桁は単位の表 digitsOf から、または直に渡す）：「+1.2」「−0.4」「±0.0」。どちらかの値が無ければ null。
 * 差が 0 のときも桁をそろえる（12/12 渡辺さん：並べた数の小数点をそろえる）。解析の差には使わない（数と単位の正本 N9）。
 */
export const signedDiff = (a: unknown, b: unknown, unitOrDigits: string | number = 1): DiffSaid | null => shownDiffOf(a, b, typeof unitOrDigits === "number" ? unitOrDigits : digitsOf(unitOrDigits));
/** 差の数の長さを測る文字（符号 1 字と数。欄の字の大きさを決めるためで、画面には出さない）。差を書かないときは空。 */
export function signedDiffRuler(a: unknown, b: unknown, unit: string): string {
  const d = pairDiffState(a, b, digitsOf(unit));
  return d.kind === "same" ? formatNumber(0, d.digits) : d.kind === "differs" ? formatNumber(-d.by, d.digits) : "";
}
