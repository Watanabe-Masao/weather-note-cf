// 打ち切りのある値の中央値・平均（外部レビュー ER-03・ER-04、2026-12-01）：値を「取り得る区間」として扱う。
//   atLeast（この数以上）＝ [v, +∞)、below（この数より小さい）＝ (−∞, v]、ふつうの値 ＝ [v, v]。
// 中央値：下の端どうしの中央値と、上の端どうしの中央値を出す。一致すれば確定、しなければ範囲か片側の境界（無限は持たない）。
//   5・10・20以上・20以上 → 15以上（上は +∞）、5・10・20以上 → 10（確定）、20以下・25・30 → 25（確定）、10以下・20以上 → 分からない。
// 平均：同じように下の端の平均と上の端の平均。打ち切りがあれば確定にしない。打ち切りの無い値だけの平均は、別の名前で返す。
// 結果は JSON で往復できる形（無限は「その端が無い」として、キーを持たない）。

export interface CPoint {
  v: number;
  bound?: "atLeast" | "below";
}

export interface Interval {
  /** 確定した値（下と上が同じとき）。 */
  v?: number;
  /** 下の端（無ければ −∞）。 */
  lo?: number;
  /** 上の端（無ければ +∞）。 */
  hi?: number;
}

const ends = (p: CPoint): [number, number] => (p.bound === "atLeast" ? [p.v, Infinity] : p.bound === "below" ? [-Infinity, p.v] : [p.v, p.v]);

function medianOf(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length / 2;
  if (s.length % 2) return s[Math.floor(m)];
  const a = s[m - 1];
  const b = s[m];
  // 片方が無限なら、その向きの無限（+∞ と −∞ の組は「分からない」＝NaN）。
  if (!Number.isFinite(a) || !Number.isFinite(b)) return a === -b ? NaN : !Number.isFinite(a) ? a : b;
  return (a + b) / 2;
}

const toInterval = (lo: number, hi: number): Interval => {
  if (Number.isNaN(lo) || Number.isNaN(hi)) return {};
  if (lo === hi && Number.isFinite(lo)) return { v: lo };
  return { ...(Number.isFinite(lo) ? { lo } : {}), ...(Number.isFinite(hi) ? { hi } : {}) };
};

/** 打ち切りを区間として扱った中央値。点が無ければ {}。 */
export function intervalMedian(ps: readonly CPoint[]): Interval {
  if (!ps.length) return {};
  const e = ps.map(ends);
  return toInterval(medianOf(e.map((x) => x[0])), medianOf(e.map((x) => x[1])));
}

/** 打ち切りを区間として扱った平均。uncensored は打ち切りの無い値だけの平均（無ければ持たない）。 */
export function intervalMean(ps: readonly CPoint[]): Interval & { uncensored?: number } {
  if (!ps.length) return {};
  const e = ps.map(ends);
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const plain = ps.filter((p) => !p.bound).map((p) => p.v);
  return { ...toInterval(mean(e.map((x) => x[0])), mean(e.map((x) => x[1]))), ...(plain.length && plain.length < ps.length ? { uncensored: mean(plain) } : {}) };
}
