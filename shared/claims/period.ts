// 実例 2：月（と年）の雨の合計の主張（段2 工程2、移すだけ）。月・年の集計の結果（src/ui/MonthReview.tsx statsOf）と、
// 組でそろえた差（公開の入口 pairDiffOf・pairDiffWithOnlyOf の PairDiff）から作る。新しい計算はしない（集計は入口のまま）。
// 単独の値（今年・前年）と組の差は別の主張（SA-02）。向きは組の差からだけ、見せる桁の差で決める（N9、L2）。
// 年の差は 2 つ（R3-01）：共通の日だけの差（common、PairDiff.only.matched）と、片側にしかない日（相手の無い日。暦の決まり）を足した暦の差（calendar）。
import type { PairDiff } from "../wpe/public";
import { roundJma } from "../numbers";
import type { Claim, ClaimKey, Direction, Partner } from "./types";

/** 期間の集計の片側（MonthStats の要るところだけ）。 */
export interface PeriodSide {
  rain: number | null;
  /** 読み込み中の日があるか（MonthStats の loading）。 */
  loading?: boolean;
  q: { rain?: { lower?: true } };
}
export interface PeriodInput {
  place: string;
  grain: "month" | "year";
  span: { a: { from: string; to: string }; b: { from: string; to: string } };
  a: PeriodSide;
  b: PeriodSide;
  /** 組の差。undefined＝読み込み中で差を作っていない、null＝組が足りない（short）。 */
  pair: PairDiff | null | undefined;
  /** 見せる桁（向きを見せる桁の差で決める、N9）。月・年のタイルは TILE_DIGITS.rain。 */
  digits: number;
}

const DEF = "period.rainTotal";

/** 日々の期間（いちばん早い日〜いちばん遅い日）。選んだ日々が飛び飛びでも、鍵の期間は端の 2 日。 */
export function spanOf(days: readonly string[]): { from: string; to: string } {
  const s = [...days].sort();
  return { from: s[0] ?? "", to: s[s.length - 1] ?? "" };
}

function single(p: PeriodInput, side: "a" | "b", partner: Partner): Claim {
  const s = p[side];
  const lower = !!s.q.rain?.lower;
  return {
    key: { place: p.place, item: "rain", grain: p.grain, span: p.span[side], side, partner, def: DEF },
    // 値が無いとき：読み込み中なら loading（前は missing で、同じ組の差の loading と食い違っていた。段2 完了審査 A の SA-C-09）、そうでなければ判定できない。
    value: s.rain == null ? { kind: "unknown", v: null, unit: "mm", why: s.loading ? "loading" : "undetermined" } : { kind: lower ? "lower" : "fixed", v: s.rain, unit: "mm" },
    marks: {},
    conds: {},
    guarantee: "observed",
    source: "月・年の集計（src/ui/MonthReview.tsx statsOf → 意味の台帳 period.rainTotal）",
  };
}

/** 見せる桁の差の向き（N9）：それぞれを見せる桁に丸めてからの差。0 は「同じ」。 */
export function shownDirection(a: number, b: number, digits: number): Direction {
  const d = roundJma(roundJma(a, digits) - roundJma(b, digits), digits);
  return d > 0 ? ">" : d < 0 ? "<" : "=";
}

function diff(p: PeriodInput, partner: Partner, a: number | undefined, b: number | undefined): Claim {
  const key: ClaimKey = { place: p.place, item: "rain", grain: p.grain, span: p.span.a, side: "diff", partner, def: DEF };
  const base = { key, marks: {}, guarantee: "observed" as const, source: "組でそろえた差（shared/wpe/public.ts pairDiffOf・pairDiffWithOnlyOf の PairDiff）" };
  const pr = p.pair;
  if (pr === undefined) return { ...base, value: { kind: "unknown", v: null, unit: "mm", why: "loading" }, conds: {}, answer: { dir: "unknown", why: "読み込み中" } };
  if (pr === null || a === undefined || b === undefined)
    return { ...base, value: { kind: "unknown", v: null, unit: "mm", why: "short" }, conds: {}, answer: { dir: "unknown", why: "比べられる組が足りない" } };
  const only = pr.only;
  const cal = partner === "calendar";
  return {
    ...base,
    value: { kind: "fixed", v: a - b, unit: "mm" },
    conds: {
      pairs: pr.pairs,
      expectedPairs: pr.expected,
      pairA: a,
      pairB: b,
      ...(cal && only ? { onlyUsed: [...only.a, ...only.b].filter((x) => x.used).map((x) => x.date), onlyUnused: [...only.a, ...only.b].filter((x) => !x.used).map((x) => x.date) } : {}),
    },
    answer: { dir: shownDirection(a, b, p.digits) },
  };
}

/** 月の雨の合計：今年・前年同曜日の単独の値と、組の差（3 つ）。 */
export function monthRainClaims(p: PeriodInput): Claim[] {
  return [single(p, "a", "sameWeekday"), single(p, "b", "sameWeekday"), diff(p, "sameWeekday", p.pair?.a, p.pair?.b)];
}

/**
 * 年の雨の合計：今年・前年の単独の値と、共通の日の差・暦の差（4 つ、R3-01）。
 * 相手の無い日が無い年どうしは、共通の日の差と暦の差が同じ値になる（別の主張のまま持つ）。
 */
export function yearRainClaims(p: PeriodInput): Claim[] {
  const m = p.pair?.only?.matched;
  return [
    single(p, "a", "calendar"),
    single(p, "b", "calendar"),
    diff(p, "common", m ? m.a : p.pair?.a, m ? m.b : p.pair?.b),
    diff(p, "calendar", p.pair?.a, p.pair?.b),
  ];
}
