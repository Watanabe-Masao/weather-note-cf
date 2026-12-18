// 差のありうる範囲と、言葉の成立範囲（言葉の成立条件の共通仕様 第 3 版 6 章、WS-04）。
// 向きは差の符号ではなく、ありうる範囲が言葉の成立範囲に入るかで決める。
// 範囲は呼ぶ側が見せる桁に丸めた差で作る（X1 の shownDiff と同じ、MK-11）。ここでは丸めない。
// 予報の不確かさは別：範囲は値の保証だけを表し、予報かどうかは言い方（forms）で分ける。
import type { Verdict } from "./verdict";

/** 値の種類（主張の ValueKind と X1 の DiffKind に共通の 5 つ。推定と不明は範囲が決まらない）。 */
export type Kind = "fixed" | "lower" | "upper" | "estimate" | "unknown";

/** 閉じた区間 [lo, hi]。端の無い側は ±Infinity。 */
export interface Range {
  lo: number;
  hi: number;
}

/**
 * 値と種類から、ありうる範囲。fixed → [d, d]、lower → [d, +∞)、upper → (−∞, d]。
 * 推定・不明・数でない値は決まらない（null。言葉は不明）。打ち切りの値（censor・bound）は呼ぶ側が unknown として渡す。
 */
export function rangeOf(kind: Kind, d: number | null): Range | null {
  if (d == null || !Number.isFinite(d)) return null;
  if (kind === "fixed") return { lo: d, hi: d };
  if (kind === "lower") return { lo: d, hi: Infinity };
  if (kind === "upper") return { lo: -Infinity, hi: d };
  return null;
}

/**
 * 言葉の成立範囲 { lo, hi } と、端を含むか（loOpen・hiOpen が true なら含まない）。
 * 例：高い＝(0, +∞)、低い＝(−∞, 0)、同じ＝[0, 0]、同程度（±0.5）＝[−0.5, 0.5]。
 */
export interface Bounds {
  lo: number;
  hi: number;
  loOpen?: boolean;
  hiOpen?: boolean;
}

const inside = (x: number, b: Bounds) => (b.loOpen ? x > b.lo : x >= b.lo) && (b.hiOpen ? x < b.hi : x <= b.hi);

/**
 * 範囲が成立範囲の中 → 成立、重ならない → 不成立、一部だけ重なる → 不明。範囲が決まらなければ不明。
 * 無限の端は「その向きにいくらでも」の意味なので、成立範囲の端が有限なら中には入らない。
 */
export function within(r: Range | null, b: Bounds): Verdict {
  if (r == null) return "unknown";
  const loIn = Number.isFinite(r.lo) ? inside(r.lo, b) : b.lo === -Infinity;
  const hiIn = Number.isFinite(r.hi) ? inside(r.hi, b) : b.hi === Infinity;
  if (loIn && hiIn) return "satisfied";
  // 重なりが無い：範囲が成立範囲の上にある、または下にある。
  const above = b.hiOpen ? r.lo >= b.hi : r.lo > b.hi;
  const below = b.loOpen ? r.hi <= b.lo : r.hi < b.lo;
  return above || below ? "violated" : "unknown";
}

export const HIGHER: Bounds = { lo: 0, hi: Infinity, loOpen: true };
export const LOWER: Bounds = { lo: -Infinity, hi: 0, hiOpen: true };
export const SAME: Bounds = { lo: 0, hi: 0 };
