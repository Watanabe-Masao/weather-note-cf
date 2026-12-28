// ものさしと曲線の計算（d3-scale・d3-shape、2026-12-19 渡辺さん「基本として使う」）。描くのは自前の SVG のまま：
// ここは「値 → 画面の位置」と「点 → 線の形」だけを受け持つ（線・塗り・網かけの決まりは lineLook / barLook のまま）。
import { nice, ticks } from "d3-array";
import { curveMonotoneX, line } from "d3-shape";
import { FIGURE } from "../../design/figure";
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

/** linePath の滑らかな曲線が通る点（字の置き場を探すとき、点の間を直線で結ばず、描く線そのものを避けるため）。値と値の間を CURVE_CUTS に分ける。 */
const CURVE_CUTS = 8;
export function curvePoints(points: Spot[]): Spot[] {
  const out: Spot[] = [];
  const put = (x: number, y: number) => void out.push({ x, y });
  const bend = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => {
    const from = out[out.length - 1]!;
    for (let k = 1; k <= CURVE_CUTS; k++) {
      const [t, u] = [k / CURVE_CUTS, 1 - k / CURVE_CUTS];
      const mix = (a: number, b: number, c: number, d: number) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
      put(mix(from.x, x1, x2, x3), mix(from.y, y1, y2, y3));
    }
  };
  line<Spot>().x((p) => p.x).y((p) => p.y).curve(curveMonotoneX).context({ moveTo: put, lineTo: put, bezierCurveTo: bend, closePath: () => {} } as unknown as CanvasRenderingContext2D)(points);
  return out;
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

type Spot = { x: number; y: number };
export type Box = { l: number; r: number; t: number; b: number };
const NUMBER = FIGURE.curveNum;
const SIDES = ["middle", "start", "end"] as const;

/** 線分が箱の中を通るか（箱の左右の間だけを見て、その間の高さの幅が箱に届くか）。 */
function through(a: Spot, b: Spot, box: Box): boolean {
  const [p, q] = a.x <= b.x ? [a, b] : [b, a];
  const [l, r] = [Math.max(p.x, box.l), Math.min(q.x, box.r)];
  if (l > r) return false;
  const yAt = (x: number) => (q.x === p.x ? null : p.y + ((q.y - p.y) * (x - p.x)) / (q.x - p.x));
  const [u, v] = [yAt(l) ?? p.y, yAt(r) ?? q.y];
  return Math.min(u, v) < box.b && Math.max(u, v) > box.t;
}

/**
 * 点の数の字を、線とほかの数に重ならない所に置く。ふだんは点の真上（low の点は真下）。重なるときだけ、横へ寄せる → 点の反対側（上なら下）→ その横、の順に
 * 空いている所を探す。どこも空いていなければ、重なりのいちばん少ない所。lines は図の線（折れ線の点。滑らかな曲線で描く図は curvePoints で渡す）、half は字の幅の半分。moved は、反対側へ移したか。
 */
export function numbersAt(points: readonly (Spot & { half?: number; low?: boolean })[], lines: readonly (readonly Spot[])[], within: { x0: number; x1: number }): (Spot & { anchor: (typeof SIDES)[number]; moved: boolean })[] {
  const taken: Box[] = [];
  return points.map((p) => {
    const half = p.half ?? NUMBER.half;
    const tries = [!p.low, !!p.low].flatMap((up, k) =>
      SIDES.map((anchor) => {
        const x = p.x + (anchor === "start" ? NUMBER.aside : anchor === "end" ? -NUMBER.aside : 0);
        const y = p.y + (up ? -NUMBER.above : NUMBER.below);
        const l = anchor === "start" ? x : anchor === "end" ? x - half * 2 : x - half;
        const box = { l, r: l + half * 2, t: y - NUMBER.tall - NUMBER.gap, b: y + NUMBER.gap };
        const hits = lines.filter((line) => line.some((q, i) => i > 0 && through(line[i - 1]!, q, box))).length;
        const covers = taken.filter((o) => o.l < box.r && box.l < o.r && o.t < box.b && box.t < o.b).length;
        const outside = box.l < within.x0 || box.r > within.x1;
        return { x, y, anchor, moved: k === 1, box, bad: hits + covers + (outside ? 1 : 0) };
      }),
    );
    const { box, bad: _, ...best } = tries.reduce((a, b) => (b.bad < a.bad ? b : a));
    taken.push(box);
    return best;
  });
}

const WORD = FIGURE.wordAt;
/** 小さな字（11px）1 行が占める場所。x は字の左の端、y は字の下端。 */
export const wordBox = (left: number, width: number, y: number): Box => ({ l: left, r: left + width, t: y - WORD.tall, b: y + WORD.gap });

/**
 * 点に付ける言葉（「予報 15時 18℃」など、数より長い字）の置き場所。字は図の外に出さず、ほかの字に重ねない。その中で、線をまたがず、点に近い所を選ぶ：
 * 点の上（low の点は下）から、横へ寄せる → 1 段ずつ離す → 反対側、の順。返すのは字の真ん中の x と下端の y。words は先に置いてある字の場所。off は、点が大きいとき（この日の点）に、上でも下でも余分に離す分。
 * 数だけの短い字で、点のすぐ横に置く物は numbersAt。
 */
export function wordsAt(points: readonly (Spot & { width: number; low?: boolean; off?: number })[], lines: readonly (readonly Spot[])[], words: readonly Box[], within: { x0: number; x1: number; y0: number; y1: number }): Spot[] {
  const taken: Box[] = [...words];
  return points.map((p) => {
    const tries = [!p.low, !!p.low].flatMap((up, side) =>
      WORD.steps.flatMap((step, far) =>
        [0, 1, -1, 2, -2].map((aside, turn) => {
          const x = midWithin(p.x + (aside * p.width) / 2, p.width, within.x0, within.x1);
          const y = p.y + (up ? -WORD.above - step - (p.off ?? 0) : WORD.below + step + (p.off ?? 0));
          const box = wordBox(x - p.width / 2, p.width, y);
          const covers = taken.filter((o) => o.l < box.r && box.l < o.r && o.t < box.b && box.t < o.b).length + (box.t < within.y0 || box.b > within.y1 ? 1 : 0);
          const hits = lines.filter((line) => line.some((q, i) => i > 0 && through(line[i - 1]!, q, box))).length;
          return { x, y, box, bad: covers * 1000 + hits * 100 + far * 10 + side * 5 + turn };
        }),
      ),
    );
    const { x, y, box } = tries.reduce((a, b) => (b.bad < a.bad ? b : a));
    taken.push(box);
    return { x, y };
  });
}

/** 真ん中をそろえた字の真ん中の場所。字の端が x0・x1 の外に出るときだけ、中へ寄せる。 */
export const midWithin = (x: number, width: number, x0: number, x1: number) => Math.max(x0 + width / 2, Math.min(x, x1 - width / 2));

/** 同じ段に並ぶ 2 つの字（左・右）の真ん中の場所。近すぎるときだけ、間が gap になるまで左右へ同じだけ離す。図の端（x0・x1）では、離す分をもう片方が受け持つ。 */
export function pairAt(left: { x: number; width: number }, right: { x: number; width: number }, within: { x0: number; x1: number }, gap: number = FIGURE.tickText.gap): [number, number] {
  const need = (left.width + right.width) / 2 + gap;
  const push = Math.max(0, need - (right.x - left.x)) / 2;
  const a = midWithin(left.x - push, left.width, within.x0, within.x1);
  const b = midWithin(Math.max(right.x + push, a + need), right.width, within.x0, within.x1);
  return [push > 0 ? Math.min(a, b - need) : a, b];
}

/**
 * 横に並ぶ目盛りの字のうち、書く物（左から順）。両端はいつも書き、途中の字は、左の字と右端の字の両方から gap 以上離れるときだけ書く
 * （重ねるより、目盛りの線だけにする。真ん中の字を書かない midFits と同じ考え）。
 */
export function clearTexts(texts: readonly { x: number; anchor: "start" | "middle" | "end"; width: number }[], gap: number = FIGURE.tickText.gap): boolean[] {
  const spans = texts.map(({ x, anchor, width }) => {
    const l = anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
    return { l, r: l + width };
  });
  const last = spans.length - 1;
  let right = -Infinity;
  return spans.map((s, i) => {
    const ok = i === 0 || i === last || (s.l >= right + gap && s.r + gap <= spans[last]!.l);
    if (ok) right = s.r;
    return ok;
  });
}

/**
 * 縦の線（x、y0 から y1 まで）を、またぐ字の所だけ切った残り（上から順）。この日の線のように場所が値で決まる線は、字の側をよけられない日があるので、
 * 線を字の手前で止めて続きを下から描く。words は字の場所（wordBox）。
 */
export function lineAround(x: number, y0: number, y1: number, words: readonly Box[]): [number, number][] {
  const out: [number, number][] = [];
  let from = y0;
  for (const w of words.filter((o) => o.t < y1 && x > o.l - FIGURE.tickText.gap && x < o.r + FIGURE.tickText.gap).sort((a, b) => a.t - b.t)) {
    if (w.t > from) out.push([from, w.t]);
    from = Math.max(from, w.b);
  }
  if (from < y1) out.push([from, y1]);
  return out;
}
