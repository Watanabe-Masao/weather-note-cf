// 窓の始めと終わりの差（外部レビュー 12/1 ER-08：複合の Finding の材料）。続いた時刻の系列（grain 1h、古い順）で、
// 始めの k 時間の平均と、終わりの k 時間の平均の差を出す（気温が下がった・湿度が上がった）。画面はまだ使わない（段 2）。
// 差は表示の桁どうしの差（DS-08）。両端とも、k 時間のうち半分（少なくとも1つ）に値が無ければ足りない。打ち切りの値（視程）は受け付けない（材料に入れていない）。
// 版 2（12/2 第2回）：計算は同じ。結果の形（Finding.var、R2-01）とパラメータの範囲（R2-11）で上げた。
// 版 3（12/2 第2回 段階3）：続いた時刻の系列だけを受け付ける（axis: time）。受け付ける入力が変わったので上げた。
import { defineOp, type Point } from "../op";
import type { Series } from "../types";

const r1 = (v: number) => Math.round(v * 10) / 10;

/** 始めの k 個と終わりの k 個の位置にある、使える値。 */
function ends(pts: readonly Point[], s: Series, k: number): { head: number[]; tail: number[] } {
  const at = new Map(pts.map((p) => [p.t, p.v]));
  const pick = (ts: { t: string }[]) => ts.map((x) => at.get(x.t)).filter((v): v is number => v !== undefined);
  return { head: pick(s.points.slice(0, k)), tail: pick(s.points.slice(Math.max(0, s.points.length - k))) };
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export const hourChange = defineOp({
  id: "hour.change",
  version: 3,
  stage: 2,
  label: "窓の始めと終わりの差",
  unit: "（系列の単位）",
  grain: "1h",
  axis: "time",
  needs: ["hour.temp", "hour.humidity", "hour.pressure"],
  time: ["instant"],
  params: { k: { value: 3, unit: "時間", basis: "両端の平均をとる時間（仮：1時間の揺れをならす）", min: 1, int: true } },
  enough: (pts, p, s) => {
    const { head, tail } = ends(pts, s, p.k);
    const need = Math.max(1, Math.ceil(p.k / 2));
    const have = Math.min(head.length, tail.length);
    return have >= need ? null : { have, need, of: "時間（両端）" };
  },
  compute: (pts, p, s) => {
    const { head, tail } = ends(pts, s, p.k);
    const a = mean(head);
    const b = mean(tail);
    return { first: r1(a), last: r1(b), delta: r1(r1(b) - r1(a)), nFirst: head.length, nLast: tail.length };
  },
});
