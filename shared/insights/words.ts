import type { WeatherRow } from "../types";

export const n = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
export const f1 = (v: number) => v.toFixed(1);
export const cap = (v: number) => Math.min(3, v);
/** 表と同じ書き方：予報の整数は整数のまま、ほかは小数1桁。 */
export const shown = (row: WeatherRow, v: number) => (row.type === "forecast" && Number.isInteger(v) ? String(v) : f1(v));
/** 表の差と同じ丸め（小数1桁どうしの差）。 */
export const diff = (a: number, b: number) => +(+a.toFixed(1) - +b.toFixed(1)).toFixed(1);
/** 短い形の差：「+4.0℃」「−2.1℃」。same 未満は「ほぼ同じ」。 */
export const signed = (d: number, same = 0) => (Math.abs(d) < same || d === 0 ? "ほぼ同じ" : `${d > 0 ? "+" : "−"}${f1(Math.abs(d))}℃`);
export const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
export const ord = (k: number) => (k === 1 ? "いちばん" : `${k}番目に`);
/** 「昨日より6.3℃低く」「先週の日曜とほぼ同じ」。last は文の終わりの形。 */
export const versus = (who: string, d: number, last: boolean, same = 1) =>
  Math.abs(d) < same ? `${who}とほぼ同じ${last ? "" : "で"}` : `${who}より${f1(Math.abs(d))}℃${d > 0 ? (last ? "高い" : "高く") : last ? "低い" : "低く"}`;
