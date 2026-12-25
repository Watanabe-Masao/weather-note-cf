// 月の概要の「日ごと」のグラフ：最高〜最低の棒（MonthRange）・1 項目の線と棒（MonthSeries）・凡例・なぞって日を読む動き。
import { useRef } from "react";
import type { WeatherRow } from "../../../shared/types";
import { useDrawnWidth } from "../useDrawnWidth";
import { niceTicks, num, tickLabel } from "../../design/format";
import { barLook, barPath, DATA, lineLook, SHAPE } from "../../design/tokens";
import { dayEdges } from "../../../shared/dayParts";
import { BarSample, LineSample } from "../kit";

/** A legend's round bar (最高〜最低 の見本): 6 wide, its ends a full half-circle. */
const PILL_W = 6;

/** Each day's 最高〜最低 as a round bar: the month filled (最高の色から最低の色へ), the year before outlined beside it. */
export function MonthRange({ a, b, picked, days, focus, onFocus }: { a: (WeatherRow | null)[]; b: (WeatherRow | null)[]; picked?: ReadonlySet<string>; days?: string[] } & Scrub) {
  const ref = useRef<HTMLDivElement>(null);
  const w = useDrawnWidth(ref, [], 320);
  const H = 150;
  const PAD = { left: 24, right: 4, top: 6, bottom: 18 };
  const vals = [...a, ...b].flatMap((r) => [num(r?.max), num(r?.min)]).filter((v): v is number => v != null);
  if (!vals.length) return <div ref={ref} />;
  const lo = Math.floor(Math.min(...vals) / 5) * 5;
  const hi = Math.ceil(Math.max(...vals) / 5) * 5;
  const n = Math.max(a.length, b.length);
  const step = (w - PAD.left - PAD.right) / n;
  const bw = Math.min(SHAPE.range.maxWidth, step * 0.38);
  const x = (i: number) => PAD.left + step * (i + 0.5);
  const y = (v: number) => PAD.top + ((hi - v) / (hi - lo)) * (H - PAD.top - PAD.bottom);
  const ticks: number[] = [];
  for (let t = lo; t <= hi; t += hi - lo > 20 ? 10 : 5) ticks.push(t);
  const cap = (cx: number, mx: number, mn: number) => ({ x: cx - bw / 2, y: y(mx), width: bw, height: Math.max(bw, y(mn) - y(mx)), rx: bw / 2 });
  const dim = dimOf(picked, days);
  return (
    <div ref={ref}>
      <svg width={w} height={H} role="img" aria-label="日ごとの最高〜最低" className="month-scrub" {...scrubHandlers(PAD.left, step, n, onFocus)}>
        <defs>
          <linearGradient id="month-range" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={DATA.hot} />
            <stop offset="1" stopColor={DATA.cold} />
          </linearGradient>
        </defs>
        <PickedBands picked={picked} days={days} x={x} step={step} top={PAD.top} bottom={H - PAD.bottom} />
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} className="chart-grid" />
            <text x={PAD.left - 4} y={y(t) + 4} className="chart-tick" textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {Array.from({ length: n }, (_, i) => {
          const ra = a[i];
          const rb = b[i];
          return (
            <g key={i} opacity={dim(i) ? DIM : 1}>
              {num(rb?.max) != null && num(rb?.min) != null && <rect {...cap(x(i) + bw * 0.45, num(rb!.max)!, num(rb!.min)!)} fill="none" stroke="url(#month-range)" strokeWidth={1.1} opacity={0.7} />}
              {num(ra?.max) != null && num(ra?.min) != null && <rect {...cap(x(i) - bw * 0.45, num(ra!.max)!, num(ra!.min)!)} fill="url(#month-range)" />}
            </g>
          );
        })}
        <FocusGuide x={focus == null ? null : x(focus)} top={PAD.top} bottom={H - PAD.bottom} />
        {[1, 5, 10, 15, 20, 25, 30].filter((d) => d <= n).map((d) => (
          <text key={d} x={x(d - 1)} y={H - 4} className="chart-tick" textAnchor="middle">
            {d}
          </text>
        ))}
      </svg>
    </div>
  );
}


function RangeLegend({ now, then }: { now: string; then: string }) {
  return (
    <p className="line-legend">
      <span>
        <svg className="line-sample" width="10" height="14" aria-hidden>
          <rect x="2" y="1" width={PILL_W} height="12" rx={PILL_W / 2} fill={DATA.hot} />
        </svg>
        {now}
      </span>
      <span>
        <svg className="line-sample" width="10" height="14" aria-hidden>
          <rect x="2" y="1" width={PILL_W} height="12" rx={PILL_W / 2} fill="none" stroke={DATA.hot} strokeWidth={1.4} opacity={0.8} />
        </svg>
        {then}
      </span>
    </p>
  );
}


