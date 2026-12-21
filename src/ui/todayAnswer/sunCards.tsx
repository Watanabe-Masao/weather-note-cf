// 今日のページ「前後の日と比べて」の札「朝と夕方の折り返し」の図（12/19 渡辺さん「いいですね」、形は UI デザインの作業と決めた）。
// 伝えたいこと：朝と夕方で季節の折り返す日が違う。形＝日の入りと日の出の時刻の谷 2 本（明るい時間が長い方が上）。
// 谷底から今日までの「もう通った坂」だけを太い実線と色の面で、先の日は細い点線（計算の値でも、先は予報と同じ見せ方）。
// 図の期間はどの日も同じ（日を追うと今日が右へ進む）。値と言葉は呼ぶ側が正本（shared/claims/solstice.ts）から渡す。
import { SPLIT_WORDS } from "../../../shared/words/solstice";
import { useId } from "react";
import type { SunDay } from "../../../shared/claims/solstice";
import { clockOf } from "../../../shared/dayParts";
import { FIGURE } from "../../design/figure";
import { lineLook } from "../../design/tokens";
import { Frame } from "../figures/figures";
import { linePath } from "../figures/scale";

const D = FIGURE.dayCurve;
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
  /** 夕方の谷底（丸める前のいちばんの日）と、その日の見せる時刻（分）。 */
  setTurn: { date: string; minute: number };
  riseTurn: { date: string; minute: number };
  /** 日の出が見せる分でいちばん遅いままの間。 */
  riseFlat: { from: string; to: string };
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
              冬至 {md(p.solstice)}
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
  const past = p.days.filter((s) => s.date <= p.today).map(pt);
  const ahead = p.days.filter((s) => s.date >= p.today).map(pt);
  const climbed = p.days.filter((s) => s.date >= turn.date && s.date <= p.today).map(pt);
  const bottom = p.days.find((s) => s.date === turn.date);
  const now = p.days.find((s) => s.date === p.today);
  const flat = p.lane === "rise" ? p.days.filter((s) => s.date >= p.riseFlat.from && s.date <= p.riseFlat.to).map(pt) : [];
  const w = p.x1 - p.x0;
  const b = bottom ? pt(bottom) : null;
  const n = now ? pt(now) : null;
  const bAnchor = b == null ? "middle" : b.x < p.x0 + w * 0.2 ? "start" : b.x > p.x0 + w * 0.8 ? "end" : "middle";
  const near = b != null && n != null && Math.abs(n.x - b.x) < 24;
  const nowRight = n != null && n.x < p.x1 - 70;
  return (
    <g data-lane={p.lane}>
      <defs>
        <linearGradient id={area} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={mix(p.color, D.area[0])} />
          <stop offset="1" stopColor={mix(p.color, D.area[1])} />
        </linearGradient>
      </defs>
      <text x={p.x0} y={p.y0 - 8} className="chart-tick">
        {p.lane === "set" ? "夕方（日の入り）" : "朝（日の出）"}
      </text>
      {/* 線の向き（S29）：夕方は上ほど遅い、朝は下ほど遅い（どちらも明るい時間が長い方が上）。今日の線とぶつからない右の端に。 */}
      <text x={p.x1} y={p.y0 - 8} textAnchor="end" className="chart-tick nw-halo" data-dir-hint>
        {p.lane === "set" ? "上ほど遅い" : "下ほど遅い"}
      </text>
      {climbed.length > 1 && <path data-area d={`${linePath(climbed, false)}L${climbed[climbed.length - 1]!.x},${p.y0 + p.h}L${climbed[0]!.x},${p.y0 + p.h}Z`} fill={`url(#${area})`} />}
      {past.length > 1 && <path data-line="past" d={linePath(past, false)} fill="none" stroke={p.color} style={{ strokeWidth: "var(--stroke-hair)" }} strokeLinecap="round" strokeLinejoin="round" />}
      {ahead.length > 1 && <path data-line="ahead" d={linePath(ahead, false)} fill="none" stroke={p.color} style={{ strokeWidth: "var(--stroke-hair)" }} strokeDasharray={FIGURE.dash.none} strokeLinecap="round" />}
      {climbed.length > 1 && <path data-line="climbed" d={linePath(climbed, false)} fill="none" stroke={p.color} strokeWidth={look.strokeWidth} strokeLinecap="round" strokeLinejoin="round" />}
      {b && flat.length > 1 && <line data-flat x1={flat[0]!.x} x2={flat[flat.length - 1]!.x} y1={b.y + 7} y2={b.y + 7} stroke="var(--ink-tertiary)" style={{ strokeWidth: "var(--stroke-hair)" }} />}
      {b && (
        <g data-turn>
          <circle cx={b.x} cy={b.y} r={D.dot} fill={p.color} />
          <text x={b.x} y={b.y + (flat.length > 1 || near ? 20 : 16)} textAnchor={bAnchor} className="chart-tick nw-halo" fill="var(--ink-primary)">
            {md(turn.date)}
            {p.narrow ? " " : " ごろ "}
            {clockOf(turn.minute)}
            {flat.length > 1 && !p.narrow && `（${md(p.riseFlat.from)}〜${md(p.riseFlat.to)} 同じ）`}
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
 * 言い方は時刻の向き（「11 分遅く」）で、読み物の表の下の分けと同じ（12/21 レビュー Q02、SPLIT_WORDS）。data-dir は明るい時間の増減。
 */
export function SunSplit({ lead, morning, evening, day }: { lead: string; morning: number; evening: number; day: number }) {
  const cell = (k: keyof typeof SPLIT_WORDS, v: number) => (
    <li className="ta-day" data-dir={v === 0 ? "none" : v > 0 ? "up" : "down"}>
      <span className="ta-day-name">{SPLIT_WORDS[k].name}</span>
      <span className="ta-day-v">
        {v !== 0 && <b>{Math.abs(v)}</b>}
        <i className="nw-min">{SPLIT_WORDS[k].word(v)}</i>
      </span>
    </li>
  );
  return (
    <div className="ta-days nw-split">
      <p className="ta-ahead-lead">{lead}</p>
      <ul className="ta-day-row">
        {cell("morning", morning)}
        {cell("evening", evening)}
        {cell("day", day)}
      </ul>
    </div>
  );
}
