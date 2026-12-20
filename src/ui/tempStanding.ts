// 気温の立ち位置（#646、12/1 渡辺さん）：この日の気温が、直近 N 日の中でどこにあるか。
// 順位・統計値（平均・中央値・ふつうの幅・標準偏差）を、表と同じ日の値から出す。新しい値は作らない。
// 決まり（docs/data-selection.md DS-11）：
//  - 範囲は「この日を含む直近 N 日」。ただし先の日（予報）は範囲に入れず、範囲は今日までで切る。
//  - 比べるのは表示の桁（小数1桁）に丸めた値。同じ値は同じ順位。
//  - 値の無い日は置かない（数を添える）。予報の日は順位・統計値に入れず、「予報の値なら」と添える。

// 計算の本体は WPE の演算に移した（shared/wpe/ops/standing.ts、Phase 1）。ここは言葉だけ。
import { normalStep, ranksOf, type Spread } from "../../shared/wpe/ops/standing";
export { mdIndex, r1, ranksOf, spreadAt, spreadRefAt, statsOf, type Spread, type Stats } from "../../shared/wpe/ops/standing";

export const NORMAL_STEPS = ["かなり低い", "低め", "やや低め", "ふつう", "やや高め", "高め", "かなり高い"] as const;

/** 平年との差を、時季の散らばりの境目で言う（段は shared/wpe/ops/standing.ts の normalStep）。 */
export const normalWord = (gap: number, p: Spread): (typeof NORMAL_STEPS)[number] => NORMAL_STEPS[3 + normalStep(gap, p)];

export type StandDay = { date: string; v: number; fc: boolean };

/** 近い側から言う：「いちばん高い」「高い方から3番目」「低い方から2番目」。 */
export function placeWord(values: number[], v: number): string {
  const { high, low } = ranksOf(values, v);
  if (high <= low) return high === 1 ? "いちばん高い" : `高い方から${high}番目`;
  return low === 1 ? "いちばん低い" : `低い方から${low}番目`;
}

/**
 * 前の日との差を、差の向きの側から言う（統計の面の「何番目」だけの言葉。12/20 渡辺さん「前の日からの変わり幅」）：
 * 下がった日は下がった方から、上がった日は上がった方から。差が 0 なら「前の日と同じ」。ds は範囲の日の差（同じ値は同じ順位）。
 */
export function changeWord(ds: number[], d: number): string {
  const { high, low } = ranksOf(ds, d);
  return changeWordAt(d, low, high);
}

/** 順位（下がった方から low 番目・上がった方から high 番目）が分かっているときの言い方（順位は WPE の演算 day.delta が数える）。 */
export function changeWordAt(d: number, low: number, high: number): string {
  if (d === 0) return "前の日と同じ";
  if (d < 0) return low === 1 ? "いちばん大きく下がった" : `下がった方から${low}番目`;
  return high === 1 ? "いちばん大きく上がった" : `上がった方から${high}番目`;
}

/** 平均からの離れを、標準偏差の何個ぶんかで言う。 */
export function spreadWord(z: number): string {
  const a = Math.abs(z);
  if (a < 0.5) return "ふつう";
  if (a < 1) return z > 0 ? "やや高め" : "やや低め";
  if (a < 2) return z > 0 ? "高め" : "低め";
  return z > 0 ? "かなり高い" : "かなり低い";
}