// ---- 日ごとのグラフ（項目を選ぶ） ------------------------------------------------------------------
export type MonthMetricId = "temp" | "rain" | "sun" | "humidity" | "wind" | "pressure" | "daylight";
export interface MonthMetric {
  id: MonthMetricId;
  label: string;
  key: string;
  unit: string;
  tone: keyof typeof DATA;
  /** bar: an amount from 0 (rain, sunshine); line: a level (humidity, wind, pressure). */
  kind: "bar" | "line";
  zero: boolean;
}
export const MONTH_METRICS: MonthMetric[] = [
  { id: "temp", label: "気温", key: "max", unit: "℃", tone: "hot", kind: "line", zero: false },
  { id: "rain", label: "降水", key: "rain", unit: "mm", tone: "rain", kind: "bar", zero: true },
  { id: "sun", label: "日照", key: "sun", unit: "h", tone: "sun", kind: "bar", zero: true },
  { id: "humidity", label: "湿度", key: "humidity", unit: "%", tone: "humidity", kind: "line", zero: false },
  { id: "wind", label: "風速", key: "wind", unit: "m/s", tone: "wind", kind: "line", zero: true },
  { id: "pressure", label: "気圧", key: "pressure", unit: "hPa", tone: "pressure", kind: "line", zero: false },
  // 日の出・日の入り: worked out from the date and the station (shared/dayParts), not recorded.
  { id: "daylight", label: "日の長さ", key: "daylen", unit: "h", tone: "sun", kind: "line", zero: false },
];

/** 日の出・日の入り of a day (minutes JST) and the day's length (h), as rows the month's graphs read. */
export const sunRow = (d: string, station: string) => {
  const e = dayEdges(d, station);
  return { date: d, rise: e.rise, set: e.set, daylen: (e.set - e.rise) / 60 } as unknown as WeatherRow;
};

/** The chosen days, a faint band behind each (what the numbers above are of). */
function PickedBands({ picked, days, x, step, top, bottom }: { picked?: ReadonlySet<string>; days?: string[]; x: (i: number) => number; step: number; top: number; bottom: number }) {
  if (!picked?.size || !days) return null;
  return (
    <g className="month-picked-bands">
      {days.map((d, i) => (picked.has(d) ? <rect key={d} x={x(i) - step / 2} y={top} width={step} height={bottom - top} rx={SHAPE.bar.radius} /> : null))}
    </g>
  );
}

