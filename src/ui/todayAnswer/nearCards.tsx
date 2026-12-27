// 今日のページ「前後の日と比べて」の札の図（12/19 渡辺さん「伝えたいことが主役。その一言をいちばん伝えやすくする形を必然として」）。
// 札ごとに 1 つの伝えたいこと：雨＝しばらく降っていない（数珠）、最高＝暖かさの波（3 点の線）、最低＝今冬いちばんの冷え込みに近い（今冬の線と記録の線）。
// 質感は 1 日の流れの図（src/ui/day/DayCurve.tsx）と同じ：線の下を色で満たす（面の色との color-mix の縦のぼかし）、端と角は丸、
// 見込み・予報は点線と白抜きの点、図の中の数は .day-curve-num、日付は .chart-tick。値と言葉は呼ぶ側が正本から渡す（ここでは作らない）。
import { useId } from "react";
import { formatNumber } from "../../../shared/numbers";
import type { Said } from "../../../shared/said";
import { UNIT } from "../../design/format";
import { FIGURE } from "../../design/figure";
import { lineLook } from "../../design/tokens";
import { Frame, share, type FigureScale } from "../figures/figures";
import { linePath, numbersAt, underLineAt } from "../figures/scale";
import { SaidText } from "../SaidText";
import { WeatherIcon } from "../WeatherIcon";

