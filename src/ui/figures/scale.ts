// ものさしと曲線の計算（d3-scale・d3-shape、2026-12-19 渡辺さん「基本として使う」）。描くのは自前の SVG のまま：
// ここは「値 → 画面の位置」と「点 → 線の形」だけを受け持つ（線・塗り・網かけの決まりは lineLook / barLook のまま）。
import { nice, ticks } from "d3-array";
import { curveMonotoneX, line } from "d3-shape";
import type { FigureScale } from "./figures";

/** きりのいい両端のものさしと、その目盛り（count は端をそろえる細かさ、marks は数を書く目盛りのおよその本数）。値の範囲を決めるのは呼ぶ側。 */
export function niceScale(lo: number, hi: number, count = 4, marks = count): { scale: FigureScale; ticks: number[] } {
  // d3-scale の .nice()・.ticks() と同じ計算（d3-array）。scaleLinear を呼ぶと色・時刻・書式の部品まで最初の JS に入るので、ここでは使わない。
  const [a, b] = nice(lo, hi, count);
  return { scale: { lo: a, hi: b }, ticks: ticks(a, b, marks) };
}

/** 点の目盛りの端（axisOf）から作るものさし（12/19 渡辺さん「物差しを入れて欲しい」）：端をきりのいい数にそろえ、途中の目盛りも数で書く。 */
export const ruled = (s: FigureScale | null, count: number, marks = count) => (s ? niceScale(s.lo, s.hi, count, marks) : null);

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

/**
 * 帯の濃さの段（見せ方の刻み。気象の判定ではない）：0〜top を steps 等分して 1..steps、0 以下は 0（地の色）、top 以上はいちばん濃い段。
 * 値が無ければ null。top と段の数は呼ぶ側が渡し、図の下に端の数を書く。
 */
export function stepOf(v: number | null, top: number, steps = 5): number | null {
  if (v == null) return null;
  if (v <= 0) return 0;
  // 段の下の端（top × i / steps）をいくつ越えたかを数える（丸めの計算はしない）。
  return Array.from({ length: steps }, (_, i) => (top * i) / steps).filter((edge) => v >= edge).length;
}

/**
 * 横線のすぐ下に書く字の、真ん中の場所。ふだんは印（at）の真下で、図の左右の端（x0・right）に止める。線が最後に横線の下へ出るとき
 * （fall：下がり始める所の x と、いちばん下の点の y）は、線と点に重ならないように、その左に寄せる。左に入りきらなければ、点の下に置く。
 */
export function underLineAt({ width, under, x0, right, at, y, fall }: { width: number; under: number; x0: number; right: number; at: number; y: number; fall: { x: number; y: number } | null }): { x: number; y: number } {
  const half = width / 2;
  const fits = fall == null || fall.x - x0 >= width;
  const end = fall != null && fits ? fall.x : right;
  return { x: Math.max(x0 + half, Math.min(at, end - half)), y: (fits ? y : fall.y) + under };
}
