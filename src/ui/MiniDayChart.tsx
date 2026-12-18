// A small graph of a day's hours for その日の要約 (#176): the temperature of the day (solid) and of its
// comparison day (dashed), and the rain of the day as bars at the foot — the same rules as every graph
// (tokens.ts lineLook / barLook / barPath), only smaller and without touch. The 0–24 hours run left
// to right, as in the time-band graph.

import { useId, useRef } from "react";
import { useDrawnWidth } from "./useDrawnWidth";
import type { WeatherRow } from "../../shared/types";
import { barLook, barPath, DATA, lineLook } from "../design/tokens";
import { niceTicks, num, tickLabel } from "../design/format";
import { formatNumber } from "../../shared/numbers";
import { DEFAULT_FEEL } from "../../shared/feel";
import { hatchRuns, hourSeries } from "../dayDetail";
import { ForecastHatch } from "./kit";

const H = 110;
const PAD = { left: 26, right: 6, top: 8, bottom: 22 };
/** The rain bars' share of the plot's height at RAIN_TOP mm (heavier rain reaches the top of that strip). */
const RAIN_STRIP = 0.32;
const RAIN_TOP = 5;
const HOURS = [0, 6, 12, 18, 24];

type Point = { n: number; v: number | null };
const series = (rows: WeatherRow[] | null, key: string): Point[] =>
  Array.from({ length: 24 }, (_, i) => ({ n: i + 1, v: num(rows?.find((r) => r.n === i + 1)?.[key]) }));

/**
 * One run per unbroken stretch (a missing hour breaks the line). A stretch of one hour stays as a run of one:
 * it is drawn as a dot, never joined to its neighbours and never dropped (取れた値を「ない」と見せない).
 */
function runs(points: Point[]): Point[][] {
  const out: Point[][] = [];
  let run: Point[] = [];
  for (const p of points) {
    if (p.v == null) {
      if (run.length) out.push(run);
      run = [];
    } else run.push(p);
  }
  if (run.length) out.push(run);
  return out;
}

/**
 * 1日の画面（ひと目、12/1）で足すもの：units 目盛りに単位（左上に ℃、時刻に「時」）／night 日の出・日の入り（時、小数）の外を淡く／
 * extremes その日の時間ごとの最高・最低の点と、その時刻と値（日の最高・最低ではなく、時間の値。日の値はまとめにある）／height 高さ。
 */
