// 1978 年からの中で言う札（12/28 渡辺さん「3つとも作る」）。文も図の点も Worker が決めた物で、ここは描くだけ。
// 季節の始まり：伝えたいことは「昨日が、今季はじめての冬日」。だから、いちばん上にその一言（言いたいことだけ項目の色）→
// 1978 年からの年ごとのはじめての日を点で並べ、昨日をその中に縦の線で置く（いつもの年より早いか遅いかは、言わずに図で見せる）→ 点が何かの 1 行。
import type { ReactNode } from "react";
import type { SaidCard } from "../../../shared/cardWire";
import { daysBetween } from "../../../shared/dates";
import { formatNumber } from "../../../shared/numbers";
import { type Plotted, readPlotted } from "../../../shared/plotted";
import type { Said } from "../../../shared/said";
import { dayBandSaid, degreeSaid, hourDegreeSaid, hourTickSaid, hourTopSaid, morningBandSaid, nightSourceSaid, pastSourceSaid, ydaySourceSaid, yearDotDegreeSaid, yearDotHoursSaid, yearDotNowSaid, yearDotRainSaid } from "../../../shared/words/plotDay";
import { seasonMonthSaid } from "../../../shared/words/seasonTemp";
import { FIGURE } from "../../design/figure";
import { DATA, lineLook } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { type FigureScale, Frame, share } from "../figures/figures";
import { linePath, niceScale } from "../figures/scale";
import { SaidText } from "../SaidText";

const F = FIGURE.yearDots;
/** 季節の数え始めの日（目盛りにする、うるう日のある 1 年）と色の名前（札の名前で決まる）。 */
const SIDES = { firstCold: { start: "2023-08-01", color: "cold" }, firstWarm: { start: "2024-01-01", color: "hot" } } as const;
type FirstCard = SaidCard & { card: keyof typeof SIDES };
export const isFirst = (c: SaidCard): c is FirstCard => c.card in SIDES;
const MONTHS = Array.from({ length: 12 }, (_, i) => `${String(i + 1).padStart(2, "0")}-01`);

/** 年ごとの点を横に並べ（近い年は上に積む）、昨日を縦の線と大きい点で置く。どこに置くか（at）と目盛りは呼ぶ側が渡す。 */
function DotStrip({ past, now, scale, ticks, name, color, label }: { past: readonly number[]; now: number; scale: FigureScale; ticks: readonly { at: number; text: ReactNode }[]; name: Said; color: string; label: string }) {
  return (
    <Frame size="l" label={label} kind="year-dots" height={F.height}>
      {(g) => {
        const x = (d: number) => g.x0 + share(d, scale) * (g.x1 - g.x0);
        const cols = past.map((d) => Math.round(x(d) / F.step));
        const count = (i: number) => cols.slice(0, i).filter((k) => k === cols[i]).length;
        // 近い年が多くて昨日の字に届く日は、縦の間を詰める（いちばん上の点の上の端が、昨日の線の上の端まで）
        const rise = Math.min(F.step, (F.axis - F.line - 2 * F.r - 2) / (Math.max(...cols.map((_, i) => count(i))) + 1));
        const nx = x(now);
        const anchor = nx < g.x0 + F.side ? "start" : nx > g.x1 - F.side ? "end" : "middle";
        return (
          <>
            <line x1={g.x0} x2={g.x1} y1={F.axis} y2={F.axis} stroke="var(--line-strong)" />
            {cols.map((c, i) => (
              <circle key={i} data-point="year" cx={c * F.step} cy={F.axis - F.r - 2 - rise * count(i)} r={F.r} fill="var(--ink-tertiary)" />
            ))}
            <line x1={nx} x2={nx} y1={F.line} y2={F.axis} stroke={color} strokeWidth={lineLook("target", color).strokeWidth} />
            <circle data-point="now" cx={nx} cy={F.axis} r={F.now} fill={color} />
            <text x={nx} y={F.name} textAnchor={anchor} className="chart-tick" style={{ fill: color, fontWeight: "var(--weight-bold)" }}>
              <SaidText said={name} />
            </text>
            {ticks.map((t) => (
              <text key={t.at} x={x(t.at)} y={F.axis + F.tick} textAnchor={x(t.at) > g.x1 - F.tick ? "end" : x(t.at) < g.x0 + F.tick ? "start" : "middle"} className="chart-tick">
                {t.text}
              </text>
            ))}
          </>
        );
      }}
    </Frame>
  );
}

