// 日別のグラフの値の数（Chart.tsx から 12/25 に分けた）。
import { formatNumber } from "../../shared/numbers";
import { SHAPE } from "../design/tokens";
import { tickWidth } from "./figures/figures";

/**
 * The target day's values by its points (design-system.md 4.1): the high side above, the low side
 * below, a line alone above at a peak and below in a dip. A label that would leave the plot goes to
 * the other side, and one that would sit on another value (the same day's, or a neighbour's when the days stand closer than the digits are wide) steps past it. The halo is the face's colour, so a line through a label never cuts its digits.
 */
export function ValueLabels({
  items,
  yOf,
  top,
  bottom,
  tagAt,
}: {
  /** 「予報」の字を置く日：その日の数は、字の段まで上げない。 */
  tagAt: number;
  items: { key: string; side: "above" | "below" | "auto"; color: string; digits: number; points: { x: number; v: number | null }[]; dx?: number; floor?: (number | null)[] }[];
  yOf: (v: number) => number;
  top: number;
  bottom: number;
}) {
  const { above, below } = SHAPE.valueLabel;
  const high = below - above; // 数字の高さ
  const taken: { i: number; x: number; wide: number; base: number }[] = []; // もう置いた数の場所（base は下端）
  return (
    <g className="chart-values" aria-hidden>
      {items.flatMap(({ key, side, color, digits, points, dx = 0, floor }) =>
        points.map((p, i) => {
          if (p.v == null) return null;
          const y = yOf(p.v);
          let up = side === "above";
          if (side === "auto") {
            const near = [points[i - 1]?.v, points[i + 1]?.v].filter((v): v is number => v != null);
            up = !near.length || p.v >= near.reduce((a, b) => a + b, 0) / near.length;
          }
          const foot = floor?.[i] != null ? Math.max(y, floor[i]!) : y;
          let base = up ? y - above : foot + below;
          const roof = i === tagAt ? top + 12 : top; // 「予報」の字の段の下
          if (up && base - high < roof) base = Math.max(foot + below, roof + high);
          else if (!up && base > bottom - 1) base = y - above;
          const text = formatNumber(p.v, digits), x = p.x + dx, wide = tickWidth(text);
          // 同じ日の数と、幅が足りずに横が重なる隣の日の数（幅 320 の気圧「1015.0」）。
          const put = taken.filter((o) => o.i === i || Math.abs(o.x - x) < (o.wide + wide) / 2);
          const away = base < y ? -1 : 1;
          while (put.some((o) => Math.abs(o.base - base) < high + 2)) base += away * (high + 2);
          taken.push({ i, x, wide, base });
          return (
            <text key={`${key}-${i}`} x={x} y={base} textAnchor="middle" className="chart-value" fill={color}>
              {text}
            </text>
          );
        }),
      )}
    </g>
  );
}
