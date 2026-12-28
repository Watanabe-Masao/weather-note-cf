// 1978 年からの中で言う札（12/28 渡辺さん「3つとも作る」）。文も図の点も Worker が決めた物で、ここは描くだけ。
// 季節の始まり：伝えたいことは「昨日が、今季はじめての冬日」。だから、いちばん上にその一言（言いたいことだけ項目の色）→
// 1978 年からの年ごとのはじめての日を点で並べ、昨日をその中に縦の線で置く（いつもの年より早いか遅いかは、言わずに図で見せる）→ 点が何かの 1 行。
import type { SaidCard } from "../../../shared/cardWire";
import { daysBetween } from "../../../shared/dates";
import { type Plotted, readPlotted } from "../../../shared/plotted";
import { pastSourceSaid, yearDotNowSaid } from "../../../shared/words/plotDay";
import { seasonMonthSaid } from "../../../shared/words/seasonTemp";
import { FIGURE } from "../../design/figure";
import { DATA, lineLook } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { Frame, share } from "../figures/figures";
import { SaidText } from "../SaidText";

const F = FIGURE.yearDots;
/** 季節の数え始めの日（目盛りにする、うるう日のある 1 年）と色の名前（札の名前で決まる）。 */
const SIDES = { firstCold: { start: "2023-08-01", color: "cold" }, firstWarm: { start: "2024-01-01", color: "hot" } } as const;
type FirstCard = SaidCard & { card: keyof typeof SIDES };
export const isFirst = (c: SaidCard): c is FirstCard => c.card in SIDES;
const MONTHS = Array.from({ length: 12 }, (_, i) => `${String(i + 1).padStart(2, "0")}-01`);

/** 年ごとのはじめての日の点の並び（同じころの年は上に積む）と、昨日の縦の線。 */
export function YearDots({ figure, start, color, label }: { figure: Plotted; start: string; color: string; label: string }) {
  const { points } = readPlotted(figure);
  /** 数え始めから何日目か（どの年の日も、目盛りの 1 年の同じ月日に置く）。 */
  const at = (md: string) => daysBetween(start, `${md >= start.slice(5) ? start.slice(0, 4) : "2024"}-${md}`).length;
  const past = points.slice(0, -1).map((p) => at(p.date.slice(5)));
  const now = points.at(-1)!;
  const all = [...past, at(now.date.slice(5))];
  const scale = { lo: Math.min(...all) - F.pad, hi: Math.max(...all) + F.pad };
  return (
    <Frame size="l" label={label} kind="year-dots" height={F.height}>
      {(g) => {
        const x = (d: number) => g.x0 + share(d, scale) * (g.x1 - g.x0);
        const cols = past.map((d) => Math.round(x(d) / F.step));
        const count = (i: number) => cols.slice(0, i).filter((k) => k === cols[i]).length;
        // 同じころの年が多くて昨日の字に届く日は、縦の間を詰める
        const rise = Math.min(F.step, (F.axis - F.line) / (Math.max(...cols.map((_, i) => count(i))) + 1));
        const nx = x(at(now.date.slice(5)));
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
              <SaidText said={yearDotNowSaid(now.date)} />
            </text>
            {MONTHS.filter((md) => at(md) > scale.lo && at(md) < scale.hi).map((md) => (
              <text key={md} x={x(at(md))} y={F.axis + F.tick} textAnchor={x(at(md)) > g.x1 - F.tick ? "end" : x(at(md)) < g.x0 + F.tick ? "start" : "middle"} className="chart-tick">
                <SaidText said={seasonMonthSaid(`2000-${md}`)} />
              </text>
            ))}
          </>
        );
      }}
    </Frame>
  );
}

export function FirstTile({ card }: { card: FirstCard }) {
  const { start, color: name } = SIDES[card.card];
  const color = DATA[name];
  return (
    <div className="nw-tile" data-key="first">
      <FactCard
        wide
        tone={color}
        label="季節の始まり"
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
        {...(card.figure ? { figure: <YearDots figure={card.figure} start={start} color={color} label="1978年からの、年ごとのはじめての日と、昨日" /> } : {})}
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