/** 季節の始まり：年ごとのはじめての日を、月日の順に置く。 */
export function FirstDots({ figure, start, color, label }: { figure: Plotted; start: string; color: string; label: string }) {
  const { points } = readPlotted(figure);
  /** 数え始めから何日目か（どの年の日も、目盛りの 1 年の同じ月日に置く）。 */
  const at = (md: string) => daysBetween(start, `${md >= start.slice(5) ? start.slice(0, 4) : "2024"}-${md}`).length;
  const all = points.map((p) => at(p.date.slice(5)));
  const scale = { lo: Math.min(...all) - F.pad, hi: Math.max(...all) + F.pad };
  const ticks = MONTHS.map((md) => ({ at: at(md), text: <SaidText said={seasonMonthSaid(`2000-${md}`)} /> })).filter((t) => t.at > scale.lo && t.at < scale.hi);
  return <DotStrip past={all.slice(0, -1)} now={all.at(-1)!} scale={scale} ticks={ticks} name={yearDotNowSaid(points.at(-1)!.date)} color={color} label={label} />;
}
/** 1978 年からの順位：年ごとのいちばん高い（低い・多い）値を、値の順に置く。 */
export function ValueDots({ figure, unit, color, label }: { figure: Plotted; unit: "℃" | "mm" | "時間"; color: string; label: string }) {
  const all = readPlotted(figure).points.map((p) => p.v);
  const { scale, ticks } = niceScale(Math.min(...all), Math.max(...all));
  const now = all.at(-1)!;
  // 単位は左の端の目盛りだけに付ける（全部や右の端に付けると、幅 320 で隣の字と重なる）
  return <DotStrip past={all.slice(0, -1)} now={now} scale={scale} ticks={ticks.map((t, i) => ({ at: t, text: `${formatNumber(t, 0)}${i === 0 ? unit : ""}` }))} name={{ mm: yearDotRainSaid, "℃": yearDotDegreeSaid, 時間: yearDotHoursSaid }[unit](now)} color={color} label={label} />;
}

/** 1978 年からの中で言う札の共通の形：札の名前と印 → 前置きと言いたいこと → 点の図 → 根拠の行。 */
function PastTile({ card, id, label, color, figure, source = pastSourceSaid }: { source?: Said; card: SaidCard; id: string; label: string; color: string; figure: ReactNode }) {
  return (
    <div className="nw-tile" data-key={id}>
      <FactCard
        wide
        tone={color}
        label={label}
        tag={
          <span className="nw-src">
            <SaidText said={source} />
          </span>
        }
        answer={
          <span className="nw-past-say">
            <SaidText said={card.main} />
            {card.more.map((s, i) => (
              <b key={i}>
                <SaidText said={s} />
              </b>
            ))}
          </span>
        }
        {...(figure ? { figure } : {})}
        basis={
          <span className="nw-lines">
            {card.basis.map((s, i) => (
              <span key={i}>
                <SaidText said={s} />
              </span>
            ))}
          </span>
        }
      />
    </div>
  );
}

export function FirstTile({ card }: { card: FirstCard }) {
  const { start, color: name } = SIDES[card.card];
  const color = DATA[name];
  return <PastTile card={card} id="first" label="季節の始まり" color={color} figure={card.figure && <FirstDots figure={card.figure} start={start} color={color} label="1978年からの、年ごとのはじめての日と、昨日" />} />;
}

