// 図の辞書（docs/design-system.md 4.1a）：1 つの形に 1 つの意味。札・カードの中の小さな図を、同じ決まりと 3 つの大きさ
// （s 札の中・m 全幅のカード・l 広い面）で描く。
//
//   点と帯 PositionFigure   ものさしの上の位置（いつもと比べて高いか低いか）
//   棒 2 本 AmountPair       たまった量（この日と比べる日、0 から）
//   時間の棒 AmountBars      たまった量が、いつ（0 から立つ棒の並び）
//   輪 ShareRing             全体のうちの割合
//   ます CellStrip           起きた・起きないと、その時
//   ヒートマップ HeatGrid    2 つの軸の上の模様（いつ・どこに集まるか）
//   幅の棒 RangeFigure       その日の上と下
//   折れ線 FlowFigure        時間の流れ
//   順に並べた棒 RankFigure  順位・めずらしさ
//
// どの形にも重ねる印：塗り・実線＝この日、枠・破線＝比べる日（lineLook / barLook）、網かけ＝予報（ForecastHatch）、
// 帯＝ふつうの幅、切れ目・点線＝値が無い。色＝項目。
//
// ここは描くだけ。値・ものさしの範囲（scale）・ふつうの幅（band）・段（level）は、呼ぶ側が正本（WPE の主張・統計の計算）から
// 受け取って渡す。ここで平均・最大・差を作らない（test/wpe/calc-sites が見張る）。
import { type ReactNode, useId, useRef } from "react";
import { FIGURE, type FigureSize, heatFill } from "../../design/figure";
import { barLook, barPath, lineLook, STROKE, TYPE_SIZE } from "../../design/tokens";
import { ForecastHatch } from "../kit";
import { type NowPoint, withNow } from "../../nowPoint";
import { linePath } from "./scale";
import { useDrawnWidth } from "../useDrawnWidth";
import { bandText } from "../../partText";
import "./figures.css";

export type { FigureSize };
/** ものさしの両端（値）。呼ぶ側が決める。 */
export interface FigureScale {
  lo: number;
  hi: number;
}
type V = number | null;

export const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const share = (v: number, s: FigureScale) => (s.hi === s.lo ? 0 : clamp01((v - s.lo) / (s.hi - s.lo)));
/** 図の座標（丸めない：気象の値ではなく、画面の位置）。 */
export const r2 = (n: number) => n;

/** 図の名前（読み上げ）：文字か、同じことを言う文の id（その文を名前にする）。 */
export type FigureName = string | { by: string };

