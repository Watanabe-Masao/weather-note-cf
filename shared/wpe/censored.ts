// 打ち切りのある値の中央値・平均（外部レビュー 12/1 ER-03・ER-04、12/2 第2回 R2-03）：値を「取り得る区間」として扱う。
//
// 打ち切りの向きは境界を含むかで4つ（shared/wpe/vars.ts の Bound）：
//   atLeast v 以上 ＝ [v, 上の端)   above v より上 ＝ (v, 上の端)   atMost v 以下 ＝ (下の端, v]   below v 未満 ＝ (下の端, v)
//   ふつうの値 ＝ [v, v]
// 上の端・下の端は、変数の物理的な範囲（湿度 0〜100、視程 0 以上 …）があればそれで切る（閉じた端）。無ければ「その端は無い」。
//
// 中央値：下の端どうしの中央値と、上の端どうしの中央値。一致して両方閉じていれば確定（v）。しなければ区間（lo・hi）か片側。
//   5・10・20以上・20以上 → 15以上、5・10・20以上 → 10（確定）、20未満・25・30 → 25（確定）、10未満・20以上 → 分からない（{}）。
// 平均：同じように下の端の平均と上の端の平均。打ち切りがあれば確定にしない。打ち切りの無い値だけの平均は uncensored。
//
// JSON の形（R2-03）：端は { v, closed }。端が無いときはキーを持たない（Infinity を JSON に入れない）。
// 状態（state）を必ず持つ：確定・範囲・片側・制約なし・空・入力なし（第3回 R3-01）。打ち切りと欠測は別：欠測は演算の前に外され、理由が Finding.excluded に残る（op.ts）。

import type { Bound } from "./vars";

export interface CPoint {
  v: number;
  bound?: Bound;
}

/** 区間の端。closed＝その数を含む。 */
export interface End {
  v: number;
  closed: boolean;
}

/**
 * 区間の状態（第3回 R3-01：空の {} が「制約なし」と「入力不足」の両方に読めないように）。
 *   exact 確定・range 両方の端・lower 下の端だけ・upper 上の端だけ・unbounded 点はあるが端が無い（どちらにも限りが無い）・
 *   empty 取り得る値が無い（下の端が上の端を越える）・none 点が無い（入力不足）
 */
export type IntervalState = "exact" | "range" | "lower" | "upper" | "unbounded" | "empty" | "none";

export interface Interval {
  state: IntervalState;
  /** 確定した値（下と上が同じで、どちらも閉じているとき）。 */
  v?: number;
  /** 下の端（無ければ下に限りが無い）。 */
  lo?: End;
  /** 上の端（無ければ上に限りが無い）。 */
  hi?: End;
}

export interface Range {
  min?: number;
  max?: number;
}

/** 計算の中だけで使う端（無限を持てる）。JSON に出る前に End か「無い」に直す。 */
type RawEnd = { v: number; closed: boolean };

function endsOf(p: CPoint, r: Range): [RawEnd, RawEnd] {
  const down: RawEnd = r.min != null ? { v: r.min, closed: true } : { v: -Infinity, closed: false };
  const up: RawEnd = r.max != null ? { v: r.max, closed: true } : { v: Infinity, closed: false };
  switch (p.bound) {
    case "atLeast":
      return [{ v: p.v, closed: true }, up];
    case "above":
      return [{ v: p.v, closed: false }, up];
    case "atMost":
      return [down, { v: p.v, closed: true }];
    case "below":
      return [down, { v: p.v, closed: false }];
    default:
      return [
        { v: p.v, closed: true },
        { v: p.v, closed: true },
      ];
  }
}

/**
 * 中央値の端：並べて真ん中（偶数なら真ん中の2つの平均）。閉じているのは、選んだ端がどれも閉じているとき。
 * 同じ数の端の並べ方は、下の端と上の端で逆（第3回 R3-01）：
 *   下の端 … 閉じた端（その数を含む）の方が小さい：[10 を含む] < (10 を含まない)
 *   上の端 … 開いた端（その数を含まない）の方が小さい：(10 未満) < [10 以下]
 */
function medianEnd(xs: RawEnd[], side: "lo" | "hi"): RawEnd | null {
  const tie = (a: RawEnd, b: RawEnd) => (side === "lo" ? Number(a.closed === false) - Number(b.closed === false) : Number(a.closed) - Number(b.closed));
  const s = [...xs].sort((a, b) => a.v - b.v || tie(a, b));
  const m = s.length / 2;
  const pick = s.length % 2 ? [s[Math.floor(m)]] : [s[m - 1], s[m]];
  if (pick.length === 2 && !Number.isFinite(pick[0].v) && !Number.isFinite(pick[1].v) && pick[0].v !== pick[1].v) return null; // −∞ と +∞
  const v = pick.length === 1 ? pick[0].v : !Number.isFinite(pick[0].v) ? pick[0].v : !Number.isFinite(pick[1].v) ? pick[1].v : (pick[0].v + pick[1].v) / 2;
  return { v, closed: pick.every((e) => e.closed) };
}

