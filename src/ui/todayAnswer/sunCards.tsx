// 今日のページ「前後の日と比べて」の札「朝と夕方の折り返し」の図（12/19 渡辺さん「いいですね」、形は UI デザインの作業と決めた）。
// 伝えたいこと：朝と夕方で季節の折り返す日が違う。形＝日の入りと日の出の時刻の谷 2 本（明るい時間が長い方が上）。
// 谷底から今日までの「もう通った坂」だけを太い実線と色の面で、先の日は細い点線（計算の値でも、先は予報と同じ見せ方）。
// 図の期間はどの日も同じ（日を追うと今日が右へ進む）。値と言葉は呼ぶ側が正本（shared/claims/solstice.ts）から渡す。
import { useId } from "react";
import type { SunDay } from "../../../shared/claims/solstice";
import { clockOf } from "../../../shared/dayParts";
import type { Said } from "../../../shared/said";
import type { LaneSaid, ShiftCell, SunFigureSaid } from "../../../shared/words/solstice";
import { FIGURE } from "../../design/figure";
import { lineLook } from "../../design/tokens";
import { Frame } from "../figures/figures";
import { linePath, midWithin } from "../figures/scale";
import { SaidText } from "../SaidText";

const D = FIGURE.dayCurve;
const T = FIGURE.sunTurn;
const mix = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, var(--surface-inset))`;
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const dn = (d: string) => Date.parse(`${d}T00:00:00Z`) / 864e5;
/** 縦の幅の最小（分）：差の小さい日でも谷が潰れすぎないように。 */
const MIN_SPAN = 6;
/** この幅より狭い図では「ごろ」と「同じ」の括弧を省く（320 幅の画面）。 */
const NARROW = 280;

export interface SunTurnProps {
  /** 図の期間の毎日（日付の順）。 */
  days: readonly SunDay[];
  today: string;
  solstice: string;
  /** 夕方と朝の谷底（丸める前のいちばんの日）。 */
  setTurn: string;
  riseTurn: string;
  /** 日の出が見せる分でいちばん遅いままの間（1 日だけなら null）。 */
  riseFlat: { from: string; to: string } | null;
  /** 図の字（言葉の層の sunFigureSaid）。 */
  said: SunFigureSaid;
  color: string;
  label: string;
}

type Lane = "set" | "rise";

export function SunTurn(p: SunTurnProps) {
  const top1 = 48;
  const LANE = 70;
  const top2 = top1 + LANE + 40;
  const axis = top2 + LANE + 36;
  const H = axis + 6;
  return (
    <Frame size="l" label={p.label} kind="sun-turn" height={H}>
      {(g) => {
        const first = p.days[0]!.date;
        const last = p.days[p.days.length - 1]!.date;
        const xOf = (d: string) => g.x0 + ((dn(d) - dn(first)) / (dn(last) - dn(first))) * (g.x1 - g.x0);
        const tx = xOf(p.today);
        const sx = xOf(p.solstice);
        const solDay = p.today === p.solstice;
        const side = (x: number) => (x < g.x0 + (g.x1 - g.x0) * 0.15 ? "start" : x > g.x0 + (g.x1 - g.x0) * 0.85 ? "end" : "middle");
        return (
          <>
            <line data-mark="solstice" x1={sx} x2={sx} y1={top1 - 4} y2={top2 + LANE + 4} stroke={solDay ? "var(--ink-primary)" : "var(--ink-tertiary)"} style={{ strokeWidth: "var(--stroke-hair)" }} strokeDasharray={FIGURE.dash.tick} />
            <text x={tx} y={12} textAnchor={side(tx)} className="chart-tick" fontWeight={700} fill="var(--ink-primary)">
              今日
            </text>
            <line data-mark="today" x1={tx} x2={tx} y1={17} y2={top2 + LANE + 4} stroke="var(--ink-secondary)" style={{ strokeWidth: "var(--stroke-hair)" }} />
            <LaneOf {...p} lane="set" y0={top1} h={LANE} xOf={xOf} narrow={g.w < NARROW} x0={g.x0} x1={g.x1} />
            <LaneOf {...p} lane="rise" y0={top2} h={LANE} xOf={xOf} narrow={g.w < NARROW} x0={g.x0} x1={g.x1} />
            <text x={g.x0} y={axis} className="chart-tick">
              {md(first)}
            </text>
            <text x={sx} y={axis} textAnchor="middle" className="chart-tick" fontWeight={solDay ? 700 : undefined} fill={solDay ? "var(--ink-primary)" : undefined}>
              <SaidText said={p.said.solstice} />
            </text>
            <text x={g.x1} y={axis} textAnchor="end" className="chart-tick">
              {md(last)}
            </text>
          </>
        );
      }}
    </Frame>
  );
}

function LaneOf(p: SunTurnProps & { lane: Lane; y0: number; h: number; xOf: (d: string) => number; narrow: boolean; x0: number; x1: number }) {
  const area = useId();
  const look = lineLook("target", p.color);
  // 明るい時間が長い方が上：夕方は日の入りが遅いほど上、朝は日の出が早いほど上。
  const v = (s: SunDay) => (p.lane === "set" ? s.set : -s.rise);
  const vs = p.days.map(v);
  const lo = Math.min(...vs);
  const span = Math.max(Math.max(...vs) - lo, MIN_SPAN);
  const yOf = (val: number) => p.y0 + p.h - ((val - lo) / span) * p.h;
  const pt = (s: SunDay) => ({ x: p.xOf(s.date), y: yOf(v(s)) });
  const turn = p.lane === "set" ? p.setTurn : p.riseTurn;
  const said: LaneSaid = p.said[p.lane];
  const past = p.days.filter((s) => s.date <= p.today).map(pt);
  const ahead = p.days.filter((s) => s.date >= p.today).map(pt);
  const climbed = p.days.filter((s) => s.date >= turn && s.date <= p.today).map(pt);
  const bottom = p.days.find((s) => s.date === turn);
  const now = p.days.find((s) => s.date === p.today);
  const still = p.lane === "rise" ? p.riseFlat : null;
  const flat = still ? p.days.filter((s) => s.date >= still.from && s.date <= still.to).map(pt) : [];
  const w = p.x1 - p.x0;
  const b = bottom ? pt(bottom) : null;
  const n = now ? pt(now) : null;
  const bAnchor = b == null ? "middle" : b.x < p.x0 + w * 0.2 ? "start" : b.x > p.x0 + w * 0.8 ? "end" : "middle";
  const near = b != null && n != null && Math.abs(n.x - b.x) < 24;
  const nowRight = n != null && n.x < p.x1 - 70;
  // 「（1/4〜1/13 同じ）」まで付く長い字は、図の端で切れないように内へ寄せる（幅 360）。
  const long = flat.length > 1 && !p.narrow && bAnchor === "middle";
  const bx = b == null ? 0 : long ? midWithin(b.x, T.flatLabel, p.x0 - FIGURE.pad, p.x1 + FIGURE.pad) : b.x;
  // 今日の時刻が右上に来る日（1 月の半ばから）は、線の向きの字を 1 行上げて重ねない。
  const clash = n != null && n.x > p.x1 - T.hintNear && n.y < p.y0 + T.hintClear;
  return (
    <g data-lane={p.lane}>
      <defs>
        <linearGradient id={area} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={mix(p.color, D.area[0])} />
          <stop offset="1" stopColor={mix(p.color, D.area[1])} />
        </linearGradient>
      </defs>
      <text x={p.x0} y={p.y0 - 8} className="chart-tick">
        <SaidText said={said.name} />
      </text>
      {/* 線の向き（S29）：夕方は上ほど遅い、朝は下ほど遅い（どちらも明るい時間が長い方が上）。今日の線とぶつからない右の端に。 */}
      <text x={p.x1} y={p.y0 - 8 - (clash ? T.hintUp : 0)} textAnchor="end" className="chart-tick nw-halo" data-dir-hint>
        <SaidText said={said.hint} />
      </text>
      {climbed.length > 1 && <path data-area d={`${linePath(climbed, false)}L${climbed[climbed.length - 1]!.x},${p.y0 + p.h}L${climbed[0]!.x},${p.y0 + p.h}Z`} fill={`url(#${area})`} />}
      {past.length > 1 && <path data-line="past" d={linePath(past, false)} fill="none" stroke={p.color} style={{ strokeWidth: "var(--stroke-hair)" }} strokeLinecap="round" strokeLinejoin="round" />}
      {ahead.length > 1 && <path data-line="ahead" d={linePath(ahead, false)} fill="none" stroke={p.color} style={{ strokeWidth: "var(--stroke-hair)" }} strokeDasharray={FIGURE.dash.none} strokeLinecap="round" />}
      {climbed.length > 1 && <path data-line="climbed" d={linePath(climbed, false)} fill="none" stroke={p.color} strokeWidth={look.strokeWidth} strokeLinecap="round" strokeLinejoin="round" />}
      {b && flat.length > 1 && <line data-flat x1={flat[0]!.x} x2={flat[flat.length - 1]!.x} y1={b.y + 7} y2={b.y + 7} stroke="var(--ink-tertiary)" style={{ strokeWidth: "var(--stroke-hair)" }} />}
      {b && (
        <g data-turn>
          <circle cx={b.x} cy={b.y} r={D.dot} fill={p.color} />
          <text x={bx} y={b.y + (flat.length > 1 || near ? 20 : 16)} textAnchor={bAnchor} className="chart-tick nw-halo" fill="var(--ink-primary)">
            <SaidText said={p.narrow ? said.narrow : said.turn} />
          </text>
        </g>
      )}
      {n && now && (
        <g data-now>
          <circle cx={n.x} cy={n.y} r={D.now} className="fig-hollow" stroke="var(--ink-primary)" strokeWidth={look.strokeWidth} />
          <text x={nowRight ? n.x + 9 : n.x - 9} y={n.y - 8} textAnchor={nowRight ? "start" : "end"} className="day-curve-num nw-halo" fill="var(--ink-primary)">
            {clockOf(p.lane === "set" ? now.set : now.rise)}
          </text>
        </g>
      )}
    </g>
  );
}

/**
 * 日の出・日の入り・昼の長さの分け（表示の時刻の差、分）。向きには色を付けない（design-system 2.1）、面は足さず線で区切る（今日の 3 枠と同じ）。
 * 言い方は時刻の向き（「11 分遅く」）で、読み物の表の下の分けと同じ（12/21 レビュー Q02、言葉の層の shiftCells）。data-dir は明るい時間の増減。
 */
export function SunSplit({ lead, cells }: { lead: Said; cells: readonly ShiftCell[] }) {
  return (
    <div className="ta-days nw-split">
      <p className="ta-ahead-lead">
        <SaidText said={lead} />
      </p>
      <ul className="ta-day-row">
        {cells.map((c) => (
          <li key={c.key} className="ta-day" data-dir={c.light}>
            <span className="ta-day-name">
              <SaidText said={c.name} />
            </span>
            <span className="ta-day-v">
              {c.min != null && <b>{c.min}</b>}
              <i className="nw-min">
                <SaidText said={c.word} />
              </i>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
