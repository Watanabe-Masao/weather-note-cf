// 主張の部品：最近 5 年のこの時季の日の中で、何番目か（12/26 渡辺さん「順位で並べる」「グラフと表を添えましょう」）。
// 幅の型（./rainRange.ts・./seasonSpread.ts）が、同じ日数の中の順位と、表・図の元になる日付つきの並びを持つために使う。画面にはつながない。
// 決まり：
//   - 相手は幅の表と同じ日（同じ期間・同じ前後の日数）。日数が食い違わないことは test/data/recent-rank.test.ts が見る。
//   - 数える日数と並びには、この日を入れる（./sameSeason.ts と同じ）。同じ値は同じ順位で、日数を返す。
//   - 季節としては 5 回分しか無い。1 つの年に続いた日が並ぶことがあるので、表には日付を出す。
import { addDays } from "../dates";
import { RECENT_DAYS } from "../recentDays";
import type { SpreadItem } from "../seasonSpread";
import { mdIndex, ranksOf } from "../wpe/ops/standing";

/** 何番目と言う線・表に出す線（これより下は言わない）。 */
export const RANK_TOP = 10;
export type DayValue = readonly [date: string, v: number];
export interface RankList {
  /** 数えた日（この日を含む）。 */
  n: number;
  high: number;
  low: number;
  /** この日のほかに、同じ値の日の数。 */
  same: number;
  /** 大きい方・小さい方から RANK_TOP 番目までの日を全部（この日を含む。同じ値は同じ順位で、日付の順。並ぶ日があれば RANK_TOP 日より多い）。 */
  top: { high: readonly DayValue[]; low: readonly DayValue[] };
}
export interface RecentRank extends RankList {
  /** 図の元：相手の日の全部（この日は含まない。日付の順）。 */
  days: readonly DayValue[];
}

/** 値の並びから、上位・下位の日付つきの並びを作る。日数で切ると、同じ値で RANK_TOP 番目に並ぶ日（いちばん新しいこの日）が落ちるので、順位で切る。 */
export function topOf(days: readonly DayValue[]): RankList["top"] {
  const by = (sign: 1 | -1) => {
    const all = [...days].sort((a, b) => sign * (a[1] - b[1]) || (a[0] < b[0] ? -1 : 1));
    const last = all[RANK_TOP - 1];
    return last ? all.filter(([, v]) => sign * (v - last[1]) <= 0) : all;
  };
  return { high: by(-1), low: by(1) };
}

/** v は 0.1 に丸めた値。half は同じ月日の前後の日数。keep に合う日だけを相手にする（雨の日だけ、など）。 */
export function recentRankOf(x: { station: string; date: string; item: SpreadItem | "rain"; v: number; half: number; keep?: (v: number) => boolean }): RecentRank | null {
  const t = RECENT_DAYS.find((r) => r.station === x.station);
  if (!t || x.date <= t.to) return null;
  const at = mdIndex(x.date.slice(5));
  const days = t.v[x.item].flatMap((v, i): DayValue[] => {
    const date = addDays(t.from, i);
    const gap = Math.abs(mdIndex(date.slice(5)) - at);
    return v !== null && Math.min(gap, 366 - gap) <= x.half && (x.keep?.(v) ?? true) ? [[date, v]] : [];
  });
  return { n: days.length + 1, ...ranksOf(days.map(([, v]) => v), x.v), top: topOf([...days, [x.date, x.v]]), days };
}