/** A month of one item: amounts as bars (the month filled, the year before outlined), levels as lines (solid, dashed). */
export function MonthSeries({ m, a, b, picked, days, focus, onFocus }: { m: MonthMetric; a: (WeatherRow | null)[]; b: (WeatherRow | null)[]; picked?: ReadonlySet<string>; days?: string[] } & Scrub) {
  const ref = useRef<HTMLDivElement>(null);
  const w = useDrawnWidth(ref, [], 320);
  const H = 160;
  // The unit sits above the axis, clear of the top tick.
  const PAD = { left: 30, right: 4, top: 18, bottom: 18 };
  const va = a.map((r) => num(r?.[m.key]));
  const vb = b.map((r) => num(r?.[m.key]));
  const vals = [...va, ...vb].filter((v): v is number => v != null);
  if (!vals.length) return <div ref={ref} className="month-empty">この月の値がありません</div>;
  const nice = niceTicks(m.zero ? 0 : Math.min(...vals), Math.max(...vals, m.zero ? 1 : -Infinity), 4);
  const lo = m.zero ? 0 : nice.lo;
  const hi = nice.hi;
  const n = Math.max(a.length, b.length);
  const step = (w - PAD.left - PAD.right) / n;
  const x = (i: number) => PAD.left + step * (i + 0.5);
  const y = (v: number) => PAD.top + ((hi - v) / (hi - lo || 1)) * (H - PAD.top - PAD.bottom);
  const color = DATA[m.tone];
  const path = (vs: (number | null)[]) => {
    let d = "";
    let pen = false;
    vs.forEach((v, i) => {
      if (v == null) pen = false;
      else {
        d += `${pen ? "L" : "M"}${x(i)},${y(v)}`;
        pen = true;
      }
    });
    return d;
  };
  const la = lineLook("target", color);
  const lb = lineLook("compare", color);
  const bw = Math.min(SHAPE.range.maxWidth, step * 0.38);
  const dim = dimOf(picked, days);
  const anyPicked = !!picked?.size;
  return (
    <div ref={ref}>
      <svg width={w} height={H} role="img" aria-label={`日ごとの${m.label}`} className="month-scrub" {...scrubHandlers(PAD.left, step, n, onFocus)}>
        <PickedBands picked={picked} days={days} x={x} step={step} top={PAD.top} bottom={H - PAD.bottom} />
        {nice.ticks
          .filter((t) => t >= lo && t <= hi)
          .map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} className="chart-grid" />
              <text x={PAD.left - 4} y={y(t) + 4} className="chart-tick" textAnchor="end">
                {tickLabel(t)}
              </text>
            </g>
          ))}
        <text x={2} y={10} className="chart-unit">
          {m.unit}
        </text>
        {m.kind === "bar" ? (
          <>
            {vb.map((v, i) => (v != null && v > 0 ? <path key={`b${i}`} d={barPath(x(i) + bw * 0.05, y(v), bw * 0.9, y(0) - y(v))} {...barLook("compare", color)} opacity={(dim(i) ? DIM : 1) * barLook("compare", color).opacity} /> : null))}
            {va.map((v, i) => (v != null && v > 0 ? <path key={`a${i}`} d={barPath(x(i) - bw * 0.95, y(v), bw * 0.9, y(0) - y(v))} {...barLook("target", color)} opacity={dim(i) ? DIM : 1} /> : null))}
          </>
        ) : (
          <>
            {/* With days chosen, the lines step back and the chosen days stand as dots on them. */}
            <path d={path(vb)} fill="none" stroke={lb.stroke} strokeWidth={lb.strokeWidth} strokeDasharray={lb.strokeDasharray} opacity={lb.opacity * (anyPicked ? DIM : 1)} strokeLinejoin="round" />
            <path d={path(va)} fill="none" stroke={la.stroke} strokeWidth={la.strokeWidth} opacity={la.opacity * (anyPicked ? DIM : 1)} strokeLinejoin="round" strokeLinecap="round" />
            {anyPicked &&
              va.map((v, i) =>
                v != null && !dim(i) ? (
                  <g key={`p${i}`}>
                    {vb[i] != null && <circle cx={x(i)} cy={y(vb[i]!)} r={2.4} fill="var(--surface-inset)" stroke={color} opacity={0.8} />}
                    <circle cx={x(i)} cy={y(v)} r={3} fill={color} />
                  </g>
                ) : null,
              )}
          </>
        )}
        <FocusGuide x={focus == null ? null : x(focus)} top={PAD.top} bottom={H - PAD.bottom} />
        {[1, 5, 10, 15, 20, 25, 30].filter((d) => d <= n).map((d) => (
          <text key={d} x={x(d - 1)} y={H - 4} className="chart-tick" textAnchor="middle">
            {d}
          </text>
        ))}
      </svg>
    </div>
  );
}

/** The legend of the month's graph, in its own marks: round bars, amount bars or lines. */
export function MonthLegend({ kind, color, now, then }: { kind: "range" | "bar" | "line"; color: string; now: string; then: string }) {
  if (kind === "range") return <RangeLegend now={now} then={then} />;
  return (
    <p className="line-legend">
      <span>
        {kind === "bar" ? <BarSample day="target" color={color} /> : <LineSample day="target" color={color} />}
        {now}
      </span>
      {then && (
        <span>
          {kind === "bar" ? <BarSample day="compare" color={color} /> : <LineSample day="compare" color={color} />}
          {then}
        </span>
      )}
    </p>
  );
}

// ---- なぞって日を読む ------------------------------------------------------------------------------
/** Unchosen days, when some are chosen: drawn at this strength (still there, a step back). */
const DIM = 0.3;
const dimOf = (picked?: ReadonlySet<string>, days?: string[]) => (i: number) => !!picked?.size && !!days && !picked.has(days[i]);

interface Scrub {
  /** The day read in the card above (its index), drawn as a guide. */
  focus?: number | null;
  /** A finger (or the mouse) on the graph: the day under it. */
  onFocus?: (i: number) => void;
}

/**
 * Sideways along the graph, the card above reads the day under the finger (as the daily graph's
 * long press does; here the graph does not pan, so a touch reads at once). Up and down still scroll.
 */
function scrubHandlers(left: number, step: number, n: number, onFocus?: (i: number) => void) {
  if (!onFocus) return {};
  const at = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onFocus(Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left - left) / step))));
  };
  return {
    onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      at(e);
    },
    onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.pointerType === "mouse" || e.buttons) at(e);
    },
  };
}

function FocusGuide({ x, top, bottom }: { x: number | null; top: number; bottom: number }) {
  return x == null ? null : <line x1={x} x2={x} y1={top} y2={bottom} className="guide-v" />;
}
