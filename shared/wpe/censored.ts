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
// 確定は { v }、分からないは {}。打ち切りと欠測は別：欠測は演算の前に外され、理由が Finding.excluded に残る（op.ts）。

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

export interface Interval {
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

/** 中央値の端：並べて真ん中（偶数なら真ん中の2つの平均）。閉じているのは、選んだ端がどれも閉じているとき。 */
function medianEnd(xs: RawEnd[]): RawEnd | null {
  const s = [...xs].sort((a, b) => a.v - b.v || Number(a.closed) - Number(b.closed));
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
  if (!lo || !hi || Number.isNaN(lo.v) || Number.isNaN(hi.v)) return {};
  if (lo.v === hi.v && lo.closed && hi.closed && Number.isFinite(lo.v)) return { v: lo.v };
  return { ...(Number.isFinite(lo.v) ? { lo: { v: lo.v, closed: lo.closed } } : {}), ...(Number.isFinite(hi.v) ? { hi: { v: hi.v, closed: hi.closed } } : {}) };
};

/** 打ち切りを区間として扱った中央値。点が無ければ {}。range は変数の物理的な範囲。 */
export function intervalMedian(ps: readonly CPoint[], range: Range = {}): Interval {
  if (!ps.length) return {};
  const e = ps.map((p) => endsOf(p, range));
  return toInterval(medianEnd(e.map((x) => x[0])), medianEnd(e.map((x) => x[1])));
}

/** 打ち切りを区間として扱った平均。uncensored は打ち切りの無い値だけの平均（打ち切りがあるときだけ持つ）。 */
export function intervalMean(ps: readonly CPoint[], range: Range = {}): Interval & { uncensored?: number } {
  if (!ps.length) return {};
  const e = ps.map((p) => endsOf(p, range));
  const plain = ps.filter((p) => !p.bound).map((p) => p.v);
  const lo = meanEnd(e.map((x) => x[0]));
  const hi = meanEnd(e.map((x) => x[1]));
  return { ...toInterval(lo, hi), ...(plain.length && plain.length < ps.length ? { uncensored: plain.reduce((a, b) => a + b, 0) / plain.length } : {}) };
}

/** 区間を読み手の言葉の形に（画面・文の側が使う）：確定・以上・より上・以下・未満・範囲・分からない。 */
export function intervalShape(x: Interval): "exact" | "atLeast" | "above" | "atMost" | "below" | "range" | "unknown" {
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
export type IntervalClaim = { v?: number; lo?: number; loClosed?: 0 | 1; hi?: number; hiClosed?: 0 | 1 };

export function toClaim(x: Interval): IntervalClaim {
  if (x.v != null) return { v: x.v };
  return {
    ...(x.lo ? { lo: x.lo.v, loClosed: x.lo.closed ? 1 : 0 } : {}),
    ...(x.hi ? { hi: x.hi.v, hiClosed: x.hi.closed ? 1 : 0 } : {}),
  };
}

export function fromClaim(c: Record<string, unknown>): Interval {
  const num = (k: string) => (typeof c[k] === "number" && Number.isFinite(c[k]) ? (c[k] as number) : undefined);
  const v = num("v");
  if (v != null) return { v };
  const lo = num("lo");
  const hi = num("hi");
  return { ...(lo != null ? { lo: { v: lo, closed: c.loClosed === 1 } } : {}), ...(hi != null ? { hi: { v: hi, closed: c.hiClosed === 1 } } : {}) };
}
