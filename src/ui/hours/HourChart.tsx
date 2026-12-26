// 24 時間の図そのもの：線・棒・気象庁の予報の点・平均・太陽の高さ・天気の行と、なぞって時刻を読む動き。
import { type CSSProperties, useId, useLayoutEffect, useMemo, useRef } from "react";
import { hourOf, md, type Slot, type TempPoint } from "../../../shared/forecastHistoryModel";
import { addDays } from "../../../shared/dates";
import type { FallBand } from "../tempFall";
import type { SkyColour } from "../../../shared/sky";
import { BandWeatherIcons, type BandWx, WX_TICKS } from "./HourWeather";
import { axisRange, detailMetric, type DetailMetricId, formatDetail, hatchRuns, type HourPoint } from "../../dayDetail";
import type { DayEdges, PartWindow } from "../../../shared/dayParts";
import { useDaySummaryPress } from "../daySummaryPress";
import { useDrawnWidth } from "../useDrawnWidth";
import { axisWidth, niceTicks, tickLabel } from "../../design/format";
import { PAD, SUN_H } from "./hourLook";
import { barLook, barPath, LINE, type LineLook, lineLook, onSkyVars } from "../../design/tokens";
import { ForecastHatch, GuideLines } from "../kit";
import { type NowPoint, withNow } from "../../nowPoint";
import { isNightAt } from "../../data/sun";

export type LineId = "main" | "other" | "avgMain" | "avgOther";

/** 菱形（中心 0,0、半径 r）。 */
export const DIAMOND = (r: number) => `M0 ${-r}L${r} 0L0 ${r}L${-r} 0Z`;

/**
 * 凡例の名前：どの発表の値か（出典）。凡例は1行に収めるので短く：対象日の発表なら時刻だけ（気象庁 5時）、前の日なら
 * 「前日17時」、それより前は日付も。くわしい説明は ⓘ。
 */
export function jmaLabel(s: Slot, day: string): string {
  const d = s.at.slice(0, 10);
  const h = `${hourOf(s.at)}時`;
  const when = d === day ? h : d === addDays(day, -1) ? `前日${h}` : `${md(d)} ${h}`;
  return s.kind === "VPFD51" ? `気象庁 ${when}` : `気象庁 週間${when}（気温なし）`;
}

