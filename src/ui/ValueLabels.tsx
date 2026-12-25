// 日別のグラフの値の数（Chart.tsx から 12/25 に分けた）。
import { formatNumber } from "../../shared/numbers";
import { SHAPE } from "../design/tokens";

/**
 * The target day's values by its points (design-system.md 4.1): the high side above, the low side
 * below, a line alone above at a peak and below in a dip. A label that would leave the plot goes to
 * the other side, and one that would sit on another value of the same day steps past it. The halo is the face's colour, so a line through a label never cuts its digits.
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
  const taken = new Map<number, number[]>(); // 日ごとに、もう置いた数の下端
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
          const put = taken.get(i) ?? [];
          const away = base < y ? -1 : 1;
          while (put.some((b) => Math.abs(b - base) < high + 2)) base += away * (high + 2);
          taken.set(i, [...put, base]);
          return (
            <text key={`${key}-${i}`} x={p.x + dx} y={base} textAnchor="middle" className="chart-value" fill={color}>
              {formatNumber(p.v, digits)}
            </text>
          );
        }),
      )}
    </g>
  );
}
