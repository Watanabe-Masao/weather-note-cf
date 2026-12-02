// 時刻ごとの平均・中央値（「手前の平均」の12時の比べなど、src/hourAverage.ts）を WPE の演算として登録する（Phase 1 の2つ目の使い道、Q30）。
// 系列は「ある時刻の、何日分かの値」（grain 1h、t はその日）。日数の半分（少なくとも2日）に値が無ければ足りない。
// 打ち切り（視程の 20km 止め）は区間として持つ（版 2、12/1 外部レビュー ER-03・ER-04）：
//   中央値・平均とも、下の端と上の端を出す（shared/wpe/censored.ts）。一致すれば v（確定）、しなければ lo・hi（片方だけなら「以上」「以下」）。
//   主張には平らな形で入れる（lo・loClosed・hi・hiClosed、censored.ts の toClaim）。
//   版 1 は打ち切りの値をふつうの数として中央値に入れていた（5・10・20以上・20以上 → 15。正しくは「15以上」）。
//   版 3（12/2 第2回 R2-03）：端に「含むか」を持たせ（{ v, closed }）、打ち切りの向きを4つに（以上・より上・以下・未満）。
//   変数の物理的な範囲（湿度 0〜100・視程 0 以上 …）で端を切る。版 2 は「未満」を「以下」として閉じた端にしていた。
//   版 4（12/2 第3回 R3-01）：同じ数の開いた端・閉じた端の並べ方を、下の端と上の端で逆に。結果に区間の状態（state）を持つ。
// 円周量（風向）は受け付けない（ER-02、R2-02 で値の性質の軸に）。
import { intervalMean, intervalMedian, toClaim } from "../censored";
import { defineOp, rangeOf } from "../op";
import { REF_SAME_HOUR } from "../reference";

// 足りる日数の条件は、基準の定義（ref.sameHourBefore の perHour：窓の半分以上かつ2日以上）から読む（V15-2-03）。
const { minShare, minCount } = REF_SAME_HOUR.perHour!;
const needOf = (expected: number) => Math.max(minCount, Math.ceil(expected * minShare));
const EXPECTED = { expected: { value: 7, unit: "日", basis: "手前の平均の窓（1週・2週・1か月、src/hourAverage.ts）", min: 1, max: 366, int: true } };

export const hourMean = defineOp({
  id: "hour.mean",
  version: 4,
  stage: 1,
  label: "時刻ごとの平均（何日分か）",
  unit: "（系列の単位）",
  grain: "1h",
  needs: ["hour.*"],
  time: ["instant", "sum", "mean", "max", "min"],
  censored: "interval",
  params: EXPECTED,
  enough: (pts, p) => (pts.length >= needOf(p.expected) ? null : { have: pts.length, need: needOf(p.expected), of: "日" }),
  compute: (pts, _p, s) => {
    const { uncensored, ...x } = intervalMean(pts, rangeOf(s));
    return { ...toClaim(x), ...(uncensored != null ? { uncensored } : {}), n: pts.length, censored: pts.filter((x) => x.bound).length };
  },
});

export const hourMedian = defineOp({
  id: "hour.median",
  version: 4,
  stage: 1,
  label: "時刻ごとの中央値（何日分か）",
  unit: "（系列の単位）",
  grain: "1h",
  needs: ["hour.*"],
  time: ["instant", "sum", "mean", "max", "min"],
  censored: "interval",
  params: EXPECTED,
  enough: (pts, p) => (pts.length >= needOf(p.expected) ? null : { have: pts.length, need: needOf(p.expected), of: "日" }),
  compute: (pts, _p, s) => ({ ...toClaim(intervalMedian(pts, rangeOf(s))), n: pts.length, censored: pts.filter((x) => x.bound).length }),
});