export function HourChart({
  metricId,
  main,
  second,
  air,
  avgMain,
  avgOther,
  jma,
  axisExtra,
  dim,
  ranges,
  sun,
  day,
  now,
  atNow,
  canNow,
  hour,
  onHour,
  onScrub,
  height,
  color,
  bandWx,
  windDirs,
  guides,
  onSun,
  sky,
  otherSun,
  bandDates = ["", null],
  onPlotLeft,
  fallBands,
}: {
  /** 気温の下がりの区間（WPE M3b、1日の気温だけ）：グラフの上の端に細い印。該当は青の塗り、判定できないは点線の枠（2 段）。 */
  fallBands?: readonly FallBand[];
  /** The comparison day's sunrise and sunset (hours), for its own night pictures. */
  otherSun?: { rise: number; set: number } | null;
  /** Where the plot begins (the axis column's width), for the parts drawn under it. */
  onPlotLeft?: (left: number) => void;
  /** The two days of the weather row, for its long press (#176: that day's summary). */
  bandDates?: [string, string | null];
  /** Tapping the sun's strip opens 太陽 (the twilights and the times). */
  onSun?: () => void;
  /** The sky's colour every 10 minutes (shared/sky.ts), the strip's ground: night, twilight, day. */
  sky?: (SkyColour[] | null)[];
  bandWx?: { main: BandWx[]; other: BandWx[] | null };
  /** 風向の行（風速のときだけ）：時間 1〜24 の向き（°、北 0、吹いてくる向き）・静穏・分からない。 */
  windDirs?: { main: (number | "calm" | null)[]; other: (number | "calm" | null)[] | null } | null;
  /** Other boundaries drawn as dashed lines over the feel ranges (everyone's, when the ranges are the person's). */
  guides?: readonly number[];
  metricId: DetailMetricId;
  main: HourPoint[];
  second: HourPoint[] | null;
  air: HourPoint[] | null;
  /** Each day's own weeks before it (手前の平均), hour by hour. */
  avgMain?: HourPoint[] | null;
  /** 気象庁の予報：府県天気予報の3時間ごとの気温（点で、線にしない）。 */
  jma?: TempPoint[];
  /** Values the axis must hold besides the lines shown (every span's averages, so switching the span keeps the axis). */
  axisExtra?: number[];
  avgOther?: HourPoint[] | null;
  /** Lines the person has set aside: drawn grey, under the others. */
  dim?: Record<LineId, boolean>;
  /** Coloured 肌感 ranges behind the feel graph (the chosen scale). */
  ranges: { from: number; to: number; color: string }[];
  /** 日の出・日の入り（時、計算の値。src/data/sun.ts shownSunHours）。 */
  sun: { rise: number; set: number };
  /** The five parts (by the sun's altitude), the day's edges, and the altitude through the day. */
  day: { parts: PartWindow[]; edges: DayEdges; curve: { min: number; deg: number }[] };
  /** 最新の観測（src/nowPoint.ts）：「今」の線と、線の先の点。 */
  now: NowPoint | null;
  /** 選んでいるのが「いま」の点か（false は hour の正時）。 */
  atNow: boolean;
  /** なぞって「いま」の点を選べるか（比べる日があるときは、同じ正時どうしだけ）。 */
  canNow: boolean;
  hour: number;
  /** 選んだ正時。null は「いま」の点。 */
  onHour: (h: number | null) => void;
  /** True while the finger is on the graph (the card above reads live). */
  onScrub?: (on: boolean) => void;
  height: number;
  /** The item's data colour (both days). */
  color: string;
}) {
  const wxPress = useDaySummaryPress();
  const H = height;
  const ref = useRef<HTMLDivElement>(null);
  const w = useDrawnWidth(ref, [], 320);

  const metric = detailMetric(metricId);
  const values = [main, second ?? [], air ?? [], avgMain ?? [], avgOther ?? []].flatMap((s) => s.map((p) => p.v)).filter((v): v is number => v != null).concat(axisExtra ?? [], (now?.ends ?? []).map((e) => e.v), (jma ?? []).map((p) => p.v), now?.v ?? []);
  // Round ticks (10 / 15 / 20): the padded data range widened to whole steps.
  const range = axisRange(values, metric);
  const { lo, hi, ticks } = niceTicks(range.lo, range.hi, 5);
  // The axis column is as wide as its longest label (1020 hPa needs more than 25 ℃), so nothing is cut.
  // …and wide enough to name the weather rows (対象 / 比較) clear of the 0時 icon.
  const left = Math.max(axisWidth(ticks.map(tickLabel)), bandWx ? 40 : 0);
  const plotW = w - left - PAD.right;
  // The parts under the graph (明るさと空, the loading cover) line up with its plot: they read
  // the left edge from here (#151: the axis column widened for 対象／比較 and they fell out of step).
  useLayoutEffect(() => onPlotLeft?.(left), [left, onPlotLeft]);
  const step = plotW / 24;
  // Hour n is the value at n o'clock: x runs from 0 to 24 o'clock.
  const xOf = (h: number) => left + (h / 24) * plotW;
  const yOf = (v: number) => PAD.top + ((hi - Math.min(hi, Math.max(lo, v))) * (H - PAD.top - PAD.bottom)) / (hi - lo);
  const { rise, set } = sun;
  const plotTop = PAD.top;
  const plotBottom = H - PAD.bottom;
  // The sun's height in its own strip under the plot, the day's highest point at the strip's top.
  const stripTop = plotBottom + 2;
  const stripBottom = plotBottom + SUN_H - 2;
  const peak = Math.max(1, day.edges.noonAltitude);
  const sunY = (deg: number) => stripBottom - (Math.max(0, deg) / peak) * (stripBottom - stripTop - 2);
  const above = day.curve.filter((p, i, a) => p.deg > 0 || (a[i - 1]?.deg ?? -1) > 0 || (a[i + 1]?.deg ?? -1) > 0);
  // The sun's path as an open line (no base): the 南中 label sits under its peak, clear of it.
  const sunPath = above.length ? above.map((p, i) => `${i ? "L" : "M"}${xOf(p.min / 60)},${sunY(p.deg)}`).join(" ") : null;
  const clip = (m: number) => Math.min(24, Math.max(0, m / 60));

  const pickAt = (clientX: number) => {
    const box = ref.current!.getBoundingClientRect();
    const x = ((clientX - box.left - left) / plotW) * 24;
    // A bar covers the hour before its time (19–20 o'clock is the 20時 bar).
    const h = metric.chart === "bar" ? Math.ceil(x) : Math.round(x);
    // 「いま」の点のほうが近ければ、正時でなく「いま」を読む（1 日だけを見ているとき）。
    if (canNow && now && Math.abs(x - now.t) < Math.abs(x - h)) return onHour(null);
    onHour(Math.min(24, Math.max(1, h)));
  };
  const scrub = useRef(false);

  // Lines and bars follow the design engine's rule (tokens.ts: lineLook / barLook).
  // One path per unbroken run (a missing hour breaks it): round joins, and a dash runs on through the hours.
  const line = (points: HourPoint[], look: LineLook) => {
    const runs: HourPoint[][] = [];
    let run: HourPoint[] = [];
    for (const p of points) {
      if (p.v == null) {
        if (run.length > 1) runs.push(run);
        run = [];
      } else run.push(p);
    }
    if (run.length > 1) runs.push(run);
    return runs.map((r) => (
      <path
        key={`${look.stroke}-${look.strokeDasharray ?? "solid"}-${r[0].hour}`}
        d={r.map((p, i) => `${i ? "L" : "M"}${xOf(p.hour)},${yOf(p.v!)}`).join("")}
        fill="none"
        stroke={look.stroke}
        strokeWidth={look.strokeWidth}
        strokeDasharray={look.strokeDasharray}
        strokeLinecap={look.strokeDasharray ? "butt" : "round"}
        strokeLinejoin="round"
        opacity={look.opacity}
      />
    ));
  };

  const bars = (points: HourPoint[], color: string, other: boolean, dimmed = false) =>
    points.map((p) =>
      p.v == null || p.v <= 0 ? null : (
        <path
          key={`${color}-${other}-${p.hour}`}
          d={barPath(xOf(p.hour) - step + (other ? step * 0.5 : step * 0.08), yOf(p.v), step * 0.42, Math.max(0, yOf(0) - yOf(p.v)))}
          {...barLook(other ? "compare" : "target", color, dimmed)}
        />
      ),
    );
  // An average over bars: a short line across its own day's bar, in that day's line form.
  const averageTicks = (points: HourPoint[], other: boolean, dimmed: boolean) => {
    const look = lineLook(other ? "compare" : "target", color, { kind: "reference", dimmed });
    return points.map((p) =>
      p.v == null || p.v <= 0.005 ? null : (
        <line
          key={`avg-${other}-${p.hour}`}
          x1={xOf(p.hour) - step + (other ? step * 0.46 : step * 0.04)}
          x2={xOf(p.hour) - step + (other ? step * 0.96 : step * 0.54)}
          y1={yOf(p.v)}
          y2={yOf(p.v)}
          stroke={look.stroke}
          strokeWidth={look.strokeWidth + 0.4}
          strokeDasharray={look.strokeDasharray ? "3 2" : undefined}
          opacity={look.opacity}
        />
      ),
    );
  };
  const d = dim ?? { main: false, other: false, avgMain: false, avgOther: false };
  // The strip's sky as gradient stops (the middle of each 10 minutes), computed with the sky, not per move.
  const skyId = `sky${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const skyStops = useMemo(() => {
    // An hour without data is left clear (transparent at its edges), not bridged by its neighbours'
    // colours: each hour also pins its first and last colour to its own edges.
    const clear = { zenith: "transparent", horizon: "transparent" };
    const stops = (sky ?? []).flatMap((steps, i) =>
      steps
        ? [{ at: i / 24, c: steps[0] }, ...steps.map((c, k) => ({ at: (i + (k + 0.5) / 6) / 24, c })), { at: (i + 1) / 24, c: steps[steps.length - 1] }]
        : [{ at: i / 24, c: clear }, { at: (i + 1) / 24, c: clear }],
    );
    return stops.some((st) => st.c !== clear) ? stops : null;
  }, [sky]);
  // Where the touched value's tag sits on the axis (line graphs), so the tick under it can give way.
  // (As GuideLines places it: kept a half tag above the plot's foot.)
  const picked = atNow && now ? { hour: now.t, v: now.v } : { hour, v: main[hour - 1]?.v ?? null };
  const tagY = metric.chart !== "bar" && picked.v != null ? Math.min(yOf(picked.v), H - PAD.bottom - 7.5) : null;
  const fcFrom = (h: number) => (now && now.t > h - 1 && now.t < h && !second?.[h - 1]?.forecast ? now.t : h - 1);
  // Lines set aside go under the others, so the ones still in colour read on top.
  const under = (k: LineId) => (d[k] ? 0 : 1);

  return (
    <div
      ref={ref}
      className="chart day-chart"
      onPointerDown={(e) => {
        scrub.current = true;
        onScrub?.(true);
        pickAt(e.clientX);
      }}
      onPointerMove={(e) => scrub.current && pickAt(e.clientX)}
      onPointerUp={() => {
        scrub.current = false;
        onScrub?.(false);
      }}
      onPointerLeave={() => {
        scrub.current = false;
        onScrub?.(false);
      }}
      onPointerCancel={() => {
        scrub.current = false;
        onScrub?.(false);
      }}
    >
      {/* 幅を測る前（0）でも、長方形の幅は負にしない（コンソールのエラー、2026-11-24） */}
      <svg width={w} height={H + SUN_H} role="img" aria-label={`${metric.label}の時間ごとのグラフ`}>
        {/* Feel levels behind the lines. */}
        {metricId === "feel" &&
          ranges.map(({ from, to, color }, i) => {
            if (to <= lo || from >= hi) return null;
            const top = yOf(Math.min(hi, to));
            const bottom = yOf(Math.max(lo, from));
            return <rect key={i} x={left} width={Math.max(0, plotW)} y={top} height={Math.max(0, bottom - top)} fill={color} opacity={0.14} />;
          })}
        {metricId === "feel" &&
          guides?.map((v, i) =>
            v > lo && v < hi ? <line key={`g${i}`} x1={left} x2={left + plotW} y1={yOf(v)} y2={yOf(v)} className="chart-guide-shared" /> : null,
          )}
        <defs>
          <ForecastHatch id="fc-hours" />
        </defs>
        {/* 気温の下がり（WPE M3b）：面は塗らず、グラフの上の端に細い区間の印（該当＝塗り、判定できない＝点線の枠。2 段なので重なっても両方見える） */}
        {fallBands?.map((b) => (
          <rect
            key={`${b.kind}-${b.from}`}
            data-fall={b.kind}
            x={xOf(b.from)}
            width={Math.max(0, xOf(b.to) - xOf(b.from))}
            y={PAD.top + (b.kind === "fall" ? 0 : 6)}
            height={4}
            className={b.kind === "fall" ? "chart-fall" : "chart-fall-unknown"}
          />
        ))}
        {/* Forecast hours (of either day): hatched, 予報 over the first of them. 観測の時間で値を予報から借りた時間（日射）も
            同じ網（値が予報から来た印）で、名前は「補完」（12/4 潜在バグ監査 B。dayDetail.ts hourHatch）。 */}
        {hatchRuns(main, second).map(({ hour: h, kind, first }) => (
          <g key={`fc-${h}`} data-hatch={kind}>
            {/* 「いま」を含む時間は、いまから先だけが予報（比べる日が予報の時間なら、その時間の全部）。 */}
            <rect x={xOf(fcFrom(h))} width={Math.max(0, xOf(h) - xOf(fcFrom(h)))} y={PAD.top} height={H - PAD.top - PAD.bottom} fill="url(#fc-hours)" className="chart-forecast" />
            {first && (
              <text x={xOf(fcFrom(h)) + 4} y={PAD.top + 12} className="chart-forecast-label">
                {kind === "lent" ? "補完" : "予報"}
              </text>
            )}
          </g>
        ))}
        {/* Night and twilight are read from the 太陽 strip's sky under the plot, not shaded here (#151:
            the face of a graph carries the forecast hatching only). */}
        {/* The 太陽 strip: the sky's colour every 10 minutes (as in 明るさと空), the sun's height over it. */}
        {skyStops && (
          <>
            {/* Two gradients (overhead above, low over the land below), one stop per 10 minutes. */}
            <defs>
              {(["zenith", "horizon"] as const).map((k) => (
                <linearGradient key={k} id={`${skyId}-${k}`} gradientUnits="userSpaceOnUse" x1={xOf(0)} x2={xOf(24)} y1={0} y2={0}>
                  {skyStops.map((st, j) => (
                    <stop key={`${st.at}-${j}`} offset={st.at} stopColor={st.c[k]} />
                  ))}
                </linearGradient>
              ))}
            </defs>
            <rect x={xOf(0)} width={Math.max(0, xOf(24) - xOf(0))} y={stripTop} height={(stripBottom - stripTop) / 2} fill={`url(#${skyId}-zenith)`} />
            <rect x={xOf(0)} width={Math.max(0, xOf(24) - xOf(0))} y={(stripTop + stripBottom) / 2} height={(stripBottom - stripTop) / 2} fill={`url(#${skyId}-horizon)`} />
          </>
        )}
        {/* Over the sky, the sun's line (the primary ink) rides on a dark edge (#173: on a clear noon sky white alone
            stood only 1.5–2.8 : 1 from it; with the edge it reads on every sky). */}
        {/* 空の色の上は、テーマによらず暗い地に合わせた色（#241、11/20）。 */}
        <g style={skyStops ? (onSkyVars() as CSSProperties) : undefined}>
          {sunPath && skyStops && <path d={sunPath} className="day-sun-casing" />}
          {sunPath && <path d={sunPath} className={skyStops ? "day-sun over-sky" : "day-sun"} />}
        </g>
        {/* The five parts of the day (by the sun's height), named along the top. */}
        {day.parts.map((p) => {
          const from = clip(p.from);
          const to = clip(p.to);
          if (to - from < 0.2) return null;
          return (
            <g key={p.id}>
              <line x1={xOf(from)} x2={xOf(from)} y1={plotTop} y2={plotBottom} className="day-band-edge" />
              {/* 夜のはじめ（3時間、2026-11-30 の名前）は帯より名前が長いので、帯の始まりから右へ書く（右は名前の無い時間）。 */}
              <text
                x={p.id === "night" ? xOf(from) + 2 : xOf((from + to) / 2)}
                y={plotTop - 6}
                textAnchor={p.id === "night" ? "start" : "middle"}
                className="day-band-label"
              >
                {p.label}
              </text>
            </g>
          );
        })}
        {day.parts.at(-1)!.to < 1440 && <line x1={xOf(day.parts.at(-1)!.to / 60)} x2={xOf(day.parts.at(-1)!.to / 60)} y1={plotTop} y2={plotBottom} className="day-band-edge" />}

        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={w - PAD.right} y1={yOf(t)} y2={yOf(t)} className="chart-grid" />
            {/* A tick the value tag would sit on gives way to it (16.0 over 15). */}
            {!(tagY != null && Math.abs(yOf(t) - tagY) < 13) && (
              <text x={left - 6} y={yOf(t) + 4} className="chart-tick" textAnchor="end">
                {tickLabel(t)}
              </text>
            )}
          </g>
        ))}
        {/* The unit once, above the axis. */}
        <text x={2} y={PAD.top - 6} className="chart-unit">
          {metric.unit === "h" ? "時間" : metric.unit}
        </text>

        {now && (
          <g>
            <line x1={xOf(now.t)} x2={xOf(now.t)} y1={PAD.top} y2={H - PAD.bottom} className="day-now" />
            <text x={xOf(now.t) + (now.t > 23 ? -3 : 3)} y={H - PAD.bottom - 4} textAnchor={now.t > 23 ? "end" : "start"} className="day-now-label">
              今
            </text>
          </g>
        )}
        {metric.chart === "bar" ? (
          <rect x={xOf(hour - 1)} width={Math.max(0, step)} y={PAD.top} height={H - PAD.top - PAD.bottom} className="day-cursor-bar" />
        ) : (
          <GuideLines
            x={xOf(picked.hour)}
            top={PAD.top}
            bottom={H - PAD.bottom}
            left={left}
            points={picked.v != null ? [{ y: yOf(picked.v), color, label: formatDetail(picked.v, metric) }] : []}
          />
        )}

        {metric.chart === "bar" ? (
          <>
            {second && bars(second, color, true, d.other)}
            {bars(main, color, false, d.main)}
            {avgOther && averageTicks(avgOther, true, d.avgOther)}
            {avgMain && averageTicks(avgMain, false, d.avgMain)}
          </>
        ) : (
          <>
            {air && line(air, lineLook("target", color, { kind: "reference" }))}
            {(
              [
                ["avgOther", avgOther, lineLook("compare", color, { kind: "reference", dimmed: d.avgOther })],
                ["avgMain", avgMain, lineLook("target", color, { kind: "reference", dimmed: d.avgMain })],
                ["other", second, lineLook("compare", color, { dimmed: d.other })],
                ["main", withNow(main, now), lineLook("target", color, { dimmed: d.main })],
              ] as [LineId, HourPoint[] | null | undefined, LineLook][]
            )
              .filter(([, pts]) => pts)
              .sort(([a], [b]) => under(a) - under(b))
              .map(([k, pts, look]) => (
                <g key={k}>{line(pts!, look)}</g>
              ))}
            {/* 気象庁の予報：白抜きの菱形と値（線の色、形で「予報の点」と分かる）。 */}
            {(jma ?? []).map((p) => (
              <g key={`jma${p.hour}`} className="chart-jma">
                <path d={DIAMOND(4.5)} transform={`translate(${xOf(p.hour)} ${yOf(p.v)})`} style={{ stroke: color }} />
                <text x={Math.min(xOf(p.hour), xOf(24) - 6)} y={yOf(p.v) - 8} textAnchor="middle" style={{ fill: color }} className="chart-jma-label">
                  {p.v}
                </text>
              </g>
            ))}
            {[main, ...(second ? [second] : [])].map((s, k) => {
              const p = k ? s[hour - 1] : picked;
              const c = (k ? d.other : d.main) ? LINE.dimmed : color;
              return p?.v == null ? null : (
                <circle key={k} cx={xOf(p.hour)} cy={yOf(p.v)} r={3.6} fill={k ? "var(--surface-base)" : c} stroke={c} opacity={k ? 0.8 : 1} />
              );
            })}
          </>
        )}

        {/* The strip's name in the axis column (with › : it opens 太陽), and the highest point beside the peak. */}
        <text x={left - 12} y={stripBottom - 3} textAnchor="end" className="day-sun-name">
          太陽
        </text>
        <path d={`M${left - 9} ${stripBottom - 11}l3.5 3.5-3.5 3.5`} className="day-sun-chevron" />
        {/* The highest point, under the peak (the line is open, so nothing runs through it). */}
        {/* 帯の上の文字も空の上なので、空の帯があるときはテーマによらず暗い地に合わせた色（#241、11/20）。 */}
        <g style={skyStops ? (onSkyVars() as CSSProperties) : undefined}>
        <text x={xOf(day.edges.noon / 60)} y={stripBottom - 2} textAnchor="middle" className="day-sun-label">
          南中 {Math.round(day.edges.noonAltitude)}°
        </text>
        {/* Said on the strip itself (#173): its sky is drawn from the day's weather, not seen. At the
            right end, over the night, clear of 南中 under the peak. */}
        <text x={xOf(24) - 4} y={stripBottom - 2} textAnchor="end" className="day-sun-label day-sun-model">
          空は模式
        </text>
        </g>
        {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => (
          <text key={h} x={xOf(h)} y={H + SUN_H - 8} textAnchor="middle" className="chart-x">
            {h}
          </text>
        ))}
      </svg>
      {/* The 太陽 strip opens the sheet: a real button laid over it (VoiceOver and keys reach it).
          32 high from the plot's foot down, over the strip and the hours' row, never the plot. */}
      {onSun && (
        <button
          type="button"
          className="day-sun-button"
          style={{ top: plotBottom }}
          aria-label="太陽：日の出・日の入りと薄明の時刻を開く（帯の色はその日の空の模式）"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onSun}
        />
      )}
      {bandWx && (
        <div className="band-wx" {...wxPress} aria-label="時刻ごとの天気（その前後1時間。上が対象日、下が比較日。下に点のあるものは日照と降水からの推定、点線は予報）">
          {/* Each row named in the axis column: 対象 above, 比較 below. */}
          <span className="band-wx-name main" style={{ width: left - 13 }}>対象</span>
          {bandWx.other && <span className="band-wx-name other" style={{ width: left - 13 }}>比較</span>}
          {WX_TICKS.map((h, i) => (
            <span key={h} className="band-wx-cell" style={{ left: xOf(h) }}>
              <BandWeatherIcons
                main={bandWx.main[i]}
                other={bandWx.other?.[i] ?? null}
                night={isNightAt(h, { rise, set })}
                otherNight={!!otherSun && isNightAt(h, otherSun)}
                dates={bandDates}
              />
            </span>
          ))}
        </div>
      )}
      {windDirs && (
        <div className={windDirs.other ? "band-wind two" : "band-wind"} role="img" aria-label="1時間ごとの風向（矢印は風の吹いていく向き、丸は静穏。上が対象日、下が比較日）">
          <span className="band-wx-name main" style={{ width: left - 13 }}>風向</span>
          {(windDirs.other ? [windDirs.main, windDirs.other] : [windDirs.main]).map((dirs, row) =>
            dirs.map((d, i) =>
              d == null ? null : (
                <span key={`${row}-${i}`} className={row ? "band-wind-cell other" : "band-wind-cell"} style={{ left: xOf(i + 1) }}>
                  {d === "calm" ? (
                    <svg viewBox="-5 -5 10 10" aria-hidden>
                      <circle r={2.5} />
                    </svg>
                  ) : (
                    <svg viewBox="-5 -5 10 10" aria-hidden style={{ transform: `rotate(${d + 180}deg)` }}>
                      <path d="M0 4 L0 -3.2 M-2.4 -0.8 L0 -3.6 L2.4 -0.8" />
                    </svg>
                  )}
                </span>
              ),
            ),
          )}
        </div>
      )}
    </div>
  );
}