const mix = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, var(--surface-inset))`;
const f1 = (v: number) => formatNumber(v, 1);
const D = FIGURE.dayCurve;

/** 線の下を満たす縦のぼかし（上が項目の色、下が面の色）。 */
export function Area({ id, color }: { id: string; color: string }) {
  return (
    <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stopColor={mix(color, D.area[0])} />
      <stop offset="1" stopColor={mix(color, D.area[1])} />
    </linearGradient>
  );
}

// ---- 一言 ------------------------------------------------------------------------------------------

/** 札の一言（答えの段）：文は 1 行の大きさのまま、数だけ太く大きく項目の色に（2 行まで）。文は呼ぶ側が言葉の層から渡す。 */
export function Say({ text }: { text: string }) {
  const parts = text.split(/(\d+(?:\.\d+)?)/);
  return (
    <span className="nw-say">
      {parts.map((t, i) => (i % 2 === 1 ? <b key={i}>{t}</b> : t))}
    </span>
  );
}

// ---- 雨：数珠 ----------------------------------------------------------------------------------------

export interface Bead {
  /** 雨の日（左端）・数えた乾いた日・分からない日。 */
  role: "edge" | "counted" | "unknown";
  /** 字（左端の日付、右端の「昨日」）。 */
  label?: string;
}

/** 最後に降った日から昨日までを 1 日 1 粒。左端は雨の粒（雨の色）、乾いた日は細い枠、右端（昨日）だけ濃い枠。長く続くほど列が伸びる。 */
export function RainBeads({ beads, color, label }: { beads: readonly Bead[]; color: string; label: string }) {
  const H = 56;
  return (
    <Frame size="l" label={label} kind="beads" height={H}>
      {(g) => {
        const n = beads.length;
        const gap = n > 1 ? Math.min(48, (g.x1 - g.x0 - 16) / (n - 1)) : 0;
        const x0 = g.x0 + 8;
        const y = 20;
        const xOf = (i: number) => x0 + gap * i;
        const r = Math.min(8, Math.max(4, gap / 3));
        return (
          <>
            {n > 1 && <line x1={xOf(0)} x2={xOf(n - 1)} y1={y} y2={y} className="fig-track" />}
            {beads.map((b, i) =>
              b.role === "edge" ? (
                <g key={i} data-bead="rain" transform={`translate(${xOf(i) - 11},${y - 11})`}>
                  <circle cx={11} cy={11} r={13} className="fig-hollow" />
                  <WeatherIcon wx="rain" size={22} />
                </g>
              ) : (
                <circle key={i} data-bead={b.role} cx={xOf(i)} cy={y} r={r} className="fig-hollow nw-bead" data-last={i === n - 1 || undefined} strokeDasharray={b.role === "unknown" ? FIGURE.dash.none : undefined} />
              ),
            )}
            {beads.map(
              (b, i) =>
                b.label && (
                  <text key={`t${i}`} x={xOf(i)} y={H - 4} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} dx={i === 0 ? -r : i === n - 1 ? r : 0} className="chart-tick" fill={b.role === "edge" ? color : undefined}>
                    {b.label}
                  </text>
                ),
            )}
          </>
        );
      }}
    </Frame>
  );
}

// ---- 最高：3 点の線 -----------------------------------------------------------------------------------

export interface FlowPoint {
  /** 下の字（昨日・今日 見込み・明日 予報）。 */
  name: string;
  v: number | null;
  /** 観測（塗りの点と実線）か、見込み・予報（白抜きの点と点線）か。 */
  known: boolean;
}

/** 昨日・今日・明日の日の最高を 1 本の線で。縦の範囲は最小の幅（minSpan）を取り、差の小さい日を大げさに見せない。 */
export function WarmthFlow({ points, color, minSpan = 5, label }: { points: readonly FlowPoint[]; color: string; minSpan?: number; label: string }) {
  const area = useId();
  const H = 132;
  const top = D.top;
  const floor = H - 30;
  const vs = points.flatMap((p) => (p.v == null ? [] : [p.v]));
  const lo0 = Math.min(...vs);
  const hi0 = Math.max(...vs);
  const pad = Math.max(0, minSpan - (hi0 - lo0)) / 2;
  const scale: FigureScale = { lo: lo0 - pad, hi: hi0 + pad };
  const look = lineLook("target", color);
  return (
    <Frame size="l" label={label} kind="warmth" height={H}>
      {(g) => {
        const n = points.length;
        const step = (g.x1 - g.x0) / n;
        const xOf = (i: number) => g.x0 + step * (i + 0.5);
        const placed = (bottom: number) => points.map((p, i) => (p.v == null ? null : { i, x: xOf(i), y: bottom - share(p.v, scale) * (bottom - top) }));
        const numbers = (ps: ReturnType<typeof placed>) => {
          const there = ps.filter((p) => p != null);
          const lines = ps.slice(1).flatMap((p, k) => (p && ps[k] ? [[ps[k], p]] : []));
          const spots = numbersAt(there.map((p) => (p.i === 1 ? { ...p, half: FIGURE.curveNum.halfUnit } : p)), lines, g);
          return new Map(there.map((p, k) => [p.i, spots[k]!]));
        };
        // 谷の日の数を点の下に置くときは、下の日の字に当たらないように、線全体をその分だけ上げる。
        const flat = placed(floor);
        const pts = [...numbers(flat).values()].some((t) => t.moved) ? placed(floor - FIGURE.curveNum.lift) : flat;
        const at = numbers(pts);
        const seg = pts.slice(1).map((p, k) => [pts[k], p] as const);
        const known = pts.filter((p): p is NonNullable<typeof p> => p != null);
        return (
          <>
            <defs>
              <Area id={area} color={color} />
            </defs>
            {known.length > 1 && <path d={`${linePath(known, false)}L${known[known.length - 1].x},${floor + 8}L${known[0].x},${floor + 8}Z`} fill={`url(#${area})`} />}
            {seg.map(([a, b], k) => a && b && <path key={k} data-line={points[k + 1]!.known ? "observed" : "forecast"} d={linePath([a, b], false)} fill="none" stroke={color} strokeWidth={look.strokeWidth} strokeDasharray={points[k + 1]!.known ? undefined : FIGURE.dash.none} strokeLinecap="round" />)}
            {pts.map((p, i) => {
              const pt = points[i]!;
              if (!p || pt.v == null) return null;
              return (
                <g key={i} data-point={pt.known ? "observed" : "forecast"}>
                  {pt.known ? <circle cx={p.x} cy={p.y} r={D.now} fill={color} /> : <circle cx={p.x} cy={p.y} r={D.now} className="fig-hollow" stroke={color} strokeWidth={look.strokeWidth} />}
                  <text x={at.get(i)!.x} y={at.get(i)!.y} textAnchor={at.get(i)!.anchor} className="day-curve-num" fill="var(--ink-primary)">
                    {f1(pt.v)}
                    {i === 1 && <tspan className="nw-unit">{UNIT.temp}</tspan>}
                  </text>
                </g>
              );
            })}
            {points.map((p, i) => (
              <text key={`n${i}`} x={xOf(i)} y={H - 4} textAnchor="middle" className="chart-tick">
                {p.name}
              </text>
            ))}
          </>
        );
      }}
    </Frame>
  );
}

// ---- 最低：今冬の線と記録 ------------------------------------------------------------------------------

/** 図の右に空ける幅（対象の日の名前「今日ここまで」・値・括弧・残りの数）と、名前と値の行の間。 */
const LOW_SIDE = 78;
const LOW_LINE = 16;
/** 「今冬いちばん -10.5℃（12/26）」（いちばん長いとき）の字の幅。文の中身は送る所しか読めないので、幅は決めておく。 */
const LOW_RECORD = 156;

