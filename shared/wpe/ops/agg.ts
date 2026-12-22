// 期間の集計（WPE M6 Phase 7 P0c、集計の契約 設計 第3版 2-3・2-8、2026-12-09）：月・年・曜日・選んだ日々の、日の値からの平均・合計・日数。
// 研究は要らない（観測した数を正しく数える）。品質は試験（golden・わざと壊す）で確かめる。
// 既にある演算との境目（設計 2-8、12/9 渡辺さん「並べて境目を書く」）：気温の立ち位置の順位と統計値は standing.*（表示の桁に丸めてから）、
// 時刻ごとの手前の平均は hour.*。ここは丸めない（表示の桁は量の定義が決める）。
// 系列は日の系列（shared/wpe/series.ts の seriesOfDayRows：期間の日ごとに 1 点、行の無い日は欠測）。予定の日数は系列の点の数。
// 外すもの（op.ts の usable）：欠測・資料不足（DS-10）・品質の外。疑問値は使う（Q1、2026-12-03 案A のまま）。
import { allowedMissing, PERIOD_DAYS } from "../needed";
import { defineOp, type Point } from "../op";
import type { Series } from "../types";
import { varOf } from "../vars";

const DAYS = {
  maxMissingShare: { value: PERIOD_DAYS.maxMissingShare, unit: "割合", basis: "集計の契約 Q7（2026-12-09）：欠けてよいのは予定の日数の 10% まで", min: 0, max: 1 },
  minDays: { value: PERIOD_DAYS.minDays, unit: "日", basis: "集計の契約 Q7：出す下限は 2 日（立ち位置 DS-11 と同じ）", min: 1, int: true },
};
const counts = (pts: readonly Point[], s: Series) => ({ expected: s.points.length, used: pts.length, missing: s.points.length - pts.length });

/**
 * 期間の平均。欠けが無ければ平均。欠けがあれば、確かめた日からの推定（estimated）。欠けが予定の日数の割合を超えたら、
 * 値は出して over を 1 にする（札：「資料不足（N 日中 M 日）」。差・言葉・順位には使わない。Q7 B2）。下限の日数に満たなければ足りない。
 */
export const aggMean = defineOp({
  id: "agg.mean",
  version: 1,
  stage: 1,
  label: "期間の平均",
  unit: "（系列の単位）",
  grain: "1d",
  needs: ["day.temp", "day.max", "day.min"],
  time: ["mean", "max", "min"],
  params: DAYS,
  enough: (pts, p) => (pts.length >= p.minDays ? null : { have: pts.length, need: p.minDays, of: "日" }),
  compute: (pts, p, s) => {
    const c = counts(pts, s);
    const v = pts.reduce((a, x) => a + x.v, 0) / pts.length;
    const over = c.missing > allowedMissing(c.expected, p.maxMissingShare) ? 1 : 0;
    return { claim: { v, ...c, over }, ...(c.missing ? { estimated: ["v"] } : {}), __full: true };
  },
});

/**
 * 期間の合計。欠けが無ければ合計。欠けがあれば下限（lower：取れた日の分で、本当はこれ以上かもしれない）。
 * 下限にできるのは負にならない量だけ（変数の範囲の下の端が 0）。それ以外の量の合計は、この演算の材料にしない（needs で決める）。
 * 下限が 0 のときに「—」と言うのは見せ方の決まり（DS-10）で、演算は事実（v 0 と lower）を返す。
 */
export const aggSum = defineOp({
  id: "agg.sum",
  version: 1,
  stage: 1,
  label: "期間の合計",
  unit: "（系列の単位）",
  grain: "1d",
  needs: ["day.rain", "day.sun"],
  time: ["sum"],
  params: {},
  enough: (pts) => (pts.length >= 1 ? null : { have: 0, need: 1, of: "日" }),
  compute: (pts, _p, s) => {
    if (varOf(s.var)?.range?.min !== 0) throw new Error(`agg.sum：${s.var} は負にならない量ではない（下限にできない）`);
    const c = counts(pts, s);
    const v = pts.reduce((a, x) => a + x.v, 0);
    return { claim: { v, ...c }, ...(c.missing ? { lower: ["v"] } : {}), __full: true };
  },
});

/**
 * 数える日の線（agg.count@2）：below 0 は value 以上の日（気象庁の「以上」：雨の日・夏日・真夏日・晴れの日）、below 1 は value 未満の日
 * （「未満」：冬日）。数える演算と、組でそろえた差の入口（publicPeriod の数えた日）は、この 1 つで判定する。
 */
export const meetsLine = (v: number, p: { readonly value: number; readonly below: number }) => (p.below ? v < p.value : v >= p.value);

/**
 * 期間の中で、値が線を満たす日の数（雨の日 1 mm・真夏日 30℃・夏日 25℃・晴れの日 6 時間：事実の判定。線は呼ぶ側の上書きで、結果の params に残る）。
 * 線の向きは below（以上か未満か。shared/weatherThresholds.ts の cmp の ">=" と "<"）。@1 は「以上」しか数えられず、冬日（0℃ 未満）を
 * 画面が自前で数えていた（12/20 型×要素の表の 3 番目「数え・割合・最多」）。
 * 3 値（設計 2-5）：欠けた日は不明として数え（unknownDays）、成立の日数は下限（lower）。欠けが無ければ確定の数。
 */
export const aggCount = defineOp({
  id: "agg.count",
  version: 2,
  stage: 1,
  label: "線を満たす日の数",
  unit: "日",
  grain: "1d",
  needs: ["day.rain", "day.sun", "day.max", "day.min"],
  time: ["sum", "max", "min"],
  params: {
    value: { value: 1, unit: "（系列の単位）", basis: "既定は雨の日（日降水量 1 mm 以上、気象庁の用語）。真夏日 30・夏日 25・冬日 0 は呼ぶ側が渡す" },
    below: { value: 0, unit: "（0 か 1）", basis: "0＝value 以上の日・1＝value 未満の日（気象庁の「以上」「未満」）", min: 0, max: 1, int: true },
  },
  enough: () => null,
  compute: (pts, p, s) => {
    const c = counts(pts, s);
    const n = pts.filter((x) => meetsLine(x.v, p)).length;
    return { claim: { n, unknownDays: c.missing, expected: c.expected, used: c.used }, ...(c.missing ? { lower: ["n"] } : {}), __full: true };
  },
});
