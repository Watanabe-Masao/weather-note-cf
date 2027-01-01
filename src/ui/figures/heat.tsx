// 図の基本部品のうち、ヒートマップ（docs/design-system.md 4.1a）。使うのは「比べる」「並べる」の側だけなので、最初に読む JS に入らないよう figures.tsx と分ける。
import { useId } from "react";
import { FIGURE, type FigureSize } from "../../design/figure";
import { heatFill } from "../../design/heat";
import { STROKE } from "../../design/tokens";
import { ForecastHatch } from "../kit";
import { Cell } from "./cell";
import { Frame, tickWidth } from "./figures";

// ---- ヒートマップ：2 つの軸の上の模様 ----------------------------------------------------------------

export interface HeatRow {
  label: string;
  /**
   * ますの段。0＝無い・ふつうの幅の中（地の色）、1..steps＝薄い→濃い。diverging のときは負＝低い側・正＝高い側。
   * null＝値が無い、"pending"＝これから。段に分けるのは呼ぶ側（正本の境目で）。
   */
  cells: (number | null | "pending")[];
}

export function HeatGrid({
  size = "m",
  color,
  lowColor,
  rows,
  steps = 5,
  cols = [],
  onCell,
  picked = null,
  rowHeight,
  soft,
  mark = null,
  chosen = null,
  label,
}: {
  size?: FigureSize;
  /** 項目の色（diverging のときは高い側）。 */
  color: string;
  /** 低い側の色を渡すと、2 色（ふつうとの差）になる。 */
  lowColor?: string;
  rows: HeatRow[];
  steps?: 3 | 5;
  /** 列の字：その列（0 から）の左端に置く。 */
  cols?: { at: number; text: string }[];
  /** ますを押したとき（行・列の番号と、押したます）。吹き出し（FloatNote）で値を出す所に使う。 */
  onCell?: (row: number, col: number, target: Element) => void;
  /** 選んでいるます（枠で囲む）。 */
  picked?: { row: number; col: number } | null;
  /** 行の高さ（書かなければ大きさの決まり。行が少ない図で広げる）。 */
  rowHeight?: number;
  /** 予報のます（斜線を重ねる）。 */
  soft?: (row: number, col: number) => boolean;
  /** 見ている日の列（枠で囲む）。 */
  mark?: number | null;
  /** 選んだ列（枠で囲む）。 */
  chosen?: number | null;
  label: string;
}) {
  const hatch = useId();
  const rh = rowHeight ?? FIGURE.cell.row[size];
  const rulerH = cols.length ? FIGURE.size.m.ruler : 0;
  const left = size === "s" ? FIGURE.pad : FIGURE.cell.label;
  return (
    <Frame size={size} label={label} kind="heat" height={rows.length * rh + rulerH} left={left}>
      {(g) => {
        const n = rows[0]?.cells.length || 1;
        const step = (g.x1 - g.x0) / n;
        return (
          <>
            {rows.map((row, ri) => (
              <g
                key={ri}
                data-row={ri}
                onClick={
                  onCell &&
                  ((e) => {
                    // 行の中のどこを押しても、その横の位置のますを選ぶ（ますは小さいので、行の高さ全部を押せる所にする）。
                    const cellsEl = Array.from(e.currentTarget.querySelectorAll("[data-cell]"));
                    const hit = cellsEl.findIndex((r) => e.clientX <= r.getBoundingClientRect().right);
                    const ci = hit < 0 ? cellsEl.length - 1 : hit;
                    const el = cellsEl[ci];
                    if (el) onCell(ri, ci, el);
                  })
                }
              >
                {onCell && <rect x={g.x0} y={ri * rh} width={g.x1 - g.x0} height={rh} className="fig-hit" />}
                {size !== "s" && (
                  <text x={0} y={ri * rh + rh / 2 + 4} className="chart-tick">
                    {row.label}
                  </text>
                )}
                {row.cells.map((c, ci) => {
                  const x = g.x0 + ci * step;
                  const w = step - FIGURE.cell.gap;
                  const h = rh - FIGURE.cell.gap;
                  if (c == null || c === "pending") return <Cell key={ci} x={x} y={ri * rh} w={w} h={h} state={c == null ? "none" : "pending"} fill={color} />;
                  if (c === 0) return <Cell key={ci} x={x} y={ri * rh} w={w} h={h} state="off" fill={color} />;
                  return <rect key={ci} data-cell="level" data-level={c} x={x} y={ri * rh} width={w} height={h} rx={FIGURE.cell.radius} style={{ fill: heatFill(c < 0 && lowColor ? lowColor : color, Math.abs(c), steps) }} />;
                })}
              </g>
            ))}
            {soft && <defs><ForecastHatch id={hatch} /></defs>}
            {soft && rows.map((row, ri) => row.cells.map((c, ci) => typeof c === "number" && soft(ri, ci) && <rect key={`${ri}-${ci}`} data-soft x={g.x0 + ci * step} y={ri * rh} width={step - FIGURE.cell.gap} height={rh - FIGURE.cell.gap} fill={`url(#${hatch})`} className="fig-soft" />))}
            {mark != null && <rect data-mark x={g.x0 + mark * step - STROKE.hair} y={0} width={step - FIGURE.cell.gap + STROKE.focus} height={rows.length * rh} rx={FIGURE.cell.radius} className="fig-mark" />}
            {chosen != null && <rect data-chosen x={g.x0 + chosen * step - STROKE.hair} y={0} width={step - FIGURE.cell.gap + STROKE.focus} height={rows.length * rh} rx={FIGURE.cell.radius} className="fig-picked" />}
            {picked && <rect data-picked x={g.x0 + picked.col * step - STROKE.hair} y={picked.row * rh - STROKE.hair} width={step - FIGURE.cell.gap + STROKE.focus} height={rh - FIGURE.cell.gap + STROKE.focus} rx={FIGURE.cell.radius} className="fig-picked" />}
            {cols.map((c) => (
              <text key={c.at} x={Math.min(g.x0 + c.at * step, g.w - tickWidth(c.text))} y={rows.length * rh + rulerH - 2} className="chart-tick">
                {c.text}
              </text>
            ))}
          </>
        );
      }}
    </Frame>
  );
}