/** 順位の札の名前・色・単位（札の名前で決まる）。 */
const ITEMS = {
  sinceMax: { label: "最高気温", color: "hot", unit: "℃" },
  sinceMin: { label: "最低気温", color: "cold", unit: "℃" },
  sinceRain: { label: "雨の量", color: "rain", unit: "mm" },
} as const;
type SinceCard = SaidCard & { card: keyof typeof ITEMS };
export const isSince = (c: SaidCard): c is SinceCard => c.card in ITEMS;
/** 1978 年からの順位の札：伝えたいことは「昨日が、1978 年からいちばん高い」。だから、年ごとの値の点の中に昨日を置き、どれだけ離れているかを見せる。 */
export function SinceTile({ card }: { card: SinceCard }) {
  const { label, color: name, unit } = ITEMS[card.card];
  const color = DATA[name];
  return <PastTile card={card} id="since" label={label} color={color} figure={card.figure && <ValueDots figure={card.figure} unit={unit} color={color} label="1978年からの、年ごとの値と、昨日" />} />;
}

const H = FIGURE.hourBars;
const HOUR_TICKS = [0, 6, 12, 18, 24];
/** 昨日の 24 時間の雨の棒：強まった時間（印の付いた点）だけを雨の色にし、いちばん多い 1 時間に量の字を添える。どれに印を付けるかは Worker が決めた物。 */
function HourBars({ figure, color, label }: { figure: Plotted; color: string; label: string }) {
  const { points } = readPlotted(figure);
  const scale = { lo: 0, hi: Math.max(...points.map((p) => p.v)) };
  return (
    <Frame size="l" label={label} kind="hour-bars" height={H.height}>
      {(g) => {
        const step = (g.x1 - g.x0) / points.length;
        return (
          <>
            <line x1={g.x0} x2={g.x1} y1={H.axis} y2={H.axis} stroke="var(--line-strong)" />
            {points.map((p, i) => {
              const h = share(p.v, scale) * H.rise;
              const mid = g.x0 + step * (i + 0.5);
              return (
                <g key={i}>
                  <rect data-point={p.mark ?? "hour"} x={g.x0 + step * i + H.gap / 2} width={step - H.gap} y={H.axis - h} height={h} rx={H.radius} fill={p.mark ? color : "var(--ink-tertiary)"} />
                  {(p.mark === "top" || p.mark === "only") && (
                    <text x={mid} y={H.name} textAnchor={mid < g.x0 + H.side ? "start" : mid > g.x1 - H.side ? "end" : "middle"} className="chart-tick" style={{ fill: color, fontWeight: "var(--weight-bold)" }}>
                      <SaidText said={hourTopSaid(p.v, p.mark)} />
                    </text>
                  )}
                </g>
              );
            })}
            {HOUR_TICKS.map((t) => (
              <text key={t} x={g.x0 + step * t} y={H.axis + H.tick} textAnchor={t === 0 ? "start" : t === points.length ? "end" : "middle"} className="chart-tick">
                <SaidText said={hourTickSaid(t)} />
              </text>
            ))}
          </>
        );
      }}
    </Frame>
  );
}
/** 雨の降り方の札（12/29 渡辺さん「この形と条件で作る」）：伝えたいことは「昨日の雨が、いつ強まったか」。だから、その時間の棒だけに色を付ける。 */
export function RainShapeTile({ card }: { card: SaidCard }) {
  return <PastTile card={card} id="rainShape" label="雨の降り方" color={DATA.rain} source={ydaySourceSaid} figure={card.figure && <HourBars figure={card.figure} color={DATA.rain} label="昨日の1時間ごとの雨の量" />} />;
}

