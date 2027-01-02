// 図の辞書・統計の図（docs/design-system.md 4.1a）：たくさんの日をまとめて見る形。ここも 1 つの形に 1 つの意味。
//
//   箱ひげ図 BoxFigure            分布の要約（ふつうの幅と端の中で、この日はどこか）
//   ヒストグラム HistogramFigure  分布の形（どの値の日が多いか）
//   散布図 ScatterFigure          2 つの値の関係（一方が大きい日は、もう一方も大きいか）
//   ずれの棒 DeviationBars        基準からのずれ（平年より上か下か、その並び）
//
// ここは描くだけ。四分位・度数・基準との差・傾きの線は、呼ぶ側が正本（統計の計算・WPE）から受け取って渡す。
import { useId } from "react";
import { FIGURE, type FigureSize } from "../../design/figure";
import { barLook, barPath, lineLook, STROKE } from "../../design/tokens";
import { ForecastHatch } from "../kit";
import { type FigureScale, Frame, r2, Ruler, share, YRuler, yLeft } from "./figures";

type V = number | null;

// ---- 箱ひげ図：分布の要約 --------------------------------------------------------------------------

/** 5 つの数（小さい順）。計算は呼ぶ側。 */
export interface BoxStats {
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
}

export function BoxFigure({
  size = "m",
  color,
  scale,
  box,
  target = null,
  compare = null,
  boxLabel,
  format = String,
  unit = "",
  label,
}: {
  size?: FigureSize;
  color: string;
  scale: FigureScale;
  /** null は「日数が足りず、まとめられない」。 */
  box: BoxStats | null;
  /** この日（塗りの点）。 */
  target?: V;
  /** 比べる日（枠の点）。 */
  compare?: V;
  /** 箱の下の字（例：「真ん中の半分」）。 */
  boxLabel?: string;
  format?: (v: number) => string;
  unit?: string;
  label: string;
}) {
  return (
    <Frame size={size} label={label} kind="box">
      {(g) => {
        const xOf = (v: number) => r2(g.x0 + share(v, scale) * (g.x1 - g.x0));
        const y = g.h / 2;
        const bh = g.h * FIGURE.stat.box;
        const cap = g.h * FIGURE.stat.whiskerCap;
        return (
          <>
            {box ? (
              <>
                <line data-whisker x1={xOf(box.min)} x2={xOf(box.max)} y1={y} y2={y} className="fig-track" />
                {[box.min, box.max].map((v) => (
                  <line key={v} x1={xOf(v)} x2={xOf(v)} y1={y - cap / 2} y2={y + cap / 2} className="fig-track" />
                ))}
                <rect data-box x={xOf(box.q1)} y={y - bh / 2} width={Math.max(0, xOf(box.q3) - xOf(box.q1))} height={bh} rx={FIGURE.cell.radius} className="fig-band" />
                <line data-median x1={xOf(box.median)} x2={xOf(box.median)} y1={y - bh / 2} y2={y + bh / 2} className="fig-median" />
              </>
            ) : (
              <line data-none x1={g.x0} x2={g.x1} y1={y} y2={y} className="fig-none" strokeDasharray={FIGURE.dash.none} />
            )}
            {compare != null && <circle data-dot="compare" cx={xOf(compare)} cy={y} r={FIGURE.dot.compare} className="fig-hollow" stroke={color} strokeWidth={FIGURE.dot.compareStroke} />}
            {target != null && <circle data-dot="target" cx={xOf(target)} cy={y} r={FIGURE.dot.target} fill={color} />}
            <Ruler g={g} start={format(scale.lo)} mid={box ? boxLabel : undefined} midX={box ? (xOf(box.q1) + xOf(box.q3)) / 2 : undefined} end={`${format(scale.hi)}${unit}`} />
          </>
        );
      }}
    </Frame>
  );
}

// ---- ヒストグラム：分布の形 ------------------------------------------------------------------------

export function HistogramFigure({
  size = "m",
  color,
  counts,
  max,
  on = null,
  compareOn = null,
  start,
  end,
  label,
}: {
  size?: FigureSize;
  color: string;
  /** 区切りごとの日数（小さい値の区切りから）。区切るのは呼ぶ側。 */
  counts: number[];
  /** 棒の上端にあたる日数。 */
  max: number;
  /** この日が入る区切り（0 から）：項目の色。 */
  on?: number | null;
  /** 比べる日が入る区切り：枠。 */
  compareOn?: number | null;
  start?: string;
  end?: string;
  label: string;
}) {
  return (
    <Frame size={size} label={label} kind="histogram">
      {(g) => {
        const n = counts.length || 1;
        const step = (g.x1 - g.x0) / n;
        const bw = step * FIGURE.stat.hist;
        const foot = g.h - 1;
        return (
          <>
            <line x1={g.x0} x2={g.x1} y1={foot} y2={foot} className="fig-track" />
            {counts.map((c, i) => {
              const bh = share(c, { lo: 0, hi: max }) * (foot - 2);
              const x = g.x0 + i * step + (step - bw) / 2;
              // 0 日の区切りは棒を描かない。ただしこの日・比べる日の区切りは、高さが無くても印を残す。
              const h = i === on || i === compareOn ? Math.max(bh, STROKE.focus) : bh;
              if (h <= 0) return null;
              if (i === on) return <path key={i} data-bin="on" d={barPath(x, foot - h, bw, h)} fill={color} />;
              if (i === compareOn) return <path key={i} data-bin="compare" d={barPath(x + STROKE.hair / 2, foot - h, bw - STROKE.hair, h)} {...barLook("compare", color)} strokeWidth={STROKE.select} />;
              return <path key={i} data-bin="other" d={barPath(x, foot - h, bw, h)} className="fig-rest" />;
            })}
            <Ruler g={g} start={start} end={end} />
          </>
        );
      }}
    </Frame>
  );
}

