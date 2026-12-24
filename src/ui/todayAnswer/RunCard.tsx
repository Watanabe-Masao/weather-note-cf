// 最高気温の札のうち、続きが言える日の分（12/24 渡辺さん「見本の形でつなぐ」）。文も図の点も Worker が決めた物で、ここは描くだけ。
// 答えは 2 行：観測の部品（数だけ大きく）と、予報の部品。図は続いた日の全部（塗りの点と実線）と、この先の予報（白抜きの点と点線）。
import { useId } from "react";
import type { SaidCard } from "../../../shared/cardWire";
import { addDays } from "../../../shared/dates";
import { formatNumber } from "../../../shared/numbers";
import { type Plotted, readPlotted } from "../../../shared/plotted";
import { FIGURE } from "../../design/figure";
import { DATA, lineLook } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { Frame, share } from "../figures/figures";
import { linePath } from "../figures/scale";
import { SaidText } from "../SaidText";
import { Area } from "./nearCards";

const D = FIGURE.dayCurve;
const f1 = (v: number) => formatNumber(v, 1);
/** 縦の最小の幅（℃）。差の小さい日を大げさに見せない（WarmthFlow と同じ）。 */
const MIN_SPAN = 5;
/** 1 日の列がこれより狭い（続きの長い日・細い画面）と、数と日の字が隣と重なるので、字を間引く。点と線は間引かない。 */
const NARROW = 32;
/** 図の下の字：昨日・今日・明日と、それより前は月/日。 */
const nameOf = (date: string, today: string) => (date === today ? "今日" : date === addDays(today, -1) ? "昨日" : date === addDays(today, 1) ? "明日" : `${+date.slice(5, 7)}/${+date.slice(8, 10)}`);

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
        const at = points.map((p) => ({ ...p, x: g.x0 + step * (dates.indexOf(p.date) + 0.5), y: floor - share(p.v, { lo: lo - pad, hi: hi + pad }) * (floor - top) }));
        const seen = at.filter((p) => p.how === "observed");
        const next = at.filter((p) => p.how === "forecast");
        const last = seen.at(-1);
        const narrow = step < NARROW;
        const now = dates.indexOf(day);
        /** 狭いとき：今日と明日のほかは、今日から 1 日おきに。 */
        const named = (i: number) => !narrow || i >= now || (now - i) % 2 === 0;
        /** 狭いとき：終わりの数は上と下に分け、それより前は 1 日おきに上へ。観測と予報の 2 つがある日の前の日は出さない。 */
        const under = (date: string) => narrow && dates.length - dates.indexOf(date) === 2;
        const both = (date: string) => seen.some((p) => p.date === date) && next.some((p) => p.date === date);
        const numbered = (date: string) => !narrow || under(date) || ((dates.length - dates.indexOf(date)) % 2 === 1 && !both(addDays(date, 1)));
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
                {/* 同じ日の予報が上にあるときは、観測の数を点の下へ */}
                {numbered(p.date) && (
                  <text x={p.x} y={under(p.date) || both(p.date) ? p.y + 19 : p.y - 10} textAnchor="middle" className="day-curve-num" fill="var(--ink-primary)">
                    {f1(p.v)}
                  </text>
                )}
              </g>
            ))}
            {next.map((p) => (
              <g key={p.date} data-point="forecast">
                <circle cx={p.x} cy={p.y} r={D.now} className="fig-hollow" stroke={color} strokeWidth={look.strokeWidth} />
                <text x={p.x} y={under(p.date) && !both(p.date) ? p.y + 20 : p.y - 11} textAnchor="middle" className="day-curve-num" fill="var(--ink-primary)">
                  {f1(p.v)}
                </text>
              </g>
            ))}
            {dates.map((d, i) => {
              if (!named(i)) return null;
              // 狭いときの今日と明日は、字を左と右へ寄せて離す。
              const apart = narrow && i >= now && dates.length > now + 1;
              const tx = g.x0 + step * (i + 0.5) + (apart ? (i === now ? 10 : -8) : 0);
              const first = points.find((p) => p.date === d)!;
              const sub = first.how === "forecast" ? "予報" : first.upTo != null ? `〜${first.upTo}時` : null;
              return (
                <text key={d} y={H - 17} textAnchor={apart ? (i === now ? "end" : "start") : "middle"} className="chart-tick">
                  <tspan x={tx}>{nameOf(d, day)}</tspan>
                  {sub && (
                    <tspan x={tx} dy={14}>
                      {sub}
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
        tag={<span className="nw-src">{card.more.length ? "観測と予報" : "観測"}</span>}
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