const L = FIGURE.dayLine;
/** 1 日の分の数（図の横の端）。 */
const DAY_MIN = 1440;
/** いつもの時間帯（時）と、その名前。札の名前で決まる（気象庁の予報の時間帯。文と印は Worker が決め、ここは帯を描くだけ。値は test/data/edge-time-card.test.ts が照らす）。 */
export const EDGES = {
  edgeMax: { label: "最高気温", color: "hot", band: dayBandSaid, from: 9, to: 18, up: true },
  edgeMin: { label: "最低気温", color: "cold", band: morningBandSaid, from: 0, to: 9, up: false },
} as const;
type EdgeCard = SaidCard & { card: keyof typeof EDGES };
export const isEdge = (c: SaidCard): c is EdgeCard => c.card in EDGES;
/** 昨日の気温の線：いつもの時間帯を帯にし、日の最高（最低）を塗りの点、帯の中のいちばんを白抜きの点で置く。 */
function DayLine({ figure, edge, color, label }: { figure: Plotted; edge: (typeof EDGES)[EdgeCard["card"]]; color: string; label: string }) {
  const { points } = readPlotted(figure);
  const vs = points.map((p) => p.v);
  const scale = { lo: Math.min(...vs), hi: Math.max(...vs) };
  return (
    <Frame size="l" label={label} kind="day-line" height={L.height}>
      {(g) => {
        const x = (min: number) => g.x0 + share(min, { lo: 0, hi: DAY_MIN }) * (g.x1 - g.x0);
        const placed = points.map((p) => ({ ...p, x: x(p.upTo!), y: L.bottom - share(p.v, scale) * (L.bottom - L.top) }));
        const [left, right] = [x(edge.from * 60), x(edge.to * 60)];
        return (
          <>
            <rect x={left} width={right - left} y={L.band} height={L.axis - L.band} rx={FIGURE.cell.radius} className="fig-band" />
            <text x={(left + right) / 2} y={L.name} textAnchor="middle" className="chart-tick">
              <SaidText said={edge.band} />
            </text>
            <line x1={g.x0} x2={g.x1} y1={L.axis} y2={L.axis} stroke="var(--line-strong)" />
            <path d={linePath(placed.filter((p) => p.mark !== "top"), false)} fill="none" stroke="var(--ink-tertiary)" strokeWidth={lineLook("target", color).strokeWidth} strokeLinejoin="round" />
            {placed.map((p, i) => {
              if (!p.mark) return null;
              const day = p.mark === "top";
              return (
                <g key={i}>
                  <circle data-point={p.mark} cx={p.x} cy={p.y} r={day ? L.now : L.r} {...(day ? { fill: color } : { className: "fig-hollow", stroke: "var(--ink-secondary)", strokeWidth: FIGURE.dot.compareStroke })} />
                  <text x={p.x} y={p.y + (edge.up ? -L.above : L.below)} textAnchor={p.x < g.x0 + L.side ? "start" : p.x > g.x1 - L.side ? "end" : "middle"} className="chart-tick" style={day ? { fill: color, fontWeight: "var(--weight-bold)" } : undefined}>
                    <SaidText said={degreeSaid(p.v)} />
                  </text>
                </g>
              );
            })}
            {HOUR_TICKS.map((t) => (
              <text key={t} x={x(t * 60)} y={L.axis + L.tick} textAnchor={t === 0 ? "start" : t * 60 === DAY_MIN ? "end" : "middle"} className="chart-tick">
                <SaidText said={hourTickSaid(t)} />
              </text>
            ))}
          </>
        );
      }}
    </Frame>
  );
}
/** いつもと違う時間に出た日の札（12/29 渡辺さん「2℃以上違う日だけ出す」）：伝えたいことは「昨日の最低は、朝の寒さではない」。だから、朝の帯の外に点があることを見せる。 */
export function EdgeTile({ card }: { card: EdgeCard }) {
  const edge = EDGES[card.card];
  const color = DATA[edge.color];
  return <PastTile card={card} id="edgeTime" label={edge.label} color={color} source={ydaySourceSaid} figure={card.figure && <DayLine figure={card.figure} edge={edge} color={color} label="昨日の10分ごとの気温" />} />;
}

