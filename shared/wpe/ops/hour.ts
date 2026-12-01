// 時刻ごとの平均・中央値（「手前の平均」の12時の比べなど、src/hourAverage.ts）を WPE の演算として登録する（Phase 1 の2つ目の使い道、Q30）。
// 系列は「ある時刻の、何日分かの値」（grain 1h、t はその日）。日数の半分（少なくとも2日）に値が無ければ足りない。
// 中央値は視程のため（約20km で止まる値と霞んだ日：2026-11-22 渡辺さん承認）：打ち切りの値（bound）も数に入れる
// （中央値が 20 なら「20km 以上」のまま。打ち切りを外すと、晴れて見通しのよい日ほど抜けてしまう）。
import { defineOp } from "../op";

const needOf = (expected: number) => Math.max(2, Math.ceil(expected / 2));

export const hourMean = defineOp({
  id: "hour.mean",
  version: 1,
  stage: 1,
  label: "時刻ごとの平均（何日分か）",
  unit: "（系列の単位）",
  grain: "1h",
  needs: ["hourly"],
  params: { expected: { value: 7, unit: "日", basis: "手前の平均の窓（1週・2週・1か月、src/hourAverage.ts）" } },
  enough: (pts, p) => (pts.length >= needOf(p.expected) ? null : { have: pts.length, need: needOf(p.expected), of: "日" }),
  compute: (pts) => ({ v: pts.reduce((a, b) => a + b.v, 0) / pts.length, n: pts.length }),
});

export const hourMedian = defineOp({
  id: "hour.median",
  version: 1,
  stage: 1,
  label: "時刻ごとの中央値（何日分か）",
  unit: "（系列の単位）",
  grain: "1h",
  needs: ["hourly"],
  keepBound: true,
  params: { expected: { value: 7, unit: "日", basis: "手前の平均の窓（1週・2週・1か月、src/hourAverage.ts）" } },
  enough: (pts, p) => (pts.length >= needOf(p.expected) ? null : { have: pts.length, need: needOf(p.expected), of: "日" }),
  compute: (pts) => {
    const s = pts.map((x) => x.v).sort((a, b) => a - b);
    const m = s.length / 2;
    return { v: s.length % 2 ? s[Math.floor(m)] : (s[m - 1] + s[m]) / 2, n: s.length };
  },
});
