// 気温の立ち位置の計算（DS-11）を WPE の演算として登録する（Phase 1・V15-1-01 の最初の使い道、12/1 Q30）。
// 計算の本体は src/ui/tempStanding.ts から移した（画面は言葉だけを持つ）。値の比べは表示の桁（DS-08）。
// 版 2（12/2 第2回）：計算は同じ。結果の形（Finding.var が取得元とその版を持つ、R2-01）が変わったので上げた（版の基準：結果の形の変更）。
import { defineOp } from "../op";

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

/** 平年の版（気象庁の平年値の統計期間）。 */
export const NORMALS_PERIOD = "1991〜2020";

/**
 * その地点・その日の境目と、その物差しの参照期間（ER-13、12/3）：平年との差の段は記述の段で、統計の判定ではない（DS-13）。
 * 段がどの物差しで決まったか（平年の版・散らばりを数えた実績の期間）を、境目と一緒に返す。表に無い地点は null。
 */
export function spreadRefAt(
  table: readonly { station: string; period: Record<string, string>; p: Record<string, readonly Spread[]> }[],
  station: string,
  key: string,
  date: string,
): { p: Spread; normals: typeof NORMALS_PERIOD; period: string } | null {
  const row = table.find((x) => x.station === station);
  const p = spreadAt(table, station, key, date);
  return row && p ? { p, normals: NORMALS_PERIOD, period: row.period[key] } : null;
}

/**
 * 平年との差（表示の桁に丸めたもの）が、時季の散らばりの境目のどの段か：−3〜0〜+3。
 * 境目ちょうどは内側。平年を名指しして言う物差し（季節の札）で、この段には「ふつう」の名前を付けない（「ふつう」は shared/usual.ts だけ、12/20 渡辺さん）。
 */
export function normalStep(gap: number, p: Spread): -3 | -2 | -1 | 0 | 1 | 2 | 3 {
  const a = Math.abs(gap);
  const lv = a <= p[0] ? 0 : a <= p[1] ? 1 : a <= p[2] ? 2 : 3;
  return (gap < 0 ? -lv : lv) as -3 | -2 | -1 | 0 | 1 | 2 | 3;
}

/** 範囲の日の統計値（平均・中央値・真ん中の半分（四分位）・母標準偏差・いちばん高い／低い）。2日に満たなければ足りない。 */
export const standingStats = defineOp({
  id: "standing.stats",
  version: 2,
  stage: 1,
  label: "範囲の統計値",
  unit: "℃",
  grain: "1d",
  needs: ["day.max", "day.min", "day.temp"],
  time: ["max", "min", "mean"],
  params: { minN: { value: 2, unit: "日", basis: "DS-11（1日では散らばりが無い）", min: 1, int: true } },
  enough: (pts, p) => (pts.length >= p.minN ? null : { have: pts.length, need: p.minN, of: "日" }),
  compute: (pts) => {
    const s = statsOf(pts.map((x) => r1(x.v)))!;
    return { ...s };
  },
});

/**
 * 範囲の最後の日（見ている日）の順位：高い方から・低い方から・同じ値の日の数。最後の日が使えなければ足りない。
 * @3（12/7 M1a 限定の確認 6章）：最後の日が欠測・資料不足などで使えないとき、前の日へ下がらず「足りない」にする
 * （@2 は「最後の日が使えなければ」の説明と違い、使える最後の点の順位を返していた）。欠測の扱いの変更なので版を上げた。
 * 画面（src/ui/tempStanding.ts）は ranksOf を直に使う（予報の値を過去の日々の中に置く順位）。そちらは変えない。
 */
export const standingRank = defineOp({
  id: "standing.rank",
  version: 3,
  stage: 1,
  label: "範囲の中の順位",
  unit: "位",
  grain: "1d",
  needs: ["day.max", "day.min", "day.temp", "day.sun"],
  time: ["max", "min", "mean", "sum"],
  params: {},
  // 最後の日（系列の最後の点）が、使える点の中に無ければ足りない（前の日へ下がらない）
  enough: (pts, _p, s) => {
    const last = s.points[s.points.length - 1]?.t;
    return last != null && pts.some((x) => x.t === last) ? null : { have: 0, need: 1, of: "最後の日" };
  },
  compute: (pts, _p, s) => {
    const last = s.points[s.points.length - 1]!.t;
    const self = pts.find((x) => x.t === last)!;
    const vs = pts.map((x) => r1(x.v));
    return { t: self.t, v: r1(self.v), n: vs.length, ...ranksOf(vs, r1(self.v)) };
  },
});
