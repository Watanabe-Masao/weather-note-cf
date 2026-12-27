// 最高気温の札のうち、続きが言える日の分（12/24 渡辺さん「見本の形でつなぐ」）。文も図の点も Worker が決めた物で、ここは描くだけ。
// 答えは 2 行：観測の部品（数だけ大きく）と、予報の部品。図は続いた日の全部（塗りの点と実線）と、この先の予報（白抜きの点と点線）。
import { useId } from "react";
import type { SaidCard } from "../../../shared/cardWire";
import { formatNumber } from "../../../shared/numbers";
import { type Plotted, readPlotted } from "../../../shared/plotted";
import { plotDaySaid, plotHowSaid, runSourceSaid } from "../../../shared/words/plotDay";
import { FIGURE } from "../../design/figure";
import { DATA, lineLook } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { Frame, share } from "../figures/figures";
import { linePath, numbersAt } from "../figures/scale";
import { SaidText } from "../SaidText";
import { Area } from "./nearCards";

const D = FIGURE.dayCurve;
const f1 = (v: number) => formatNumber(v, 1);
/** 縦の最小の幅（℃）。差の小さい日を大げさに見せない（WarmthFlow と同じ）。 */
const MIN_SPAN = 5;
/** 1 日の列がこれより狭い（続きの長い日・細い画面）と、数と日の字が隣と重なるので、字を間引く。点と線は間引かない。 */
const NARROW = 32;

export function RunFlow({ figure, color, label }: { figure: Plotted; color: string; label: string }) {
  const area = useId();
  const { day, points } = readPlotted(figure);
  const H = 148;
  const top = D.top + 2;
  const floor = H - 44;
  const dates = [...new Set(points.map((p) => p.date))];
  const vs = points.map((p) => p.v);
  const [lo, hi] = [Math.min(...vs), Math.max(...vs)];
  const pad = Math.max(0, MIN_SPAN - (hi - lo)) / 2;
  const look = lineLook("target", color);
  const line = { fill: "none", stroke: color, strokeWidth: look.strokeWidth, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <Frame size="l" label={label} kind="run-flow" height={H}>
      {(g) => {
        const step = (g.x1 - g.x0) / dates.length;
        const placed = (bottom: number) => points.map((p) => ({ ...p, x: g.x0 + step * (dates.indexOf(p.date) + 0.5), y: bottom - share(p.v, { lo: lo - pad, hi: hi + pad }) * (bottom - top) }));
        const narrow = step < NARROW;
        const now = dates.includes(day) ? dates.indexOf(day) : dates.length - 1;
        /** 狭いとき：字を出すのは、今日と明日と、今日から 1 日おきの日。数と日の字は同じ日に付ける（別の日の値に読めないように）。 */
        const named = (date: string) => !narrow || dates.indexOf(date) >= now || (now - dates.indexOf(date)) % 2 === 0;
        const both = (date: string) => points.some((p) => p.date === date && p.how === "observed") && points.some((p) => p.date === date && p.how === "forecast");
        /** 狭いとき、今日と明日の数は下と上に分ける。 */
        const under = (date: string) => narrow && dates.indexOf(date) === now && dates.length > now + 1;
        /** 数の字の場所（字を出す点だけ）。同じ日の予報が上にあるときは、観測の数を点の下へ。 */
        const numbers = (ps: ReturnType<typeof placed>) => {
          const shown = ps.filter((p) => named(p.date));
          const spots = numbersAt(shown.map((p) => ({ x: p.x, y: p.y, low: both(p.date) ? p.how === "observed" : under(p.date) })), [ps], g);
          return new Map(shown.map((p, k) => [p, spots[k]!]));
        };
        // 数を点の下へ移すときは、下の日の字に当たらないように、線全体を少し上げる。
        const flat = placed(floor);
        const at = [...numbers(flat).values()].some((t) => t.moved) ? placed(floor - FIGURE.curveNum.liftSmall) : flat;
        const spots = numbers(at);
        const num = (p: (typeof at)[number]) => {
          const t = spots.get(p);
          return (
            t && (
              <text x={t.x} y={t.y} textAnchor={t.anchor} className="day-curve-num" fill="var(--ink-primary)">
                {f1(p.v)}
              </text>
            )
          );
        };
        const seen = at.filter((p) => p.how === "observed");
        const next = at.filter((p) => p.how === "forecast");
        const last = seen.at(-1);
        return (
          <>
            <defs>
              <Area id={area} color={color} />
            </defs>
            {last && <path d={`${linePath(seen, false)}L${last.x},${floor + 10}L${seen[0]!.x},${floor + 10}Z`} fill={`url(#${area})`} />}
            <path data-line="observed" d={linePath(seen, false)} {...line} />
            {last && next.length > 0 && <path data-line="forecast" d={linePath([last, ...next], false)} {...line} strokeDasharray={FIGURE.dash.none} />}
            {seen.map((p) => (
              <g key={p.date} data-point="observed">
                <circle cx={p.x} cy={p.y} r={p === last ? D.now : D.dot} fill={color} />
                {num(p)}
              </g>
            ))}
            {next.map((p) => (
              <g key={p.date} data-point="forecast">
                <circle cx={p.x} cy={p.y} r={D.now} className="fig-hollow" stroke={color} strokeWidth={look.strokeWidth} />
                {num(p)}
              </g>
            ))}
            {dates.map((d, i) => {
              if (!named(d)) return null;
              // 狭いときの今日と明日は、字を左と右へ寄せて離す。
              const apart = narrow && i >= now && dates.length > now + 1;
              const tx = g.x0 + step * (i + 0.5) + (apart ? (i === now ? 10 : -8) : 0);
              const first = points.find((p) => p.date === d)!;
              const sub = plotHowSaid(first.how, first.upTo);
              return (
                <text key={d} y={H - 17} textAnchor={apart ? (i === now ? "end" : "start") : "middle"} className="chart-tick">
                  <tspan x={tx}>
                    <SaidText said={plotDaySaid(d, day)} />
                  </tspan>
                  {sub && (
                    <tspan x={tx} dy={14}>
                      <SaidText said={sub} />
                    </tspan>
                  )}
                </text>
              );
            })}
          </>
        );
      }}
    </Frame>
  );
}

export function RunTile({ card }: { card: SaidCard }) {
  return (
    <div className="nw-tile" data-key="max">
      <FactCard
        wide
        tone={DATA.hot}
        label="最高気温"
        tag={
          <span className="nw-src">
            <SaidText said={runSourceSaid(card.more.length > 0)} />
          </span>
        }
        answer={
          <span className="nw-run-say">
            <span className="nw-say">
              <SaidText said={card.main} strong />
            </span>
            {card.more.map((s, i) => (
              <span key={i} className="nw-run-more">
                <SaidText said={s} />
              </span>
            ))}
          </span>
        }
        {...(card.figure ? { figure: <RunFlow figure={card.figure} color={DATA.hot} label="続いた日と、この先の最高気温" /> } : {})}
        {...(card.basis.length
          ? {
              basis: (
                <span className="nw-lines">
                  {card.basis.map((s, i) => (
                    <span key={i}>
                      <SaidText said={s} />
                    </span>
                  ))}
                </span>
              ),
            }
          : {})}
      />
    </div>
  );
}
