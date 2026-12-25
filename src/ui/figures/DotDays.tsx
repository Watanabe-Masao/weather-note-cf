// 図の辞書「10 日の点」（docs/design-system.md 4.1a）：分布を 10 日に置き換えて、点の数で見せる。点 1 つ＝過去の 10 日に 1 日。
// ここは描くだけ。どの列に何個か・どの列がまとまり（near）かは、呼ぶ側が状態から受け取って渡す。
import type { ReactNode } from "react";
import { FIGURE } from "../../design/figure";
import { type FigureName, Frame } from "./figures";

export interface DotColumn {
  /** 軸の字。 */
  tick: ReactNode;
  dots: number;
  near: boolean;
}

export function DotDays({ color, columns, label }: { color: string; columns: readonly DotColumn[]; label: FigureName }) {
  const { height, step, r, axis, tick, radius } = FIGURE.dotDays;
  const first = columns.findIndex((c) => c.near);
  const last = columns.findLastIndex((c) => c.near);
  return (
    <Frame size="l" height={height} label={label} kind="dot-days" left={0}>
      {(g) => {
        const w = g.w / columns.length;
        const x = (i: number) => (i + 0.5) * w;
        return (
          <>
            {first >= 0 && <rect x={first * w} y={0} width={(last - first + 1) * w} height={axis} rx={radius} className="fig-band" />}
            {columns.flatMap((c, i) => Array.from({ length: c.dots }, (_, j) => <circle key={`${i}-${j}`} data-dot={c.near ? "near" : "far"} cx={x(i)} cy={axis - step * (j + 0.5) - 1} r={r} className={c.near ? undefined : "dot-far"} style={{ fill: c.near ? color : undefined, "--dot": color } as React.CSSProperties} />))}
            <line x1={0} x2={g.w} y1={axis} y2={axis} className="fig-track" />
            {columns.map((c, i) => (
              <text key={i} x={x(i)} y={axis + tick} textAnchor="middle" className="chart-tick">
                {c.tick}
              </text>
            ))}
          </>
        );
      }}
    </Frame>
  );
}
