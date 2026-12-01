// 時刻ごとの平均・中央値（「手前の平均」の12時の比べなど、src/hourAverage.ts）を WPE の演算として登録する（Phase 1 の2つ目の使い道、Q30）。
// 系列は「ある時刻の、何日分かの値」（grain 1h、t はその日）。日数の半分（少なくとも2日）に値が無ければ足りない。
// 打ち切り（視程の 20km 止め）は区間として持つ（版 2、12/1 外部レビュー ER-03・ER-04）：
//   中央値・平均とも、下の端と上の端を出す（shared/wpe/censored.ts）。一致すれば v（確定）、しなければ lo・hi（片方だけなら「以上」「以下」）。
//   版 1 は打ち切りの値をふつうの数として中央値に入れていた（5・10・20以上・20以上 → 15。正しくは「15以上」）。
// 円周量（風向）は受け付けない（ER-02）。
import { intervalMean, intervalMedian } from "../censored";
import { defineOp } from "../op";

const needOf = (expected: number) => Math.max(2, Math.ceil(expected / 2));
const EXPECTED = { expected: { value: 7, unit: "日", basis: "手前の平均の窓（1週・2週・1か月、src/hourAverage.ts）" } };

export const hourMean = defineOp({
  id: "hour.mean",
  version: 2,
  stage: 1,
  label: "時刻ごとの平均（何日分か）",
  unit: "（系列の単位）",
  grain: "1h",
  needs: ["hour.*"],
  kinds: ["instant", "sum", "mean", "max", "min"],
  censored: "interval",
  params: EXPECTED,
  enough: (pts, p) => (pts.length >= needOf(p.expected) ? null : { have: pts.length, need: needOf(p.expected), of: "日" }),
  compute: (pts) => ({ ...intervalMean(pts), n: pts.length, censored: pts.filter((x) => x.bound).length }),
});

export const hourMedian = defineOp({
  id: "hour.median",
  version: 2,
  stage: 1,
  label: "時刻ごとの中央値（何日分か）",
  unit: "（系列の単位）",
  grain: "1h",
  needs: ["hour.*"],
  kinds: ["instant", "sum", "mean", "max", "min"],
  censored: "interval",
  params: EXPECTED,
  enough: (pts, p) => (pts.length >= needOf(p.expected) ? null : { have: pts.length, need: needOf(p.expected), of: "日" }),
  compute: (pts) => ({ ...intervalMedian(pts), n: pts.length, censored: pts.filter((x) => x.bound).length }),
});