/** 図の枠：幅を測り、描く所（plot）とものさしの字の行を分ける。 */
export function Frame({
  size,
  label,
  kind,
  height,
  left = FIGURE.pad,
  children,
}: {
  size: FigureSize;
  label: FigureName;
  kind: string;
  height?: number;
  left?: number;
  children: (g: { w: number; x0: number; x1: number; top: number; h: number; base: number; ruler: boolean; ticks: boolean }) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const w = useDrawnWidth(ref, [], 160);
  const sz = FIGURE.size[size];
  const total = height ?? sz.height;
  const h = total - sz.ruler;
  return (
    <div ref={ref} className="fig" data-fig={kind} data-size={size}>
      <svg width={w} height={total} role="img" {...(typeof label === "string" ? { "aria-label": label } : { "aria-labelledby": label.by })}>
        {children({ w, x0: left, x1: w - FIGURE.pad, top: 0, h, base: total - 2, ruler: sz.ruler > 0, ticks: sz.ticks })}
      </svg>
    </div>
  );
}

/**
 * 帯の意味を根拠の行にいつも書く（12/20 渡辺さん）：帯の名前は図の下でぶつかると消えるので、消えても帯が何かが分かるように
 * 根拠の行の次の行に「帯＝〈帯の名前〉」を足す。帯が無い（ふつうの幅がまだ無い）ときは足さない。
 */
export function withBandNote(basis: ReactNode, band: unknown, name: string): ReactNode {
  if (!band) return basis;
  const note = <span>{bandText(name)}</span>;
  return basis == null || basis === "" ? note : <>{basis}<br />{note}</>;
}

/** 図の字の幅の見積もり（px）。全角（かな・漢字・記号）と半角（数・英字）で分ける。size は字の大きさ（書かなければ目盛りの 11）。 */
export function tickWidth(text: string, size: number = TYPE_SIZE.xs): number {
  let w = 0;
  for (const c of text) w += c.charCodeAt(0) > 0xff ? FIGURE.tickText.wide : FIGURE.tickText.narrow;
  return (w * size) / TYPE_SIZE.xs;
}

/**
 * 真ん中の字を書けるか（12/20 渡辺さん：Safari・Chrome・PWA の 3 枚で「いま」と「24時」が重なった）。真ん中の字が midX で動くときも、
 * 両端の字とすき間を空けて重ならないときだけ書く。重なるなら真ん中の字を書かない（両端の目盛りの字は読むのに要るので残す）。
 * 字の意味（帯＝ふつう など）は、図の下の根拠の行にいつも書く（消えても意味がなくならない）。動く字を持つ図はみなこの 1 か所を通る。
 */
export function midFits(g: { x0: number; x1: number }, mid: string, midX: number, start?: string, end?: string): boolean {
  const half = tickWidth(mid) / 2;
  const gap = FIGURE.tickText.gap;
  const left = g.x0 + (start != null ? tickWidth(start) + gap : 0);
  const right = g.x1 - (end != null ? tickWidth(end) + gap : 0);
  return midX - half >= left && midX + half <= right;
}

/** ものさしの字（左端・真ん中・右端）。s では出さない。真ん中の字は両端と重なるなら書かない（midFits）。 */
export function Ruler({ g, start, mid: wanted, end, midX }: { g: { x0: number; x1: number; base: number; ruler: boolean }; start?: string; mid?: string; end?: string; midX?: number }) {
  if (!g.ruler) return null;
  const mid = wanted != null && midFits(g, wanted, midX ?? (g.x0 + g.x1) / 2, start, end) ? wanted : undefined;
  return (
    <>
      {start != null && (
        <text x={g.x0} y={g.base} className="chart-tick" textAnchor="start">
          {start}
        </text>
      )}
      {mid != null && (
        <text x={midX ?? (g.x0 + g.x1) / 2} y={g.base} className="chart-tick" textAnchor="middle">
          {mid}
        </text>
      )}
      {end != null && (
        <text x={g.x1} y={g.base} className="chart-tick" textAnchor="end">
          {end}
        </text>
      )}
    </>
  );
}

/** 縦のものさしを出すか（s は字を出さない）と、そのときの左の幅。 */
export const yLeft = (size: FigureSize, ticks?: readonly number[]) => (ticks?.length && size !== "s" ? FIGURE.yAxis.width : FIGURE.pad);

/**
 * 縦のものさし（12/19 渡辺さん「物差しを入れて欲しい」）：目盛りの高さに細い点線を引き、左に数を書く。目盛りの値は呼ぶ側が渡す
 * （きりのいい値は scale.ts の niceScale）。s では出さない。
 */
export function YRuler({ g, ticks, yOf, format = String }: { g: { x0: number; x1: number; h: number; ruler: boolean }; ticks?: readonly number[]; yOf: (v: number) => number; format?: (v: number) => string }) {
  if (!g.ruler || !ticks?.length) return null;
  return (
    <>
      {ticks.map((v) => (
        <g key={v} data-ytick={v}>
          <line x1={g.x0} x2={g.x1} y1={yOf(v)} y2={yOf(v)} className="fig-tick" strokeDasharray={FIGURE.dash.tick} />
          {/* 端の目盛りの数は、図の中に収まる高さへ寄せる（上下で切らない）。 */}
          <text x={g.x0 - FIGURE.yAxis.gap} y={Math.min(g.h, Math.max(FIGURE.yAxis.cap, yOf(v) + FIGURE.yAxis.text))} className="chart-tick" textAnchor="end">
            {format(v)}
          </text>
        </g>
      ))}
    </>
  );
}

// ---- 点と帯：ものさしの上の位置 ---------------------------------------------------------------------

export function PositionFigure({
  size = "s",
  color,
  scale,
  target,
  targetTo = null,
  compare = null,
  band = null,
  bandLabel,
  format = String,
  unit = "",
  label,
}: {
  size?: FigureSize;
  color: string;
  scale: FigureScale;
  /** この日（塗りの点）。null は値が無い。 */
  target: V;
  /** この日の値が幅のとき、もう一方の端（target〜targetTo を塗りの帯で描く。その間のどこか、の意味）。 */
  targetTo?: V;
  /** 比べる日（枠の点）。 */
  compare?: V;
  /** ふつうの幅（帯）。 */
  band?: FigureScale | null;
  bandLabel?: string;
  format?: (v: number) => string;
  unit?: string;
  label: FigureName;
}) {
  return (
    <Frame size={size} label={label} kind="position">
      {(g) => {
        const xOf = (v: number) => r2(g.x0 + share(v, scale) * (g.x1 - g.x0));
        const y = g.h / 2;
        const bh = g.h * FIGURE.dot.band;
        const look = lineLook("target", color);
        const mid = band ? (xOf(band.lo) + xOf(band.hi)) / 2 : 0;
        return (
          <>
            {band && <rect data-band x={xOf(band.lo)} y={y - bh / 2} width={Math.max(0, xOf(band.hi) - xOf(band.lo))} height={bh} rx={FIGURE.cell.radius} className="fig-band" />}
            <line x1={g.x0} x2={g.x1} y1={y} y2={y} className={target == null ? "fig-none" : "fig-track"} strokeDasharray={target == null ? FIGURE.dash.none : undefined} />
            {g.ticks && [scale.lo, (scale.lo + scale.hi) / 2, scale.hi].map((t) => <line key={t} x1={xOf(t)} x2={xOf(t)} y1={y - bh / 2} y2={y + bh / 2} className="fig-tick" strokeDasharray={FIGURE.dash.tick} />)}
            {target != null && compare != null && <line data-gap x1={xOf(target)} x2={xOf(compare)} y1={y} y2={y} stroke={look.stroke} strokeWidth={look.strokeWidth} />}
            {compare != null && <circle data-dot="compare" cx={xOf(compare)} cy={y} r={FIGURE.dot.compare} className="fig-hollow" stroke={color} strokeWidth={FIGURE.dot.compareStroke} />}
            {target != null && targetTo != null && targetTo !== target && <line data-dot="target-range" x1={xOf(target)} x2={xOf(targetTo)} y1={y} y2={y} stroke={color} strokeWidth={FIGURE.dot.target * 2} strokeLinecap="round" />}
            {target != null && (targetTo == null || targetTo === target) && <circle data-dot="target" cx={xOf(target)} cy={y} r={FIGURE.dot.target} fill={color} />}
            <Ruler g={g} start={format(scale.lo)} mid={band ? bandLabel : undefined} midX={band ? mid : undefined} end={`${format(scale.hi)}${unit}`} />
          </>
        );
      }}
    </Frame>
  );
}

/**
 * 今日のたまった量（12/25 渡辺さん）：1 本の棒が今日の合計で、塗り＝ここまでの観測、網かけ＝このあとの予報。端の字は呼ぶ側が渡す
 * （「7時まで」「このあと」）。合計が 0 の日には使わない。
 */
export function SoFarBar({ color, seen, rest, start, end, label }: { color: string; seen: number; rest: number; start: string; end: string; label: FigureName }) {
  const hatch = useId();
  return (
    <Frame size="m" label={label} kind="so-far">
      {(g) => {
        const { bar, gap, rest: mix } = FIGURE.soFar;
        const y = (g.h - bar) / 2;
        const cut = g.x0 + share(seen, { lo: 0, hi: seen + rest }) * (g.x1 - g.x0);
        const half = seen > 0 && rest > 0 ? gap / 2 : 0;
        const next = { x: cut + half, y, width: Math.max(0, g.x1 - cut - half), height: bar, rx: FIGURE.cell.radius };
        return (
          <>
            <defs>
              <ForecastHatch id={hatch} />
            </defs>
            {seen > 0 && <rect data-part="seen" x={g.x0} y={y} width={Math.max(0, cut - half - g.x0)} height={bar} rx={FIGURE.cell.radius} fill={color} />}
            {rest > 0 && (
              <>
                <rect data-part="rest" {...next} fill={`color-mix(in srgb, ${color} ${mix}%, var(--surface-inset))`} />
                <rect {...next} fill={`url(#${hatch})`} />
              </>
            )}
            <Ruler g={g} start={start} end={end} />
          </>
        );
      }}
    </Frame>
  );
}

// ---- 棒 2 本：たまった量（この日と比べる日） -------------------------------------------------------------

export function AmountPair({
  size = "s",
  color,
  max,
  target,
  compare = null,
  ticks = [],
  format = String,
  maxLabel,
  label,
}: {
  size?: FigureSize;
  color: string;
  /** 棒の右端にあたる量（上限・目盛りの端）。0 から max まで。 */
  max: number;
  target: V;
  compare?: V;
  /** 目盛りを引く量（m・l で字、どの大きさでも細い線）。 */
  ticks?: number[];
  format?: (v: number) => string;
  /** 右端の字（例：「昼の長さ 10.3h」）。無ければ max。 */
  maxLabel?: string;
  label: FigureName;
}) {
  return (
    <Frame size={size} label={label} kind="amount-pair">
      {(g) => {
        const scale = { lo: 0, hi: max };
        const len = (v: number) => r2(share(v, scale) * (g.x1 - g.x0));
        const { bar, gap, zeroTick } = FIGURE.pair;
        const y1 = (g.h - bar * 2 - gap) / 2;
        const y2 = y1 + bar + gap;
        const row = (v: V, y: number, day: "target" | "compare") => {
          if (v == null) return <line data-bar={day} data-none x1={g.x0} x2={g.x1} y1={y + bar / 2} y2={y + bar / 2} className="fig-none" strokeDasharray={FIGURE.dash.none} />;
          // 0 は「0 と分かっている」：0 の位置に短い線（何も描かないと、値が無いのと同じに見える）。
          if (len(v) < zeroTick) return <line data-bar={day} data-zero x1={g.x0} x2={g.x0} y1={y - 1} y2={y + bar + 1} stroke={color} strokeWidth={zeroTick} />;
          const inset = day === "compare" ? STROKE.hair / 2 : 0;
          return <rect data-bar={day} x={g.x0 + inset} y={y + inset} width={len(v) - inset * 2} height={bar - inset * 2} rx={FIGURE.cell.radius} {...barLook(day, color)} strokeWidth={day === "compare" ? STROKE.select : undefined} />;
        };
        return (
          <>
            {ticks.map((t) => (
              <line key={t} x1={g.x0 + len(t)} x2={g.x0 + len(t)} y1={y1 - 2} y2={y2 + bar + 2} className="fig-tick" strokeDasharray={FIGURE.dash.tick} />
            ))}
            {row(target, y1, "target")}
            {row(compare, y2, "compare")}
            <Ruler g={g} start="0" end={maxLabel ?? format(max)} />
          </>
        );
      }}
    </Frame>
  );
}

// ---- 時間の棒：たまった量が、いつ ------------------------------------------------------------------

export function AmountBars({
  size = "m",
  color,
  max,
  values,
  forecastFrom = null,
  ticks,
  format,
  start,
  mid,
  end,
  label,
}: {
  size?: FigureSize;
  color: string;
  /** 縦のものさしの目盛り（量）と、その書き方。 */
  ticks?: readonly number[];
  format?: (v: number) => string;
  /** 棒の上端にあたる量。超える棒は上端で止まる。 */
  max: number;
  /** 時間（日）の順の量。null は値が無い。 */
  values: V[];
  /** この番号（0 から）以降は予報：網かけ。 */
  forecastFrom?: number | null;
  start?: string;
  mid?: string;
  end?: string;
  label: string;
}) {
  const hatch = useId();
  return (
    <Frame size={size} label={label} kind="amount-bars" left={yLeft(size, ticks)}>
      {(g) => {
        const n = values.length || 1;
        const step = (g.x1 - g.x0) / n;
        const bw = step * FIGURE.bars.share;
        const foot = g.h - 1;
        return (
          <>
            <defs>
              <ForecastHatch id={hatch} />
            </defs>
            {forecastFrom != null && forecastFrom < n && <rect data-hatch="forecast" x={g.x0 + forecastFrom * step} y={0} width={(n - forecastFrom) * step} height={foot} fill={`url(#${hatch})`} />}
            <YRuler g={g} ticks={ticks} format={format} yOf={(v) => foot - share(v, { lo: 0, hi: max }) * (foot - 2)} />
            <line x1={g.x0} x2={g.x1} y1={foot} y2={foot} className="fig-track" />
            {values.map((v, i) => {
              const x = g.x0 + i * step + (step - bw) / 2;
              if (v == null) return <line key={i} data-none x1={x} x2={x + bw} y1={foot - 3} y2={foot - 3} className="fig-none" strokeDasharray={FIGURE.dash.pending} />;
              const bh = share(v, { lo: 0, hi: max }) * (foot - 2);
              return bh > 0 ? <path key={i} data-bar={i} d={barPath(x, foot - bh, bw, bh)} {...barLook("target", color)} /> : null;
            })}
            <Ruler g={g} start={start} mid={mid} end={end} />
          </>
        );
      }}
    </Frame>
  );
}

// ---- 輪：全体のうちの割合 --------------------------------------------------------------------------

export function ShareRing({ size = "s", color, share: part, compare = null, children, label }: { size?: FigureSize; color: string; /** 0〜1。null は値が無い。 */ share: V; /** 比べる日の割合（輪の外の短い印）。 */ compare?: V; children?: ReactNode; label: string }) {
  const { d, w } = FIGURE.ring[size];
  const r = (d - w) / 2;
  const c = 2 * Math.PI * r;
  const mark = (t: number) => {
    const a = clamp01(t) * 2 * Math.PI - Math.PI / 2;
    const p = (k: number) => `${r2(d / 2 + Math.cos(a) * k)},${r2(d / 2 + Math.sin(a) * k)}`;
    return `M${p(r - w / 2 - 1)}L${p(r + w / 2 + 1)}`;
  };
  return (
    <span className="fig fig-ring" data-fig="share" data-size={size}>
      <svg width={d} height={d} role="img" aria-label={label}>
        <circle cx={d / 2} cy={d / 2} r={r} fill="none" className={part == null ? "fig-none" : "fig-ring-bg"} strokeWidth={part == null ? STROKE.hair : w} strokeDasharray={part == null ? FIGURE.dash.none : undefined} />
        {part != null && part > 0 && <circle data-share cx={d / 2} cy={d / 2} r={r} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeDasharray={`${r2(c * clamp01(part))} ${r2(c)}`} transform={`rotate(-90 ${d / 2} ${d / 2})`} />}
        {compare != null && <path data-share-compare d={mark(compare)} className="fig-ring-mark" />}
      </svg>
      {children}
    </span>
  );
}

// ---- ます：起きた・起きないと、その時 ----------------------------------------------------------------

/** on 起きた／off 起きなかった（確かめた）／none 値が無い／pending これから（予報の時間でまだ分からない）。 */
export type CellState = "on" | "off" | "none" | "pending";

export function CellStrip({ size = "s", color, cells, start, mid, end, label }: { size?: FigureSize; color: string; cells: CellState[]; start?: string; mid?: string; end?: string; label: string }) {
  return (
    <Frame size={size} label={label} kind="cells">
      {(g) => {
        const n = cells.length || 1;
        const step = (g.x1 - g.x0) / n;
        const ch = Math.min(g.h - 4, FIGURE.cell.row.l);
        const y = (g.h - ch) / 2;
        return (
          <>
            {cells.map((s, i) => (
              <Cell key={i} x={g.x0 + i * step} y={y} w={step - FIGURE.cell.gap} h={ch} state={s} fill={color} />
            ))}
            <Ruler g={g} start={start} mid={mid} end={end} />
          </>
        );
      }}
    </Frame>
  );
}

function Cell({ x, y, w, h, state, fill }: { x: number; y: number; w: number; h: number; state: CellState; fill: string }) {
  const rx = FIGURE.cell.radius;
  if (state === "on") return <rect data-cell="on" x={r2(x)} y={y} width={r2(w)} height={h} rx={rx} fill={fill} />;
  if (state === "off") return <rect data-cell="off" x={r2(x)} y={y} width={r2(w)} height={h} rx={rx} className="fig-cell-off" />;
  const half = STROKE.hair / 2;
  return <rect data-cell={state} x={r2(x + half)} y={y + half} width={r2(Math.max(0, w - STROKE.hair))} height={h - STROKE.hair} rx={rx} className="fig-cell-none" strokeDasharray={state === "pending" ? FIGURE.dash.pending : FIGURE.dash.none} />;
}

// ---- ヒートマップ：2 つの軸の上の模様 ----------------------------------------------------------------

export interface HeatRow {
  label: string;
  /**
   * ますの段。0＝無い・ふつうの幅の中（地の色）、1..steps＝薄い→濃い。diverging のときは負＝低い側・正＝高い側。
   * null＝値が無い、"pending"＝これから。段に分けるのは呼ぶ側（正本の境目で）。
   */
  cells: (number | null | "pending")[];
}

export function HeatGrid({
  size = "m",
  color,
  lowColor,
  rows,
  steps = 5,
  cols = [],
  onCell,
  picked = null,
  label,
}: {
  size?: FigureSize;
  /** 項目の色（diverging のときは高い側）。 */
  color: string;
  /** 低い側の色を渡すと、2 色（ふつうとの差）になる。 */
  lowColor?: string;
  rows: HeatRow[];
  steps?: 3 | 5;
  /** 列の字：その列（0 から）の左端に置く。 */
  cols?: { at: number; text: string }[];
  /** ますを押したとき（行・列の番号と、押したます）。吹き出し（FloatNote）で値を出す所に使う。 */
  onCell?: (row: number, col: number, target: Element) => void;
  /** 選んでいるます（枠で囲む）。 */
  picked?: { row: number; col: number } | null;
  label: string;
}) {
  const rh = FIGURE.cell.row[size];
  const rulerH = cols.length ? FIGURE.size.m.ruler : 0;
  const left = size === "s" ? FIGURE.pad : FIGURE.cell.label;
  return (
    <Frame size={size} label={label} kind="heat" height={rows.length * rh + rulerH} left={left}>
      {(g) => {
        const n = rows[0]?.cells.length || 1;
        const step = (g.x1 - g.x0) / n;
        return (
          <>
            {rows.map((row, ri) => (
              <g
                key={ri}
                data-row={ri}
                onClick={
                  onCell &&
                  ((e) => {
                    // 行の中のどこを押しても、その横の位置のますを選ぶ（ますは小さいので、行の高さ全部を押せる所にする）。
                    const cellsEl = Array.from(e.currentTarget.querySelectorAll("[data-cell]"));
                    const hit = cellsEl.findIndex((r) => e.clientX <= r.getBoundingClientRect().right);
                    const ci = hit < 0 ? cellsEl.length - 1 : hit;
                    const el = cellsEl[ci];
                    if (el) onCell(ri, ci, el);
                  })
                }
              >
                {onCell && <rect x={g.x0} y={ri * rh} width={g.x1 - g.x0} height={rh} className="fig-hit" />}
                {size !== "s" && (
                  <text x={0} y={ri * rh + rh - 3} className="chart-tick">
                    {row.label}
                  </text>
                )}
                {row.cells.map((c, ci) => {
                  const x = g.x0 + ci * step;
                  const w = step - FIGURE.cell.gap;
                  const h = rh - FIGURE.cell.gap;
                  if (c == null || c === "pending") return <Cell key={ci} x={x} y={ri * rh} w={w} h={h} state={c == null ? "none" : "pending"} fill={color} />;
                  if (c === 0) return <Cell key={ci} x={x} y={ri * rh} w={w} h={h} state="off" fill={color} />;
                  return <rect key={ci} data-cell="level" data-level={c} x={r2(x)} y={ri * rh} width={r2(w)} height={h} rx={FIGURE.cell.radius} style={{ fill: heatFill(c < 0 && lowColor ? lowColor : color, Math.abs(c), steps) }} />;
                })}
              </g>
            ))}
            {picked && <rect data-picked x={g.x0 + picked.col * step - STROKE.hair} y={picked.row * rh - STROKE.hair} width={step - FIGURE.cell.gap + STROKE.focus} height={rh - FIGURE.cell.gap + STROKE.focus} rx={FIGURE.cell.radius} className="fig-picked" />}
            {cols.map((c) => (
              <text key={c.at} x={g.x0 + c.at * step} y={rows.length * rh + rulerH - 2} className="chart-tick">
                {c.text}
              </text>
            ))}
          </>
        );
      }}
    </Frame>
  );
}

/** ヒートマップの段の見本（図の真下に置く）。 */
export function HeatLegend({ color, lowColor, steps = 5, low, high, none }: { color: string; lowColor?: string; steps?: 3 | 5; low: string; high: string; none?: string }) {
  const levels = Array.from({ length: steps }, (_, i) => i + 1);
  return (
    <p className="fig-legend">
      <span>{low}</span>
      {lowColor && [...levels].reverse().map((l) => <i key={`l${l}`} style={{ background: heatFill(lowColor, l, steps) }} />)}
      {lowColor && <i className="fig-legend-off" />}
      {levels.map((l) => (
        <i key={l} style={{ background: heatFill(color, l, steps) }} />
      ))}
      <span>{high}</span>
      {none && (
        <span className="fig-legend-none">
          <i />
          {none}
        </span>
      )}
    </p>
  );
}

// ---- 幅の棒：その日の上と下 -------------------------------------------------------------------------

export function RangeFigure({ size = "m", color, scale, days, ticks, format, start, end, label }: { size?: FigureSize; color: string; scale: FigureScale; /** 縦のものさしの目盛りと、その書き方。 */ ticks?: readonly number[]; format?: (v: number) => string; /** 日ごとの下と上。on＝この日（項目の色）。null は値が無い。 */ days: ({ lo: number; hi: number; on?: boolean } | null)[]; start?: string; end?: string; label: string }) {
  return (
    <Frame size={size} label={label} kind="range" left={yLeft(size, ticks)}>
      {(g) => {
        const n = days.length || 1;
        const step = (g.x1 - g.x0) / n;
        const bw = Math.min(FIGURE.range.max, step * FIGURE.range.share);
        const yOf = (v: number) => r2(2 + (1 - share(v, scale)) * (g.h - 4));
        return (
          <>
            <YRuler g={g} ticks={ticks} format={format} yOf={yOf} />
            {days.map((d, i) => {
              const cx = g.x0 + (i + 0.5) * step;
              if (!d) return <line key={i} data-none x1={cx} x2={cx} y1={2} y2={g.h - 2} className="fig-none" strokeDasharray={FIGURE.dash.none} />;
              return <rect key={i} data-range={d.on ? "on" : "other"} x={r2(cx - bw / 2)} y={yOf(d.hi)} width={bw} height={Math.max(bw, yOf(d.lo) - yOf(d.hi))} rx={bw / 2} fill={d.on ? color : undefined} className={d.on ? undefined : "fig-rest"} />;
            })}
            <Ruler g={g} start={start} end={end} />
          </>
        );
      }}
    </Frame>
  );
}

// ---- 折れ線：時間の流れ ----------------------------------------------------------------------------

export function FlowFigure({
  size = "m",
  color,
  scale,
  points,
  compare,
  now: latest = null,
  forecastFrom = null,
  smooth = true,
  ticks,
  format,
  start,
  mid,
  end,
  label,
}: {
  size?: FigureSize;
  color: string;
  scale: FigureScale;
  /** 縦のものさしの目盛りと、その書き方。 */
  ticks?: readonly number[];
  format?: (v: number) => string;
  /** 点の間を行き過ぎない滑らかな曲線でつなぐ（false は折れ線）。 */
  smooth?: boolean;
  /** 時間の順の値。null で線は切れる（つながない）。 */
  points: V[];
  /** 比べる日（破線）。 */
  compare?: V[];
  /** 「いま」（src/nowPoint.ts、最新の観測）：塗りの点。渡すときは points の先頭が 1 時（1 つ 1 時間）。1 時の前は置かない。 */
  now?: NowPoint | null;
  /** この番号以降は予報：網かけ。 */
  forecastFrom?: number | null;
  start?: string;
  mid?: string;
  end?: string;
  label: string;
}) {
  const hatch = useId();
  return (
    <Frame size={size} label={label} kind="flow" left={yLeft(size, ticks)}>
      {(g) => {
        const n = Math.max(2, points.length);
        const xOf = (i: number) => r2(g.x0 + (i / (n - 1)) * (g.x1 - g.x0));
        const yOf = (v: number) => r2(3 + (1 - share(v, scale)) * (g.h - 6));
        const now = latest && latest.t >= 1 ? latest : null;
        const nowX = now && xOf(now.t - 1);
        const fcX = forecastFrom == null || forecastFrom >= n ? null : (nowX ?? xOf(forecastFrom));
        const hours = (vals: V[]) => vals.map((v, i) => ({ hour: i + 1, v, forecast: forecastFrom != null && i >= forecastFrom }));
        const draw = (vals: { hour: number; v: V }[], day: "target" | "compare") => {
          const look = lineLook(day, color, { weight: size === "l" ? "main" : "minor" });
          const out: ReactNode[] = [];
          let run: { i: number; v: number }[] = [];
          const flush = () => {
            if (run.length === 1)
              out.push(<circle key={`${day}-${run[0].i}`} data-lone={day} cx={xOf(run[0].i)} cy={yOf(run[0].v)} r={look.strokeWidth} fill={day === "target" ? look.stroke : "none"} stroke={day === "target" ? "none" : look.stroke} opacity={look.opacity} />);
            else if (run.length > 1)
              out.push(
                <path key={`${day}-${run[0].i}`} data-line={day} d={linePath(run.map((p) => ({ x: xOf(p.i), y: yOf(p.v) })), smooth)} fill="none" stroke={look.stroke} strokeWidth={look.strokeWidth} strokeDasharray={look.strokeDasharray} strokeLinecap={look.strokeDasharray ? "butt" : "round"} strokeLinejoin="round" opacity={look.opacity} />,
              );
            run = [];
          };
          vals.forEach(({ hour, v }) => (v == null ? flush() : run.push({ i: hour - 1, v })));
          flush();
          return out;
        };
        return (
          <>
            <defs>
              <ForecastHatch id={hatch} />
            </defs>
            {fcX != null && <rect data-hatch="forecast" x={fcX} y={0} width={g.x1 - fcX} height={g.h} fill={`url(#${hatch})`} />}
            <YRuler g={g} ticks={ticks} format={format} yOf={yOf} />
            {compare && draw(hours(compare), "compare")}
            {draw(withNow(hours(points), now).filter((p) => p.hour >= 1), "target")}
            {nowX != null && now?.v != null && <circle data-now cx={nowX} cy={yOf(now.v)} r={FIGURE.dot.compare} fill={color} />}
            <Ruler g={g} start={start} mid={mid} midX={nowX ?? undefined} end={end} />
          </>
        );
      }}
    </Frame>
  );
}

// ---- 順に並べた棒：順位・めずらしさ ------------------------------------------------------------------

export function RankFigure({ size = "m", color, scale, values, on, ticks, format, start, end, label }: { size?: FigureSize; color: string; scale: FigureScale; /** 縦のものさしの目盛りと、その書き方。 */ ticks?: readonly number[]; format?: (v: number) => string; /** 並べた順の値（並べるのは呼ぶ側）。 */ values: number[]; /** この日の番号（0 から）。 */ on: number | null; start?: string; end?: string; label: string }) {
  return (
    <Frame size={size} label={label} kind="rank" left={yLeft(size, ticks)}>
      {(g) => {
        const n = values.length || 1;
        const step = (g.x1 - g.x0) / n;
        const bw = step * FIGURE.bars.share;
        const foot = g.h - 1;
        return (
          <>
            <YRuler g={g} ticks={ticks} format={format} yOf={(v) => foot - share(v, scale) * (foot - 2)} />
            {values.map((v, i) => {
              const bh = Math.max(2, share(v, scale) * (foot - 2));
              return <path key={i} data-rank={i === on ? "on" : "other"} d={barPath(g.x0 + i * step + (step - bw) / 2, foot - bh, bw, bh)} fill={i === on ? color : undefined} className={i === on ? undefined : "fig-rest"} />;
            })}
            <Ruler g={g} start={start} end={end} />
          </>
        );
      }}
    </Frame>
  );
}
