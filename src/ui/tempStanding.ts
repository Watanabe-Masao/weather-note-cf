// 気温の立ち位置（#646、12/1 渡辺さん）：この日の気温が、直近 N 日の中でどこにあるか。
// 順位・統計値（平均・中央値・ふつうの幅・標準偏差）を、表と同じ日の値から出す。新しい値は作らない。
// 決まり（docs/data-selection.md DS-11）：
//  - 範囲は「この日を含む直近 N 日」。ただし先の日（予報）は範囲に入れず、範囲は今日までで切る。
//  - 比べるのは表示の桁（小数1桁）に丸めた値。同じ値は同じ順位。
//  - 値の無い日は置かない（数を添える）。予報の日は順位・統計値に入れず、「予報の値なら」と添える。

export type StandDay = { date: string; v: number; fc: boolean };
export type Stats = { n: number; mean: number; median: number; q1: number; q3: number; sd: number; lo: number; hi: number };

/** 小数1桁に丸める（DS-08：差・比較は表示の桁で）。 */
export const r1 = (v: number) => Math.round(v * 10) / 10;

/** 範囲の日の値から統計値。値が無ければ null。四分位は直線で補う（並べた位置 (n-1)p）。標準偏差は母標準偏差。 */
export function statsOf(values: number[]): Stats | null {
  const xs = [...values].sort((a, b) => a - b);
  const n = xs.length;
  if (!n) return null;
  const q = (p: number) => {
    const k = (n - 1) * p;
    const f = Math.floor(k);
    const c = Math.ceil(k);
    return xs[f] + (xs[c] - xs[f]) * (k - f);
  };
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
  return { n, mean, median: q(0.5), q1: q(0.25), q3: q(0.75), sd, lo: xs[0], hi: xs[n - 1] };
}

/** 高い方から何番目と、低い方から何番目（同じ値は同じ順位）。v は範囲に入っていなくてもよい（予報の値なら）。 */
export function ranksOf(values: number[], v: number): { high: number; low: number; same: number } {
  return {
    high: 1 + values.filter((x) => x > v).length,
    low: 1 + values.filter((x) => x < v).length,
    same: values.filter((x) => x === v).length,
  };
}

/** 近い側から言う：「いちばん高い」「高い方から3番目」「低い方から2番目」。 */
export function placeWord(values: number[], v: number): string {
  const { high, low } = ranksOf(values, v);
  if (high <= low) return high === 1 ? "いちばん高い" : `高い方から${high}番目`;
  return low === 1 ? "いちばん低い" : `低い方から${low}番目`;
}

/** 平均からの離れを、標準偏差の何個ぶんかで言う。 */
export function spreadWord(z: number): string {
  const a = Math.abs(z);
  if (a < 0.5) return "ふつう";
  if (a < 1) return z > 0 ? "やや高め" : "やや低め";
  if (a < 2) return z > 0 ? "高め" : "低め";
  return z > 0 ? "かなり高い" : "かなり低い";
}

// ---- 平年との比べ（inbox-1・Q17、12/1）：「ふつう〜かなり」は平年との差で、境目は時季ごとの散らばり（shared/normalSpread.ts） ----

/** 暦の日（"MM-DD"）の、表の中の位置（2/29 を含む 366 日、うるう年の 2024 年で数える）。 */
export function mdIndex(md: string): number {
  const [m, d] = md.split("-").map(Number);
  const t = Date.UTC(2024, m - 1, d) - Date.UTC(2024, 0, 1);
  return Math.round(t / 86_400_000);
}

export type Spread = readonly [number, number, number];

/** その地点・その日の境目（50%・80%・95% 点）。表に無い地点は null（言葉を出さず、差だけ書く）。 */
export function spreadAt(table: readonly { station: string; p: Record<string, readonly Spread[]> }[], station: string, key: string, date: string): Spread | null {
  const t = table.find((x) => x.station === station)?.p[key];
  return t?.[mdIndex(date.slice(5))] ?? null;
}

export const NORMAL_STEPS = ["かなり低い", "低め", "やや低め", "ふつう", "やや高め", "高め", "かなり高い"] as const;

/** 平年との差（表示の桁に丸めたもの）を、時季の散らばりの境目で言う。境目ちょうどは内側（ふつう寄り）。 */
export function normalWord(gap: number, p: Spread): (typeof NORMAL_STEPS)[number] {
  const a = Math.abs(gap);
  const lv = a <= p[0] ? 0 : a <= p[1] ? 1 : a <= p[2] ? 2 : 3;
  return NORMAL_STEPS[3 + (gap < 0 ? -lv : lv)];
}