/** 昨日の夕方から今朝までの気温の線：はじまりを白抜きの点、いちばん低い時刻を塗りの点で置く。 */
function NightLine({ figure, color, label }: { figure: Plotted; color: string; label: string }) {
  const { points } = readPlotted(figure);
  const vs = points.map((p) => p.v);
  const scale = { lo: Math.min(...vs), hi: Math.max(...vs) };
  const end = points.length - 1;
  return (
    <Frame size="l" label={label} kind="night-line" height={L.height}>
      {(g) => {
        const placed = points.map((p, i) => ({ ...p, x: g.x0 + share(i, { lo: 0, hi: end }) * (g.x1 - g.x0), y: L.bottom - share(p.v, scale) * (L.bottom - L.top) }));
        return (
          <>
            <line x1={g.x0} x2={g.x1} y1={L.axis} y2={L.axis} stroke="var(--line-strong)" />
            <path d={linePath(placed, false)} fill="none" stroke={color} strokeWidth={lineLook("target", color).strokeWidth} strokeLinejoin="round" />
            {placed.map((p, i) => {
              const low = p.mark === "top";
              if (!low && i > 0) return null;
              return (
                <g key={i}>
                  <circle data-point={low ? "top" : "start"} cx={p.x} cy={p.y} r={low ? L.now : L.r} {...(low ? { fill: color } : { className: "fig-hollow", stroke: "var(--ink-secondary)", strokeWidth: FIGURE.dot.compareStroke })} />
                  <text x={p.x} y={p.y + (low ? L.below : -L.above)} textAnchor={p.x < g.x0 + L.side ? "start" : p.x > g.x1 - L.side ? "end" : "middle"} className="chart-tick" style={low ? { fill: color, fontWeight: "var(--weight-bold)" } : undefined}>
                    <SaidText said={hourDegreeSaid(p.upTo!, p.v)} />
                  </text>
                </g>
              );
            })}
            {placed.map((p, i) => {
              // 端と、3 時間ごとの時刻（端の字と重なるものは除く）
              if (i !== 0 && i !== end && (p.upTo! % 3 !== 0 || i < 3 || i > end - 3)) return null;
              return (
                <text key={i} x={p.x} y={L.axis + L.tick} textAnchor={i === 0 ? "start" : i === end ? "end" : "middle"} className="chart-tick">
                  <SaidText said={hourTickSaid(p.upTo!)} />
                </text>
              );
            })}
          </>
        );
      }}
    </Frame>
  );
}
/** 夜の冷え方の札（12/29 渡辺さん「前の30日でいちばん下がった朝だけ」）：伝えたいことは「今朝にかけて、このごろの夜でいちばん下がった」。だから、夕方から朝までの下り坂を見せる。 */
export function NightFallTile({ card }: { card: SaidCard }) {
  return <PastTile card={card} id="nightFall" label="夜の冷え方" color={DATA.cold} source={nightSourceSaid} figure={card.figure && <NightLine figure={card.figure} color={DATA.cold} label="昨日の夕方から今朝までの1時間ごとの気温" />} />;
}

/** 寒暖差・日照・湿りの端の日の札の名前・色・単位（札の名前で決まる）。 */
const SPREADS = {
  spreadRange: { label: "寒暖差", color: "hot", unit: "℃" },
  spreadSun: { label: "日照時間", color: "sun", unit: "時間" },
  spreadDew: { label: "空気の湿り", color: "humidity", unit: "℃" },
} as const;
type SpreadCard = SaidCard & { card: keyof typeof SPREADS };
export const isSpread = (c: SaidCard): c is SpreadCard => c.card in SPREADS;
/** 伝えたいことは「昨日は、最近 5 年のこの時季のどの日よりも上（下）」。だから、日ごとの点の外に昨日があることを見せる。 */
export function SpreadTile({ card }: { card: SpreadCard }) {
  const { label, color: name, unit } = SPREADS[card.card];
  const color = DATA[name];
  return <PastTile card={card} id="spread" label={label} color={color} figure={card.figure && <ValueDots figure={card.figure} unit={unit} color={color} label="最近5年のこの時季の、日ごとの値と、昨日" />} />;
}
