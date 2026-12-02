// 降り方の型（外部レビュー 12/1 ER-08：パターン解析の縦断実証）。同じ 12mm でも、一時に集中・長く続く・切れ切れ・強まっていく、で意味が違う。
// 系列は続いた時刻の1時間降水量（hour.rain、grain 1h、古い順）。合計だけでなく、降った時間・まとまりの数・いちばん長い続き・
// ピーク・3時間のいちばん多い量と集中の度合い・強まり方を出し、型を1つに決める。画面はまだ使わない（段 2）。
//
// 型の決め方（上から順に、最初に当てはまるもの）：
//   none          合計が wet に届かない
//   intermittent  断続：まとまりが 2 つ以上（gap 時間以上の降らない時刻で分かれる）
//   burst         一時集中：3時間のいちばん多い量が、合計の burst 以上
//   intensifying  強まり：降り始めから降り終わりまでを前後に分け、(後 − 前)/合計 が build 以上
//   steady        持続：そのほか
// 値の無い時刻は、降った・降らないのどちらにも数えない（続きはそこで切れる。まとまりを分ける降らない時刻にも入れない）。
// 数（gap・burst・build）は仮。高知の観測で確かめる（ER-08 のあと）。wet は気象庁の降水量のいちばん小さい単位。
// 版 2（12/2 第2回）：計算は同じ。結果の形（Finding.var、R2-01）とパラメータの範囲（R2-11）で上げた。特徴量と型の分け直しは段階3。
import { defineOp, type Point } from "../op";
import type { Series } from "../types";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** 系列の並びの位置ごとの値（使えない時刻は null）。 */
function byPosition(pts: readonly Point[], s: Series): (number | null)[] {
  const at = new Map(pts.map((p) => [p.t, p.v]));
  return s.points.map((x) => at.get(x.t) ?? null);
}

export type RainShape = "none" | "intermittent" | "burst" | "intensifying" | "steady";

export function rainShape(xs: readonly (number | null)[], p: { wet: number; gap: number; burst: number; build: number }) {
  const total = xs.reduce<number>((a, v) => a + (v ?? 0), 0);
  const isWet = (v: number | null) => v !== null && v >= p.wet;
  // まとまり：降った時刻どうしの間の、降らない（値のある）時刻が gap 以上なら分ける。
  let events = 0;
  let dry = Infinity;
  for (const v of xs) {
    if (isWet(v)) {
      if (dry >= p.gap) events += 1;
      dry = 0;
    } else if (v !== null) dry += 1;
  }
  let longest = 0;
  let run = 0;
  for (const v of xs) {
    run = isWet(v) ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let peak = 0;
  let peakAt = -1;
  xs.forEach((v, i) => {
    if (v !== null && v > peak) (peak = v), (peakAt = i);
  });
  let peak3 = 0;
  for (let i = 0; i + 3 <= xs.length; i++) peak3 = Math.max(peak3, (xs[i] ?? 0) + (xs[i + 1] ?? 0) + (xs[i + 2] ?? 0));
  if (xs.length < 3) peak3 = total;
  const wetAt = xs.map((v, i) => (isWet(v) ? i : -1)).filter((i) => i >= 0);
  const first = wetAt[0] ?? 0;
  const last = wetAt[wetAt.length - 1] ?? -1;
  const span = last - first + 1;
  const half = Math.floor(span / 2);
  const sum = (a: number, b: number) => xs.slice(a, b).reduce<number>((t, v) => t + (v ?? 0), 0);
  const early = sum(first, first + half);
  const late = sum(last + 1 - half, last + 1);
  const mid = Math.floor(xs.length / 2);
  const concentration = total > 0 ? peak3 / total : 0;
  const build = total > 0 ? (late - early) / total : 0;
  const shape: RainShape = total < p.wet ? "none" : events >= 2 ? "intermittent" : concentration >= p.burst ? "burst" : build >= p.build ? "intensifying" : "steady";
  return {
    shape,
    total: r1(total),
    wetHours: wetAt.length,
    events,
    longest,
    peak: r1(peak),
    peakAt,
    peak3: r1(peak3),
    concentration: r2(concentration),
    build: r2(build),
    /** 窓の後ろ半分 − 前半分（mm）：窓の中で雨が増えたか（複合の Finding が使う）。 */
    rise: r1(sum(xs.length - mid, xs.length) - sum(0, mid)),
  };
}

export const rainPattern = defineOp({
  id: "rain.pattern",
  version: 2,
  stage: 2,
  label: "降り方の型（合計・続き・まとまり・集中・強まり）",
  unit: "mm",
  grain: "1h",
  needs: ["hour.rain"],
  time: ["sum"],
  params: {
    expected: { value: 24, unit: "時間", basis: "窓の長さ（ER-08 の実証は1日）", min: 1, int: true },
    cover: { value: 0.9, unit: "割合", basis: "値のある時刻の割合の下限（仮：1日で 2 時間まで欠けてよい）", min: 0, max: 1 },
    wet: { value: 0.5, unit: "mm", basis: "気象庁の降水量のいちばん小さい単位（0.5mm）", min: 0 },
    gap: { value: 3, unit: "時間", basis: "まとまりを分ける、降らない時刻の数（仮。高知の観測で確かめる）", min: 1, int: true },
    burst: { value: 0.7, unit: "割合", basis: "3時間に合計のこの割合以上なら一時集中（仮）", min: 0, max: 1 },
    build: { value: 0.4, unit: "割合", basis: "(後半 − 前半)/合計 がこれ以上なら強まり（仮）", min: -1, max: 1 },
  },
  enough: (pts, p) => {
    const need = Math.ceil(p.expected * p.cover);
    return pts.length >= need ? null : { have: pts.length, need, of: "時間" };
  },
  compute: (pts, p, s) => {
    const xs = byPosition(pts, s);
    const r = rainShape(xs, p);
    return { ...r, peakAt: r.peakAt >= 0 ? s.points[r.peakAt].t : "" };
  },
});
