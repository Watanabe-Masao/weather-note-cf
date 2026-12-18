// ものさしと曲線の計算（d3-scale・d3-shape、2026-12-19 渡辺さん「基本として使う」）。描くのは自前の SVG のまま：
// ここは「値 → 画面の位置」と「点 → 線の形」だけを受け持つ（線・塗り・網かけの決まりは lineLook / barLook のまま）。
import { scaleLinear } from "d3-scale";
import { curveMonotoneX, line } from "d3-shape";
import type { FigureScale } from "./figures";

/** きりのいい両端のものさしと、その目盛り（count はおよその本数）。値の範囲を決めるのは呼ぶ側。 */
export function niceScale(lo: number, hi: number, count = 4): { scale: FigureScale; ticks: number[] } {
  const s = scaleLinear().domain([lo, hi]).nice(count);
  const [a, b] = s.domain();
  return { scale: { lo: a, hi: b }, ticks: s.ticks(count) };
}

/**
 * 点をつなぐ線の形（SVG の d）。値と値の間は、行き過ぎない滑らかな曲線（単調：点より上にも下にも膨らまない＝無い山や谷を作らない）。
 * smooth=false は折れ線。
 */
export function linePath(points: { x: number; y: number }[], smooth = true): string {
  const gen = line<{ x: number; y: number }>()
    .x((p) => p.x)
    .y((p) => p.y);
  return (smooth ? gen.curve(curveMonotoneX) : gen)(points) ?? "";
}