export function MiniDayChart({
  rows,
  otherRows,
  label,
  units = false,
  night,
  extremes = false,
  height = H,
}: {
  rows: WeatherRow[] | null;
  otherRows: WeatherRow[] | null;
  label: string;
  units?: boolean;
  night?: { rise: number; set: number } | null;
  extremes?: boolean;
  height?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const w = useDrawnWidth(ref, [], 320);
  const hatchId = useId();
  const temp = series(rows, "temp");
  const tempB = series(otherRows, "temp");
  const rain = series(rows, "rain");
  const rainB = series(otherRows, "rain");
  // 予報の時間・予報から借りた値の時間は、時間ごとのグラフと同じ決まりで網かけ（dayDetail.ts hatchRuns、design-system 4.1「背景は予報だけ」）。
  const hatch = hatchRuns(hourSeries(rows ?? [], "temp", DEFAULT_FEEL), otherRows ? hourSeries(otherRows, "temp", DEFAULT_FEEL) : null);
  const values = [...temp, ...tempB].map((p) => p.v).filter((v): v is number => v != null);
  if (!values.length) return <div ref={ref} className="mini-day" />;
  const nice = niceTicks(Math.min(...values), Math.max(...values), 3);
  const plotW = w - PAD.left - PAD.right;
  const top = units ? 18 : PAD.top;
  const plotH = height - top - PAD.bottom;
  // Hour n is the value at n o'clock (JMA): its point at n on the 0–24 axis.
  const xOf = (h: number) => PAD.left + (h / 24) * plotW;
  const yOf = (v: number) => top + ((nice.hi - v) / (nice.hi - nice.lo)) * plotH;
  const foot = top + plotH;
  const rainH = (mm: number) => Math.min(1, mm / RAIN_TOP) * plotH * RAIN_STRIP;
  const step = plotW / 24;
  const line = (points: Point[], day: "target" | "compare") => {
    const look = lineLook(day, DATA.temp);
    return runs(points).map((r) =>
      r.length === 1 ? (
        // 前後が欠けた 1 時間だけの値：線は作らず点で（対象日は塗り、比較日は枠。棒と同じ分け方）。
        <circle key={`${day}-${r[0].n}`} data-lone={day} cx={xOf(r[0].n)} cy={yOf(r[0].v!)} r={look.strokeWidth} fill={day === "target" ? look.stroke : "none"} stroke={day === "target" ? "none" : look.stroke} opacity={look.opacity} />
      ) : (
      <path
        key={`${day}-${r[0].n}`}
        d={r.map((p, i) => `${i ? "L" : "M"}${xOf(p.n)},${yOf(p.v!)}`).join("")}
        fill="none"
        stroke={look.stroke}
        strokeWidth={look.strokeWidth}
        strokeDasharray={look.strokeDasharray}
        strokeLinecap={look.strokeDasharray ? "butt" : "round"}
        strokeLinejoin="round"
        opacity={look.opacity}
      />
      ),
    );
  };
  return (
    <div ref={ref} className="mini-day">
      <svg width={w} height={height} role="img" aria-label={label}>
        <defs>
          <ForecastHatch id={hatchId} />
        </defs>
        {hatch.map(({ hour: h, kind, first }) => (
          <g key={`fc-${h}`} data-hatch={kind}>
            <rect x={xOf(h - 1)} y={top} width={Math.max(0, xOf(h) - xOf(h - 1))} height={plotH} fill={`url(#${hatchId})`} className="chart-forecast" />
            {first && (
              <text x={h > 20 ? xOf(24) - 3 : xOf(h - 1) + 3} y={top + 10} textAnchor={h > 20 ? "end" : "start"} className="chart-forecast-label">
                {kind === "lent" ? "補完" : "予報"}
              </text>
            )}
          </g>
        ))}
        {night && night.rise > 0 && <rect x={xOf(0)} y={top} width={xOf(night.rise) - xOf(0)} height={plotH} className="chart-night" />}
        {night && night.set < 24 && <rect x={xOf(night.set)} y={top} width={xOf(24) - xOf(night.set)} height={plotH} className="chart-night" />}
        {nice.ticks
          .filter((t) => t >= nice.lo && t <= nice.hi)
          .map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={w - PAD.right} y1={yOf(t)} y2={yOf(t)} className="chart-grid" />
              <text x={PAD.left - 4} y={yOf(t) + 4} className="chart-tick" textAnchor="end">
                {tickLabel(t)}
              </text>
            </g>
          ))}
        {/* The hour n covers n−1 to n: its bars stand over that hour, the day's filled on the left,
            the comparison day's outlined on the right (as every bar graph). */}
        {[
          { points: rain, day: "target" as const, dx: 0.08 },
          { points: rainB, day: "compare" as const, dx: 0.5 },
        ].map(({ points, day, dx }) =>
          points.map((p) =>
            p.v != null && p.v > 0 ? <path key={`rain-${day}-${p.n}`} d={barPath(xOf(p.n - 1) + step * dx, foot - rainH(p.v), step * 0.42, rainH(p.v))} {...barLook(day, DATA.rain)} /> : null,
          ),
        )}
        {/* 棒は RAIN_TOP mm で頭打ち：それを超えた時間は、棒の上に小さな「上に続く」印（同じ高さの棒が同じ雨に見えないように。値は上の表で読む）。 */}
        {rain.map((p) =>
          p.v != null && p.v > RAIN_TOP ? (
            <path key={`over-${p.n}`} data-rain-over={p.n} d={`M${xOf(p.n - 1) + step * 0.08},${foot - rainH(p.v) - 3}l${step * 0.21},-4l${step * 0.21},4`} fill="none" stroke={DATA.rain} strokeWidth={lineLook("target", DATA.rain, { weight: "minor" }).strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
          ) : null,
        )}
        {units && (
          <text x={PAD.left - 4} y={10} className="chart-tick" textAnchor="end">
            ℃
          </text>
        )}
        {line(tempB, "compare")}
        {line(temp, "target")}
        {extremes &&
          (() => {
            const got = temp.filter((p): p is { n: number; v: number } => p.v != null);
            if (got.length < 2) return null;
            const hi = got.reduce((a, p) => (p.v > a.v ? p : a));
            const lo = got.reduce((a, p) => (p.v < a.v ? p : a));
            return [
              { p: hi, color: DATA.hot, dy: -7 },
              { p: lo, color: DATA.cold, dy: 14 },
            ].map(({ p, color, dy }) => (
              <g key={`x-${p.n}-${dy}`}>
                <circle cx={xOf(p.n)} cy={yOf(p.v)} r={3.5} fill={color} />
                <text x={xOf(p.n)} y={yOf(p.v) + dy} className="chart-tick" textAnchor={p.n < 3 ? "start" : p.n > 21 ? "end" : "middle"} style={{ fill: color }}>
                  {p.n}時 {formatNumber(p.v, 1)}
                </text>
              </g>
            ));
          })()}
        {HOURS.map((h) => (
          <text key={h} x={xOf(h)} y={height - 3} className="chart-tick" textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"}>
            {units ? `${h}時` : h}
          </text>
        ))}
      </svg>
    </div>
  );
}
