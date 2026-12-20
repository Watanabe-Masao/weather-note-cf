import { WORD_BOUNDS } from "../wpe/ledger";
import type { WeatherRow } from "../types";
import { formatNumber, roundJma } from "../numbers";

export const n = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
export const f1 = (v: number) => formatNumber(v, 1);
export const cap = (v: number) => Math.min(3, v);
/**
 * 見せる桁（小数 1 桁）の値。言葉の境目は、表に見えている数で決める（12/13 段2 に足した 7 つの 5、D7。探り P9・P10：
 * 日照 0.96 時間を表は「1.0」、文は「日差しはほとんどなし」と言い、雨 0.96 と 1.04 を違いとして言っていた）。
 * 境目の判定だけに使う。点数（score）は丸める前のまま。
 */
export const s1 = (v: number) => roundJma(v, 1);
/**
 * 表と同じ書き方：小数 1 桁（C16・Y10「桁は 1 つの表」）。12/13 段2 に足した 7 つの 7（探り P2、本番の誤り）：前は「予報の整数は整数のまま」で、
 * 表と短い形が「24.0℃」の日に文だけ「24℃」と書いていた（表は 12/12 に小数 1 桁へそろえたのに、ここだけ残っていた）。
 * row は呼ぶ側の形を変えないために残す（予報か実績かで書き方を変えない）。
 */
export const shown = (_row: WeatherRow, v: number) => f1(v);
/** 画面用の差（数と単位の正本 N9）：表の差（src/design/format.ts signedDiff）と同じ、小数1桁に丸めた値どうしの差。解析の差には使わない。 */
export const diff = (a: number, b: number) => roundJma(roundJma(a, 1) - roundJma(b, 1), 1);
/** 短い形の差：「+4.0℃」「−2.1℃」。same 未満は「ほぼ同じ」。 */
export const signed = (d: number, same = 0) => (Math.abs(d) < same || d === 0 ? "ほぼ同じ" : `${d > 0 ? "+" : "−"}${f1(Math.abs(d))}℃`);
export const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
export const ord = (k: number) => (k === 1 ? "いちばん" : `${k}番目に`);
/** 「昨日より6.3℃低く」「先週の日曜とほぼ同じ」。last は文の終わりの形。 */
export const versus = (who: string, d: number, last: boolean, same = WORD_BOUNDS.nearSame) =>
  Math.abs(d) < same ? `${who}とほぼ同じ${last ? "" : "で"}` : `${who}より${f1(Math.abs(d))}℃${d > 0 ? (last ? "高い" : "高く") : last ? "低い" : "低く"}`;