/** 今冬の毎日の最低を線で、いちばん低い値に横線。対象の日の点を強め、横線までの残りを括弧と数で。線から横線までを色で満たす。 */
export function WinterLow({ values, color, record, target, gap, startLabel, label }: {
  /** 今冬の始まりから対象の日までの最低（null は値が無い：線を切る）。 */
  values: readonly (number | null)[];
  color: string;
  /** 記録（期間のいちばん低い値）の番号・見せる値・字。 */
  record: { i: number; v: number; said: Said };
  /** 対象の日（強める点）の番号と名前。 */
  target: { i: number; name: string };
  /** 横線までの残り（見せる差の字。null は括弧を書かない：並んだ・下回った）。 */
  gap: Said | null;
  startLabel: string;
  label: string;
}) {
  const area = useId();
  const H = 136;
  const top = D.top + 4;
  const floor = H - 34;
  const vs = values.flatMap((v) => (v == null ? [] : [v]));
  const scale: FigureScale = { lo: Math.min(...vs) - 0.5, hi: Math.max(...vs, record.v + 5) };
  const look = lineLook("target", color);
  return (
    <Frame size="l" label={label} kind="winter-low" height={H}>
      {(g) => {
        const n = values.length;
        const right = g.x1 - LOW_SIDE;
        const xOf = (i: number) => g.x0 + (n > 1 ? (i / (n - 1)) * (right - g.x0) : 0);
        const yOf = (v: number) => floor - share(v, scale) * (floor - top);
        const runs: { x: number; y: number }[][] = [];
        let run: { x: number; y: number }[] = [];
        values.forEach((v, i) => {
          if (v == null) {
            if (run.length) runs.push(run);
            run = [];
          } else run.push({ x: xOf(i), y: yOf(v) });
        });
        if (run.length) runs.push(run);
        const ry = yOf(record.v);
        const tv = values[target.i];
        const tx = xOf(target.i);
        const ty = tv == null ? null : yOf(tv);
        const at = underLineAt({ width: LOW_RECORD, under: D.text + 4, x0: g.x0, right, at: xOf(record.i), y: ry, fall: ty != null && ty > ry ? { x: xOf(target.i - 1), y: ty } : null });
        // 対象の日の名前と値は 2 段（1 段だと「今日ここまで」と値が右の場所に入りきらない）。括弧があるときは括弧の上、無いときは点の高さに。
        const nameY = ty == null ? 0 : gap != null ? ty - 10 - LOW_LINE : ty - 3;
        return (
          <>
            <defs>
              <Area id={area} color={color} />
            </defs>
            {runs.map((r, k) => r.length > 1 && <path key={`a${k}`} d={`${linePath(r)}L${r[r.length - 1].x},${ry}L${r[0].x},${ry}Z`} fill={`url(#${area})`} />)}
            <line data-record x1={g.x0} x2={right + 6} y1={ry} y2={ry} stroke={color} style={{ strokeWidth: "var(--stroke-hair)" }} strokeDasharray={FIGURE.dash.tick} />
            {runs.map((r, k) => (r.length > 1 ? <path key={`l${k}`} d={linePath(r)} fill="none" stroke={color} strokeWidth={look.strokeWidth} strokeLinecap="round" strokeLinejoin="round" /> : <circle key={`p${k}`} cx={r[0].x} cy={r[0].y} r={look.strokeWidth} fill={color} />))}
            <circle cx={xOf(record.i)} cy={ry} r={D.dot} fill={color} />
            <text x={at.x} y={at.y} textAnchor="middle" className="day-curve-rain" fill={color}>
              <SaidText said={record.said} />
            </text>
            {ty != null && tv != null && (
              <g data-target>
                <circle cx={tx} cy={ty} r={D.now} className="fig-hollow" stroke="var(--ink-primary)" strokeWidth={look.strokeWidth} />
                <text x={tx + 10} y={nameY} className="chart-tick">
                  {target.name}
                </text>
                <text x={tx + 10} y={nameY + LOW_LINE} className="day-curve-num" fill="var(--ink-primary)">
                  {f1(tv)}
                </text>
                {gap != null && (
                  <g data-gap>
                    <path d={`M${tx + 10},${ty}h8M${tx + 14},${ty}V${ry}M${tx + 10},${ry}h8`} stroke="var(--ink-primary)" style={{ strokeWidth: "var(--stroke-focus)" }} fill="none" strokeLinecap="round" />
                    <text x={tx + 24} y={(ty + ry) / 2 + 5} className="day-curve-num" fill="var(--ink-primary)">
                      <SaidText said={gap} />
                    </text>
                  </g>
                )}
              </g>
            )}
            <text x={g.x0} y={12} className="chart-tick">
              {startLabel}
            </text>
          </>
        );
      }}
    </Frame>
  );
}
