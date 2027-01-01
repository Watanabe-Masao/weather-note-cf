// 図の 1 ます（ますの並び CellStrip とヒートマップ HeatGrid が使う）。最初に読む JS に入らないよう、figures.tsx と分ける。
import { FIGURE, type FigureSize } from "../../design/figure";
import { STROKE } from "../../design/tokens";
import { Frame, Ruler } from "./figures";

// ---- ます：起きた・起きないと、その時 ----------------------------------------------------------------

/** on 起きた／off 起きなかった（確かめた）／none 値が無い／pending これから（予報の時間でまだ分からない）。 */
export type CellState = "on" | "off" | "none" | "pending";

export function CellStrip({ size = "s", color, cells, start, mid, end, label }: { size?: FigureSize; color: string; cells: CellState[]; start?: string; mid?: string; end?: string; label: string }) {
  return (
    <Frame size={size} label={label} kind="cells">
      {(g) => {
        const n = cells.length || 1;
        const step = (g.x1 - g.x0) / n;
        const ch = Math.min(g.h - 4, FIGURE.cell.row.l);
        const y = (g.h - ch) / 2;
        return (
          <>
            {cells.map((s, i) => (
              <Cell key={i} x={g.x0 + i * step} y={y} w={step - FIGURE.cell.gap} h={ch} state={s} fill={color} />
            ))}
            <Ruler g={g} start={start} mid={mid} end={end} />
          </>
        );
      }}
    </Frame>
  );
}

export function Cell({ x, y, w, h, state, fill }: { x: number; y: number; w: number; h: number; state: CellState; fill: string }) {
  const rx = FIGURE.cell.radius;
  if (state === "on") return <rect data-cell="on" x={x} y={y} width={w} height={h} rx={rx} fill={fill} />;
  if (state === "off") return <rect data-cell="off" x={x} y={y} width={w} height={h} rx={rx} className="fig-cell-off" />;
  const half = STROKE.hair / 2;
  return <rect data-cell={state} x={x + half} y={y + half} width={Math.max(0, w - STROKE.hair)} height={h - STROKE.hair} rx={rx} className="fig-cell-none" strokeDasharray={state === "pending" ? FIGURE.dash.pending : FIGURE.dash.none} />;
}