/** ヒートマップの上に、同じ列の幅で置く棒の段（列ごとの一日の値）。lo が無ければ 0 から。line は対象の値を横に通す線。 */
export function HeatBars({ bars, height, color, lowColor, line = null, mark = null, chosen = null, onCol, label }: { bars: ({ lo: number | null; hi: number; soft: boolean } | null)[]; height: number; color: string; lowColor?: string; line?: number | null; mark?: number | null; chosen?: number | null; onCol: (col: number) => void; label: string }) {
  const id = useId(), hatch = useId();
  const all = bars.flatMap((b) => (b ? [b.hi, b.lo ?? 0] : []));
  // 全部が 0（雨の無い並び）のときも、0 は段の下の端に置く。
  const lo = Math.min(...all), most = Math.max(...all, line ?? 0), hi = most > lo ? most : lo + 1, span = hi - lo;
  const top = STROKE.focus, room = height - top * 2;
  const y = (v: number) => top + ((hi - v) / span) * room;
  return (
    <Frame size="l" label={label} kind="heat-bars" height={height} left={FIGURE.cell.label}>
      {(g) => {
        const step = (g.x1 - g.x0) / bars.length, w = step - FIGURE.cell.gap;
        const frame = (i: number, cls: string) => <rect x={g.x0 + i * step - STROKE.hair} y={STROKE.hair} width={w + STROKE.focus} height={height - STROKE.focus} rx={FIGURE.cell.radius} className={cls} />;
        return (
          <g onClick={(e) => { const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect(); onCol(Math.max(0, Math.min(bars.length - 1, Math.floor((e.clientX - r.left - g.x0) / step)))); }}>
            <defs>
              {lowColor && <linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} /><stop offset="1" stopColor={lowColor} /></linearGradient>}
              <ForecastHatch id={hatch} />
            </defs>
            <rect x={g.x0} y={0} width={g.x1 - g.x0} height={height} className="fig-hit" />
            {bars.map((b, i) => b && (
              <g key={i}>
                <rect data-bar x={g.x0 + i * step} y={y(b.hi)} width={w} height={Math.max(1, y(b.lo ?? 0) - y(b.hi))} rx={FIGURE.cell.radius} fill={lowColor ? `url(#${id})` : color} />
                {b.soft && <rect x={g.x0 + i * step} y={y(b.hi)} width={w} height={Math.max(1, y(b.lo ?? 0) - y(b.hi))} fill={`url(#${hatch})`} className="fig-soft" />}
              </g>
            ))}
            {line != null && <line x1={g.x0} x2={g.x1} y1={y(line)} y2={y(line)} className="fig-track" strokeDasharray={FIGURE.dash.tick} />}
            {mark != null && frame(mark, "fig-mark")}
            {chosen != null && frame(chosen, "fig-picked")}
          </g>
        );
      }}
    </Frame>
  );
}

/** ヒートマップの段の見本（図の真下に置く）。 */
export function HeatLegend({ color, lowColor, steps = 5, low, high, none, zero }: { color: string; lowColor?: string; steps?: 3 | 5; low: string; high: string; none?: string; /** 0（ますの地の色）の言葉。low の左に見本を足す。 */ zero?: string }) {
  const levels = Array.from({ length: steps }, (_, i) => i + 1);
  return (
    <p className="fig-legend">
      {zero && <><span>{zero}</span><i className="fig-legend-off" /></>}
      {low && <span>{low}</span>}
      {lowColor && [...levels].reverse().map((l) => <i key={`l${l}`} style={{ background: heatFill(lowColor, l, steps) }} />)}
      {lowColor && <i className="fig-legend-off" />}
      {levels.map((l) => (
        <i key={l} style={{ background: heatFill(color, l, steps) }} />
      ))}
      <span>{high}</span>
      {none && (
        <span className="fig-legend-none">
          <i />
          {none}
        </span>
      )}
    </p>
  );
}