// ---- 散布図：2 つの値の関係 ------------------------------------------------------------------------

export function ScatterFigure({
  size = "m",
  color,
  x,
  y,
  points,
  on = null,
  trend = null,
  xLabel,
  yLabel,
  format = String,
  label,
}: {
  size?: FigureSize;
  color: string;
  x: FigureScale;
  y: FigureScale;
  /** 日ごとの 2 つの値。 */
  points: { x: number; y: number }[];
  /** この日（項目の色の大きい点）。 */
  on?: { x: number; y: number } | null;
  /** 傾きの線の両端（計算は呼ぶ側。無ければ描かない）。 */
  trend?: { x1: number; y1: number; x2: number; y2: number } | null;
  xLabel?: string;
  yLabel?: string;
  format?: (v: number) => string;
  label: string;
}) {
  const height = FIGURE.stat.scatter[size];
  const axis = size === "s" ? FIGURE.pad : FIGURE.stat.axis;
  return (
    <Frame size={size} label={label} kind="scatter" height={height + FIGURE.size[size].ruler} left={axis}>
      {(g) => {
        const top = size === "s" ? 2 : FIGURE.size.m.ruler;
        const foot = g.h - 2;
        const xOf = (v: number) => r2(g.x0 + share(v, x) * (g.x1 - g.x0));
        const yOf = (v: number) => r2(foot - share(v, y) * (foot - top));
        const ref = lineLook("target", color, { kind: "reference" });
        return (
          <>
            <path d={`M${g.x0},${top}V${foot}H${g.x1}`} fill="none" className="fig-track" />
            {trend && <line data-trend x1={xOf(trend.x1)} y1={yOf(trend.y1)} x2={xOf(trend.x2)} y2={yOf(trend.y2)} stroke={ref.stroke} strokeWidth={ref.strokeWidth} opacity={ref.opacity} />}
            {points.map((p, i) => (
              <circle key={i} data-point cx={xOf(p.x)} cy={yOf(p.y)} r={FIGURE.stat.point} className="fig-point" />
            ))}
            {on && <circle data-point-on cx={xOf(on.x)} cy={yOf(on.y)} r={FIGURE.dot.target} fill={color} />}
            {size !== "s" && (
              <>
                <text x={g.x0 - 3} y={top + 4} className="chart-tick" textAnchor="end">
                  {format(y.hi)}
                </text>
                <text x={g.x0 - 3} y={foot} className="chart-tick" textAnchor="end">
                  {format(y.lo)}
                </text>
                {yLabel && (
                  <text x={g.x0 + 3} y={top - 3} className="chart-tick">
                    {yLabel}
                  </text>
                )}
              </>
            )}
            <Ruler g={g} start={format(x.lo)} mid={xLabel} end={format(x.hi)} />
          </>
        );
      }}
    </Frame>
  );
}

// ---- ずれの棒：基準からのずれ ----------------------------------------------------------------------

export function DeviationBars({
  size = "m",
  color,
  lowColor,
  max,
  values,
  forecastFrom = null,
  ticks,
  format,
  start,
  mid,
  end,
  label,
}: {
  size?: FigureSize;
  /** 縦のものさしの目盛り（ずれ。正と負）と、その書き方。 */
  ticks?: readonly number[];
  format?: (v: number) => string;
  /** 基準より上の色。 */
  color: string;
  /** 基準より下の色。 */
  lowColor: string;
  /** 棒の端にあたるずれの大きさ（上下とも）。 */
  max: number;
  /** 時間の順の、基準からのずれ（差を作るのは呼ぶ側）。null は値が無い。 */
  values: V[];
  forecastFrom?: number | null;
  start?: string;
  mid?: string;
  end?: string;
  label: string;
}) {
  const hatch = useId();
  return (
    <Frame size={size} label={label} kind="deviation" left={yLeft(size, ticks, format)}>
      {(g) => {
        const n = values.length || 1;
        const step = (g.x1 - g.x0) / n;
        const bw = step * FIGURE.bars.share;
        const zero = g.h / 2;
        const half = g.h / 2 - 1;
        return (
          <>
            <defs>
              <ForecastHatch id={hatch} />
            </defs>
            {forecastFrom != null && forecastFrom < n && <rect data-hatch="forecast" x={g.x0 + forecastFrom * step} y={0} width={(n - forecastFrom) * step} height={g.h} fill={`url(#${hatch})`} />}
            <YRuler g={g} ticks={ticks} format={format} yOf={(v) => zero - (v < 0 ? -1 : 1) * share(v < 0 ? -v : v, { lo: 0, hi: max }) * half} />
            {values.map((v, i) => {
              const x = g.x0 + i * step + (step - bw) / 2;
              if (v == null) return <line key={i} data-none x1={x} x2={x + bw} y1={zero} y2={zero} className="fig-none" strokeDasharray={FIGURE.dash.pending} />;
              const len = share(v < 0 ? -v : v, { lo: 0, hi: max }) * half;
              if (len <= 0) return null;
              return <rect key={i} data-dev={v < 0 ? "low" : "high"} x={r2(x)} y={r2(v < 0 ? zero : zero - len)} width={r2(bw)} height={r2(len)} rx={FIGURE.cell.radius / 2} fill={v < 0 ? lowColor : color} />;
            })}
            <line data-base x1={g.x0} x2={g.x1} y1={zero} y2={zero} className="fig-track" />
            <Ruler g={g} start={start} mid={mid} end={end} />
          </>
        );
      }}
    </Frame>
  );
}
