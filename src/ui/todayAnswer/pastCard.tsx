// 1978 年からの中で言う札（12/28 渡辺さん「3つとも作る」）。文も図の点も Worker が決めた物で、ここは描くだけ。
// 季節の始まり：伝えたいことは「昨日が、今季はじめての冬日」。だから、いちばん上にその一言（言いたいことだけ項目の色）→
// 1978 年からの年ごとのはじめての日を点で並べ、昨日をその中に縦の線で置く（いつもの年より早いか遅いかは、言わずに図で見せる）→ 点が何かの 1 行。
import type { ReactNode } from "react";
import type { SaidCard } from "../../../shared/cardWire";
import { daysBetween } from "../../../shared/dates";
import { formatNumber } from "../../../shared/numbers";
import { type Plotted, readPlotted } from "../../../shared/plotted";
import type { Said } from "../../../shared/said";
import { pastSourceSaid, yearDotDegreeSaid, yearDotNowSaid, yearDotRainSaid } from "../../../shared/words/plotDay";
import { seasonMonthSaid } from "../../../shared/words/seasonTemp";
import { FIGURE } from "../../design/figure";
import { DATA, lineLook } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { type FigureScale, Frame, share } from "../figures/figures";
import { niceScale } from "../figures/scale";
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
        // 近い年が多くて昨日の字に届く日は、縦の間を詰める
        const rise = Math.min(F.step, (F.axis - F.line) / (Math.max(...cols.map((_, i) => count(i))) + 1));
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
export function ValueDots({ figure, unit, color, label }: { figure: Plotted; unit: "℃" | "mm"; color: string; label: string }) {
  const all = readPlotted(figure).points.map((p) => p.v);
  const { scale, ticks } = niceScale(Math.min(...all), Math.max(...all));
  const now = all.at(-1)!;
  // 単位は左の端の目盛りだけに付ける（全部や右の端に付けると、幅 320 で隣の字と重なる）
  return <DotStrip past={all.slice(0, -1)} now={now} scale={scale} ticks={ticks.map((t, i) => ({ at: t, text: `${formatNumber(t, 0)}${i === 0 ? unit : ""}` }))} name={unit === "mm" ? yearDotRainSaid(now) : yearDotDegreeSaid(now)} color={color} label={label} />;
}

/** 1978 年からの中で言う札の共通の形：札の名前と印 → 前置きと言いたいこと → 点の図 → 根拠の行。 */
function PastTile({ card, id, label, color, figure }: { card: SaidCard; id: string; label: string; color: string; figure: ReactNode }) {
  return (
    <div className="nw-tile" data-key={id}>
      <FactCard
        wide
        tone={color}
        label={label}
        tag={
          <span className="nw-src">
            <SaidText said={pastSourceSaid} />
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
