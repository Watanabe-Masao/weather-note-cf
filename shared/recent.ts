// 「ここ5年」（ui-11、12/1 渡辺さん Q21・Q22・Q23）：月・年の概要で、気象庁の平年の代わりに使う Weather Note の計算。
// 過去5年の同じ日々（同じ月日、2/29 は 2/28）の値を、去年を重く平均する（去年 5・2年前 4・3年前 3・4年前 2・5年前 1）。
//   ここ5年 ＝ Σ w(k) × その年の値(k) ÷ Σ w(k)   （k ＝ 1〜5年前。値のそろわない年は外して割り直す）
// その年の値は、今見ている日々と同じ数え方（気温は平均、雨・日照は合計）。日々が1日でも欠けた年は使わない。3年に満たなければ出さない。
// 言葉は固定の境目ではなく、5年の幅で言う（Q23）：使えた年のいちばん低い年〜高い年の中なら「幅の中」、外なら「どの年より」。
//   5年では年ごとの揺れ（高知の月平均気温で標準偏差 約0.7℃）が大きく、固定の 0.5℃ だと半分ほどの月が「高め・低め」になるため。
// 気象庁の平年は統計の面だけで使う（DS-12）。

export const RECENT_WEIGHTS = [5, 4, 3, 2, 1] as const;
export const RECENT_MIN_YEARS = 3;

/** k 年前の同じ月日（"2026-11-10" → "2025-11-10"）。2/29 は 2/28（年の概要の前年と同じ）。 */
export function yearsBack(d: string, k: number): string {
  const y = `${+d.slice(0, 4) - k}${d.slice(4)}`;
  const leap = (n: number) => (n % 4 === 0 && n % 100 !== 0) || n % 400 === 0;
  return y.endsWith("02-29") && !leap(+y.slice(0, 4)) ? y.replace("02-29", "02-28") : y;
}

export interface Recent {
  /** 加重平均。 */
  v: number;
  /** 使えた年のいちばん低い・高い値（言葉の幅）。 */
  lo: number;
  hi: number;
  /** 使えた年（k：1＝去年）と、その値・重み。ⓘ に並べる。 */
  years: { k: number; v: number; w: number }[];
}

/** values[k-1] ＝ k 年前の値（そろわなければ null）。 */
export function recentOf(values: readonly (number | null)[]): Recent | null {
  const years = RECENT_WEIGHTS.map((w, i) => ({ k: i + 1, v: values[i] ?? null, w })).filter((y): y is { k: number; v: number; w: 5 | 4 | 3 | 2 | 1 } => y.v != null);
  if (years.length < RECENT_MIN_YEARS) return null;
  const sw = years.reduce((a, y) => a + y.w, 0);
  const v = years.reduce((a, y) => a + y.w * y.v, 0) / sw;
  const vs = years.map((y) => y.v);
  return { v, lo: Math.min(...vs), hi: Math.max(...vs), years };
}

export type RecentPlace = "in" | "above" | "below";

/** 5年の幅のどこか（幅の端ちょうどは中）。比べは表示の桁で（呼ぶ側が丸めた値を渡す）。 */
export const recentPlace = (a: number, r: Pick<Recent, "lo" | "hi">): RecentPlace => (a > r.hi ? "above" : a < r.lo ? "below" : "in");

/** 1行の言葉（「ここ5年と比べると、…」の中身）。 */
export function recentLean(a: { temp: number | null; rain: number | null; sun: number | null }, r: { temp: Recent | null; rain: Recent | null; sun: Recent | null }, round: { temp: (v: number) => number; rain: (v: number) => number; sun: (v: number) => number }): string[] {
  const out: string[] = [];
  const say = (name: string, v: number | null, x: Recent | null, f: (v: number) => number, up: string, down: string) => {
    if (v == null || !x) return;
    const p = recentPlace(f(v), { lo: f(x.lo), hi: f(x.hi) });
    out.push(p === "in" ? `${name}は5年の幅の中` : `${name}は5年のどの年より${p === "above" ? up : down}`);
  };
  say("気温", a.temp, r.temp, round.temp, "高い", "低い");
  say("雨", a.rain, r.rain, round.rain, "多い", "少ない");
  say("日差し", a.sun, r.sun, round.sun, "多い", "少ない");
  return out;
}
