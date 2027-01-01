// 日別の図の印：途切れない線の区切り（runsOf）・寒暖差の帯（Spread）・幅の棒（RangeBars）。
import { barLook, DATA, lineLook, SHAPE } from "../../design/tokens";

/** Data colours from the design tokens. */
export const COLORS = DATA;

export interface Point {
  x: number;
  v: number | null;
  forecast: boolean;
}

/** The band between the first two series of the target days (max and min): its height is the spread. */
export function Spread({ top, low, yOf }: { top: Point[]; low: Point[]; yOf: (v: number) => number }) {
  const runs: Point[][][] = [];
  let run: Point[][] = [];
  top.forEach((p, i) => {
    const q = low[i];
    if (p.v == null || q.v == null) {
      if (run.length) runs.push(run);
      run = [];
    } else run.push([p, q]);
  });
  if (run.length) runs.push(run);
  return (
    <>
      {runs
        .filter((r) => r.length > 1)
        .map((r, k) => (
          <polygon
            key={k}
            className="chart-spread-band"
            points={[...r.map(([p]) => `${p.x},${yOf(p.v!)}`), ...[...r].reverse().map(([, q]) => `${q.x},${yOf(q.v!)}`)].join(" ")}
          />
        ))}
    </>
  );
}

/** Unbroken runs of a line's points (a missing day breaks the line; it is never bridged). */
export function runsOf(points: Point[]): Point[][] {
  const runs: Point[][] = [];
  let run: Point[] = [];
  for (const p of points) {
    if (p.v == null) {
      if (run.length) runs.push(run);
      run = [];
    } else run.push(p);
  }
  if (run.length) runs.push(run);
  // A lone day has no line, only its dot.
  return runs.filter((r) => r.length > 1);
}

/** Width of a 幅 bar: a share of a day, at most SHAPE.range.maxWidth. */
export const rangeWidth = (step: number, lined = false) => (lined ? step * SHAPE.range.lined : Math.min(SHAPE.range.maxWidth, step * SHAPE.range.share));

/**
 * 幅: each day's 最高〜最低 as one rounded bar — the target filled from the 最高 colour down to the
 * 最低 colour, the comparison day outlined beside it — with the target's 平均 as a short white mark.
 * Which day by fill / outline, what by colour (tokens.ts); the round ends lie inside the bar.
 */
export function RangeBars({
  id,
  colors,
  width: bw,
  yOf,
  target,
  compare,
}: {
  id: string;
  /** Top and bottom colours (気温: 最高の色から最低の色へ; 視程: one colour). */
  colors: [string, string];
  width: number;
  yOf: (v: number) => number;
  target: { max: Point[]; min: Point[]; mean: Point[] | null };
  /** 並べるでは無い（対象日は横に通す帯。棒は列の真ん中に）。 */
  compare: { max: Point[]; min: Point[] } | null;
}) {
  const R = SHAPE.range;
  const capsule = (x: number, hi: number, lo: number) => {
    const y = yOf(hi);
    return { x: x - bw / 2, y, width: bw, height: Math.max(bw, yOf(lo) - y), rx: bw / 2 };
  };
  const meanLook = lineLook("target", COLORS.mean, { kind: "reference" });
  return (
    <g className="range-bars">
      <defs>
        <linearGradient id={`range-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={colors[0]} />
          <stop offset="1" stopColor={colors[1]} />
        </linearGradient>
      </defs>
      {target.max.map((p, i) => {
        const tMax = p.v;
        const tMin = target.min[i].v;
        const cMax = compare?.max[i].v;
        const cMin = compare?.min[i].v;
        // The target left of the day's centre, the comparison right (as the amount bars).
        const xT = compare ? p.x - bw * SHAPE.range.offset : p.x;
        const xC = p.x + bw * SHAPE.range.offset;
        const mean = target.mean?.[i].v ?? null;
        const c = barLook("compare", colors[0]);
        return (
          <g key={i}>
            {cMax != null && cMin != null && <rect {...capsule(xC, cMax, cMin)} fill="none" stroke={`url(#range-${id})`} strokeWidth={R.compareStroke} opacity={c.opacity} />}
            {tMax != null && tMin != null && <rect {...capsule(xT, tMax, tMin)} fill={`url(#range-${id})`} />}
            {mean != null && tMax != null && tMin != null && (
              <line
                x1={xT - bw / 2 - R.meanOverhang}
                x2={xT + bw / 2 + R.meanOverhang}
                y1={yOf(mean)}
                y2={yOf(mean)}
                stroke={meanLook.stroke}
                strokeWidth={R.meanWidth}
                strokeLinecap="round"
              />
            )}
          </g>
        );
      })}
    </g>
  );
}