function meanEnd(xs: RawEnd[]): RawEnd {
  const v = xs.reduce((a, e) => a + e.v, 0) / xs.length;
  return { v, closed: xs.every((e) => e.closed) };
}

const toInterval = (lo: RawEnd | null, hi: RawEnd | null): Interval => {
  // −∞ と +∞ の組（下の端か上の端が定まらない）：どちらにも限りが無い
  if (!lo || !hi || Number.isNaN(lo.v) || Number.isNaN(hi.v)) return { state: "unbounded" };
  // 下の端が上の端を越える（同じ数でどちらかが開いている）：取り得る値が無い
  if (lo.v > hi.v || (lo.v === hi.v && !(lo.closed && hi.closed))) return { state: "empty" };
  if (lo.v === hi.v && Number.isFinite(lo.v)) return { state: "exact", v: lo.v };
  const l = Number.isFinite(lo.v) ? { lo: { v: lo.v, closed: lo.closed } } : {};
  const h = Number.isFinite(hi.v) ? { hi: { v: hi.v, closed: hi.closed } } : {};
  const state: IntervalState = "lo" in l && "hi" in h ? "range" : "lo" in l ? "lower" : "hi" in h ? "upper" : "unbounded";
  return { state, ...l, ...h };
};

/** 打ち切りを区間として扱った中央値。点が無ければ state: none。range は変数の物理的な範囲。 */
export function intervalMedian(ps: readonly CPoint[], range: Range = {}): Interval {
  if (!ps.length) return { state: "none" };
  const e = ps.map((p) => endsOf(p, range));
  if (e.some(([l, h]) => toInterval(l, h).state === "empty")) return { state: "empty" };
  return toInterval(medianEnd(e.map((x) => x[0]), "lo"), medianEnd(e.map((x) => x[1]), "hi"));
}

/** 打ち切りを区間として扱った平均。uncensored は打ち切りの無い値だけの平均（打ち切りがあるときだけ持つ）。 */
export function intervalMean(ps: readonly CPoint[], range: Range = {}): Interval & { uncensored?: number } {
  if (!ps.length) return { state: "none" };
  const e = ps.map((p) => endsOf(p, range));
  if (e.some(([l, h]) => toInterval(l, h).state === "empty")) return { state: "empty" };
  const plain = ps.filter((p) => !p.bound).map((p) => p.v);
  const lo = meanEnd(e.map((x) => x[0]));
  const hi = meanEnd(e.map((x) => x[1]));
  return { ...toInterval(lo, hi), ...(plain.length && plain.length < ps.length ? { uncensored: plain.reduce((a, b) => a + b, 0) / plain.length } : {}) };
}

/** 区間を読み手の言葉の形に（画面・文の側が使う）：確定・以上・より上・以下・未満・範囲・分からない。 */
export function intervalShape(x: Interval): "exact" | "atLeast" | "above" | "atMost" | "below" | "range" | "unknown" {
  if (x.state === "empty" || x.state === "none" || x.state === "unbounded") return "unknown";
  if (x.v != null) return "exact";
  if (x.lo && x.hi) return "range";
  if (x.lo) return x.lo.closed ? "atLeast" : "above";
  if (x.hi) return x.hi.closed ? "atMost" : "below";
  return "unknown";
}

/**
 * 結果の主張（Finding.claim は数と文字だけ）に入れる平らな形：v か、lo・loClosed（1＝含む・0＝含まない）・hi・hiClosed。
 * 端が無いときはキーを持たない。toClaim と fromClaim で往復できる（R2-03）。
 */
export type IntervalClaim = { state: IntervalState; v?: number; lo?: number; loClosed?: 0 | 1; hi?: number; hiClosed?: 0 | 1 };

export function toClaim(x: Interval): IntervalClaim {
  if (x.v != null) return { state: "exact", v: x.v };
  return {
    state: x.state,
    ...(x.lo ? { lo: x.lo.v, loClosed: x.lo.closed ? 1 : 0 } : {}),
    ...(x.hi ? { hi: x.hi.v, hiClosed: x.hi.closed ? 1 : 0 } : {}),
  };
}

export function fromClaim(c: Record<string, unknown>): Interval {
  const num = (k: string) => (typeof c[k] === "number" && Number.isFinite(c[k]) ? (c[k] as number) : undefined);
  const v = num("v");
  if (v != null) return { state: "exact", v };
  const lo = num("lo");
  const hi = num("hi");
  const state = (typeof c.state === "string" ? c.state : lo != null && hi != null ? "range" : lo != null ? "lower" : hi != null ? "upper" : "none") as IntervalState;
  return { state, ...(lo != null ? { lo: { v: lo, closed: c.loClosed === 1 } } : {}), ...(hi != null ? { hi: { v: hi, closed: c.hiClosed === 1 } } : {}) };
}
