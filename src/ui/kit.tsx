// Component kit: the small parts every screen is built from. Each has one look and one behaviour,
// so the same thing never looks different on two screens (rules: docs/design-system.md).

import { type ButtonHTMLAttributes, type CSSProperties, Fragment, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { dayTone } from "../../shared/holidays";
import type { Confidence } from "../../shared/confidence";
import { formatNumber } from "../../shared/numbers";
import { DAY_RELS, type DayRel } from "../../shared/claims/dayRef";
import { sourceKindOf, type SourceTag } from "../../shared/claims/source";
import { confText, sourceKindWord, sourceName, sourceTitle } from "../sourceTag";
import { dayRelText, SIDE_HEAD, sideLabel, swipeText } from "../dayRef";
import { type BandMark, barLook, barPath, type DataColor, type LineDay, type LineKind, type LineLook, lineLook, RADIUS, SHAPE } from "../design/tokens";
import { dateLabel, digitsOf, monthDay, num, weekdayOf } from "../design/format";
import { PhraseText } from "./PhraseText";

/** A choice chip. `size="sm"` for filters inside sheets. */
/** A legend's round bar (最高〜最低 の見本): 6 wide, its ends a full half-circle. */
const PILL_W = 6;
/** The axis's level bar beside a graph: 3 wide, round ends. */
const BAR_W = 3;

export function Chip({
  on,
  onClick,
  children,
  size = "md",
  tone,
  label,
  muted,
}: {
  on?: boolean;
  onClick?: () => void;
  children: ReactNode;
  size?: "md" | "sm";
  /** Nothing there yet (a chart not out): drawn quieter, still tappable so the reason can be read. Say it in `label` too. */
  muted?: boolean;
  /** A data colour for the chip's selected state (band lines in the trend). */
  tone?: string;
  label?: string;
}) {
  return (
    <button
      className={`chip${size === "sm" ? " sm" : ""}${on ? " on" : ""}${muted ? " muted" : ""}`}
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      style={on && tone ? ({ "--chip-tone": tone } as CSSProperties) : undefined}
    >
      {children}
    </button>
  );
}

/**
 * Segmented switch: one of a few views. The selected segment is the raised, bright one.
 * `onReselect` lets a tap on the selected segment do its second job (日なた ⇄ 日かげ).
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  onReselect,
  label,
}: {
  options: { id: T; label: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
  onReselect?: (id: T) => void;
  label: string;
}) {
  return (
    <div className="seg" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          role="tab"
          aria-selected={o.id === value}
          onClick={() => (o.id === value ? onReselect?.(o.id) : onChange(o.id))}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * 主・副・控えめ・危険 (docs/design-system.md 4.12, 操作の体系 #151). `primary` is the next step of the
 * open layer and there is one at most; `quiet` opens an explanation; `danger` cannot be undone.
 * `sm` sits in a row (32 high, pressable 44); `block` spans the width (44). `busy` turns a ring
 * before the words without changing the width.
 */
export type ButtonKind = "primary" | "secondary" | "quiet" | "danger";
export function Button({
  kind = "secondary",
  size = "md",
  block,
  busy,
  className,
  children,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: ButtonKind; size?: "md" | "sm"; block?: boolean; busy?: boolean }) {
  const cls = ["btn", kind, size === "sm" && "sm", block && "block", className].filter(Boolean).join(" ");
  return (
    <button type={type} className={cls} aria-busy={busy || undefined} {...rest}>
      {busy && <span className="btn-spin" aria-hidden />}
      {children}
    </button>
  );
}

/**
 * Small marks drawn, not typed (#151): ◀ ▶ ＋ − ↔ ● ○ ▾ as characters sit at a height each font
 * chooses, so the same button looks centred on one phone and low on another. A drawn mark is
 * centred in its own box. Sized in em so it follows the text beside it; colour is the text's.
 */
export type GlyphName = "prev" | "next" | "plus" | "minus" | "pair" | "dot" | "ring" | "down" | "up" | "play" | "pause";
const GLYPH: Record<GlyphName, ReactNode> = {
  prev: <path d="M9 1.5 2.5 6 9 10.5z" fill="currentColor" strokeLinejoin="round" />,
  next: <path d="M3 1.5 9.5 6 3 10.5z" fill="currentColor" strokeLinejoin="round" />,
  down: <path d="M2.5 4h7L6 8.5z" fill="currentColor" />,
  up: <path d="M2.5 8h7L6 3.5z" fill="currentColor" />,
  plus: <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />,
  minus: <path d="M2 6h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />,
  pair: <path d="M3.8 3.5 1.5 6l2.3 2.5M8.2 3.5 10.5 6 8.2 8.5M1.8 6h8.4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />,
  dot: <circle cx="6" cy="6" r="3.5" fill="currentColor" />,
  ring: <circle cx="6" cy="6" r="3" fill="none" stroke="currentColor" strokeWidth="1.2" />,
  play: <path d="M3.5 1.8 10 6l-6.5 4.2z" fill="currentColor" strokeLinejoin="round" />,
  pause: <path d="M3 2h2.2v8H3zM6.8 2H9v8H6.8z" fill="currentColor" />,
};
export function Glyph({ name, size = "0.85em" }: { name: GlyphName; size?: string }) {
  return (
    <svg className="glyph" viewBox="0 0 12 12" width={size} height={size} aria-hidden>
      {GLYPH[name]}
    </svg>
  );
}

/**
 * A slider (#151): a thin track, plain white thumbs, the chosen span in the colour of what it sets
 * (`className` "tone-…" sets it; none leaves the span out). One thumb or two (a range). Ticks mark
 * points of reference (基準, 日の出 …). Native range inputs, so keys and VoiceOver work; only the
 * thumbs take the finger, and a drag on it never pulls the sheet it is in (data-no-sheet-drag,
 * which ModalSheet's own touch handling honours).
 */
export function Slider({
  min,
  max,
  step,
  thumbs,
  fill,
  ticks,
  className,
}: {
  min: number;
  max: number;
  step: number;
  thumbs: { value: number; label: string; valueText?: string; onChange: (v: number) => void }[];
  /** The chosen span (values); left out, no span is drawn. */
  fill?: [number, number] | null;
  ticks?: number[];
  className?: string;
}) {
  const pos = (v: number) => ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * 100;
  return (
    <div className={className ? `slider ${className}` : "slider"} data-no-sheet-drag onPointerDown={(e) => e.stopPropagation()}>
      <span className="track" />
      {fill && <span className="fill" style={{ left: `${pos(fill[0])}%`, width: `${pos(fill[1]) - pos(fill[0])}%` }} />}
      {ticks?.map((t) => <span key={t} className="tick" style={{ left: `${pos(t)}%` }} />)}
      {thumbs.map((t) => (
        <input
          key={t.label}
          type="range"
          min={min}
          max={max}
          step={step}
          value={t.value}
          aria-label={t.label}
          aria-valuetext={t.valueText}
          onChange={(e) => t.onChange(Number(e.target.value))}
        />
      ))}
    </div>
  );
}

/** ✓ for a button that has just done its job (記録しました). */
export function CheckGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

/**
 * A step that cannot be undone, in two presses: the first arms it (filled red, `armedLabel`), the
 * second does it; left alone for 3 s it disarms. No confirm window.
 */
export function DangerButton({ label, armedLabel, onConfirm, disabled, block = true }: { label: ReactNode; armedLabel: ReactNode; onConfirm: () => void; disabled?: boolean; block?: boolean }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(t);
  }, [armed]);
  return (
    <Button
      kind="danger"
      block={block}
      className={armed ? "armed" : undefined}
      disabled={disabled}
      onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}
    >
      {armed ? armedLabel : label}
    </Button>
  );
}

/** A round icon button: 36 px to see (sm 32), 44 px to press (#310). */
export function IconButton({ label, onClick, children, size = "md", disabled, expanded }: { label: string; onClick: () => void; children: ReactNode; size?: "md" | "sm"; disabled?: boolean; expanded?: boolean }) {
  return (
    <button type="button" className={`icon-btn${size === "sm" ? " sm" : ""}`} onClick={onClick} aria-label={label} title={label} disabled={disabled} aria-expanded={expanded}>
      {children}
    </button>
  );
}

/** 日の値の出どころの札（src/sourceTag.ts）。 */
export type Kind = SourceTag;

/** Status of a day's values: where they came from. */
/**
 * 札。出どころの札は「予報」「観測」の言葉で書き、細かい種類（府県・確定 …）と説明は title と読み上げに（12/18 初見の予行、shared/words/source.ts sourceKindWord）。
 * detail は細かい種類をそのまま書く所（予報の履歴・雨の答え合わせなど、府県と週間を見分ける所）。
 */
export function Badge({ kind, confidence, detail = false }: { kind: Kind | DayRel; confidence?: Confidence | null; detail?: boolean }) {
  const rel = (DAY_RELS as readonly string[]).includes(kind) ? (kind as DayRel) : null;
  const src = rel ? null : (kind as SourceTag);
  const of = src && sourceKindOf(src);
  return (
    <span className={`badge ${of ?? "relative"}`} {...(src && !detail ? { title: sourceTitle(src) } : {})}>
      {src && of ? (detail ? sourceName(src) : sourceKindWord(of)) : rel && dayRelText(rel)}
      {of === "forecast" && confidence && <Conf value={confidence} jma={src !== "filled"} />}
    </span>
  );
}

/**
 * 信頼度 of a forecast day (A/B/C, from the ensemble's spread; shared/confidence.ts). Written as a
 * letter after 予報; only C carries a colour (the caution colour) — A and B stay quiet.
 */
export function Conf({ value, jma }: { value: Confidence; jma: boolean }) {
  return (
    <b className={`conf conf-${value}`} title={confText(value, jma)}>
      {value}
    </b>
  );
}

/** The 信頼度 of a day's row, when it is a forecast with one. */
export const confidenceOfRow = (row: { type?: unknown; confidence?: unknown } | null | undefined): Confidence | null =>
  row?.type === "forecast" && (row.confidence === "A" || row.confidence === "B" || row.confidence === "C") ? row.confidence : null;

/**
 * A date as text: the month/day in the normal ink and only the weekday in its day tone
 * (土 blue, 日・祝 red), so day colours never compete with data colours.
 */
export function DayLabel({ date, year = false, weekday = true }: { date: string; year?: boolean; weekday?: boolean }) {
  const tone = dayTone(date);
  return (
    <span className="day-label">
      {year ? dateLabel(date, { year: true, weekday: false }) : monthDay(date)}
      {weekday && <span className={`wd tone-${tone}`}>（{weekdayOf(date)}）</span>}
    </span>
  );
}

/** A value with its unit, digits by the unit; "—" when missing. */
export function Num({
  value,
  unit,
  hourly = false,
  tone,
  showUnit = true,
}: {
  value: unknown;
  unit: string;
  hourly?: boolean;
  tone?: DataColor;
  showUnit?: boolean;
}) {
  const v = num(value);
  if (v == null) return <span className="num none">—</span>;
  return (
    <span className={`num${tone ? ` tone-${tone}` : ""}`}>
      {formatNumber(v, digitsOf(unit, hourly))}
      {showUnit && <small className="unit">{unit}</small>}
    </span>
  );
}

/** The forecast mark in graphs: a hatch behind the lines (line style only ever says which day). */
export function ForecastHatch({ id }: { id: string }) {
  return (
    <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="6" height="6" className="hatch-bg" />
      <line x1="0" y1="0" x2="0" y2="6" className="hatch-line" />
    </pattern>
  );
}

/**
 * The levels of a value (肌感の段・明るさの段) beside a graph's axis: a thin strip in each level's
 * colour just left of the plot, and a guide line where one level meets the next. The plot itself
 * keeps the face every graph has, so the lines stay easy to see (#151 日を並べる画面の決まり 2).
 */
export function LevelScale({ left, right, bands }: { left: number; right: number; bands: { y1: number; y2: number; color: string }[] }) {
  return (
    <g className="level-scale" aria-hidden>
      {bands.map((b, i) => (
        <g key={i}>
          <rect x={left - 5} y={b.y1 + 0.5} width={BAR_W} height={Math.max(0, b.y2 - b.y1 - 1)} rx={BAR_W / 2} fill={b.color} />
          {i > 0 && <line x1={left} x2={right} y1={b.y2} y2={b.y2} className="chart-grid level" />}
        </g>
      ))}
    </g>
  );
}

/**
 * A marker shape for the 時間区分 lines (their colours are a neutral family, so the shape tells them
 * apart). Drawn centred on (x, y); `hollow` for the comparison day.
 */
export function Mark({ shape, x, y, r = 3.4, color, hollow = false }: { shape: BandMark; x: number; y: number; r?: number; color: string; hollow?: boolean }) {
  const fill = hollow ? "var(--surface-base)" : color;
  const common = { fill, stroke: color, strokeWidth: 1.4 };
  switch (shape) {
    case "square":
      return <rect x={x - r * 0.9} y={y - r * 0.9} width={r * 1.8} height={r * 1.8} rx={0.6} {...common} />;
    case "triangle":
      return <path d={`M${x} ${y - r * 1.1}L${x + r * 1.05} ${y + r * 0.8}H${x - r * 1.05}Z`} {...common} />;
    case "diamond":
      return <path d={`M${x} ${y - r * 1.15}L${x + r * 1.05} ${y}L${x} ${y + r * 1.15}L${x - r * 1.05} ${y}Z`} {...common} />;
    case "ring":
      return <circle cx={x} cy={y} r={r} fill="var(--surface-base)" stroke={color} strokeWidth={2} />;
    default:
      return <circle cx={x} cy={y} r={r} {...common} />;
  }
}

/** The same marker as a small inline icon (chips and legends). */
export function MarkIcon({ shape, color }: { shape: BandMark; color: string }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="mark-icon">
      <Mark shape={shape} x={6} y={6} r={3.6} color={color} />
    </svg>
  );
}

const TAG_H = 15;
/** 軸に置く値の札の並び（ty は札の真ん中の高さ）。目盛りが札にゆずるかを、呼ぶ側も同じ置き場で決める。 */
export function guideTags(points: readonly { y: number; color: string; label?: string }[], top: number, bottom: number) {
  // Lay the tags out top to bottom with at least one tag height between them.
  const tags = points
    .map((p, i) => ({ ...p, i, ty: p.y }))
    .filter((p) => p.label)
    .sort((a, b) => a.y - b.y);
  // いちばん上の札は、軸の上の単位（top の 6 上）に触れない所まで下げる。
  if (tags.length) tags[0].ty = Math.max(tags[0].ty, top + TAG_H / 2 - 4);
  for (let k = 1; k < tags.length; k++) tags[k].ty = Math.max(tags[k].ty, tags[k - 1].ty + TAG_H + 1);
  const overflow = tags.length ? tags[tags.length - 1].ty - (bottom - TAG_H / 2) : 0;
  if (overflow > 0) for (const t of tags) t.ty -= overflow;
  return tags;
}

/**
 * The guide that follows the finger on a graph (rule: 触っている所に補助線): a vertical line at the
 * touched position and, for the target day's points, dashed lines across to the value axis, where
 * a tag in the line's colour gives the value (tags close together are pushed apart, never overlap).
 */
export function GuideLines({
  x,
  top,
  bottom,
  left,
  points,
}: {
  x: number;
  top: number;
  bottom: number;
  left: number;
  points: { y: number; color: string; label?: string }[];
}) {
  const tags = guideTags(points, top, bottom);
  return (
    <g className="guide" pointerEvents="none">
      <line x1={x} x2={x} y1={top} y2={bottom} className="guide-v" />
      {points.map((p, i) => (
        <line key={i} x1={left} x2={x} y1={p.y} y2={p.y} className="guide-h" stroke={p.color} />
      ))}
      {tags.map((t) => {
        const w = Math.max(20, t.label!.length * 5.6 + 6);
        // Right-aligned to the value axis, but never out past the graph's own left edge (a narrow
        // margin with a wide value would cut the tag: 19.7 shown as 9.7).
        return (
          <g key={`tag-${t.i}`} transform={`translate(${Math.max(0, left - 2 - w)}, ${t.ty - TAG_H / 2})`}>
            <rect width={w} height={TAG_H} rx={RADIUS.xs} fill={t.color} className="guide-tag" />
            <text x={w / 2} y={11} textAnchor="middle" className="guide-tag-text">
              {t.label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export interface ReadoutRow {
  key: string;
  label: ReactNode;
  /** Text colour of the values (a data colour), or none. */
  color?: string;
  mark?: BandMark;
  /** This row's unit, when it differs from the card's. */
  unit?: string;
  a: ReactNode;
  b?: ReactNode;
  /** 差。無い・空なら「—」。 */
  diff?: ReactNode;
  /** 差の下に小さく添える 1 行（「312日で」：比べた日数。全体レビュー B2-08）。差の欄の幅を広げないため 2 行目に置く。 */
  diffNote?: string;
  /** Words, not numbers (明るさ, 空): smaller, and may take two lines rather than run into the next column. */
  text?: boolean;
  /** a・b が部品で描いた数のとき（差の書き方など）：文字の数と同じに、単位を付けて数の形で描く。 */
  number?: boolean;
}

/**
 * The values at the touched (or selected) position, in a card above the graph — the same card on
 * every graph: what · target · comparison · difference.
 */
/**
 * `dates` name the two days under their column heads (対象 / 比較), so the title stays short and
 * nothing is cut: a title that carried both dates ran out of its column.
 */
export function GraphReadout({
  title,
  rows,
  unit,
  live,
  dates,
  bare = false,
  footer,
  lead,
  single = false,
}: {
  /** One day alone (1日モード, #247): the 比較 and 差 columns are left out. */
  single?: boolean;
  title: ReactNode;
  rows: ReadoutRow[];
  unit: string;
  live?: boolean;
  dates?: { a?: ReactNode; b?: ReactNode };
  /** A line under the rows, inside the card (the daily graph: the day's weather by time band). */
  footer?: ReactNode;
  /** 差の 1 文（比較のとき、表の上。11/29）。 */
  lead?: ReactNode;
  /** The grid alone, for a face that is already a card (the day's summary): no card in a card. */
  bare?: boolean;
}) {
  // 1日だけのときは横1列（時刻・値・平均・差・天気を並べる、2026-11-18 渡辺さん「スクロールが長すぎる」）。
  // 列が足りなければ折り返す。名前は値の上に小さく、単位は名前の後ろに。
  if (single && !bare) {
    return (
      <div className={live ? "readout-card ro-strip live" : "readout-card ro-strip"} aria-live="polite">
        <b className="ro-title">{title}</b>
        {rows.map((r) => {
          const u = r.text || (r.a != null && typeof r.a === "object" && !r.number) ? "" : (r.unit ?? unit);
          return (
            <span key={r.key} className={r.text ? "ro-cell ro-cell-text" : "ro-cell"}>
              <small className="ro-label">
                {r.mark && <MarkIcon shape={r.mark} color={r.color ?? "currentColor"} />}
                {r.label}
                {u && <span className="ro-unit">{u}</span>}
              </small>
              <span className={`ro-v${r.text ? " ro-text" : ""}`} style={r.mark ? undefined : { color: r.color }}>
                {r.a}
              </span>
            </span>
          );
        })}
        {footer}
      </div>
    );
  }
  // 2日を比べるとき（2026-11-18）：列の頭は日付だけの1行（対象・比較の言葉は読み上げで）。
  const line = (r: ReadoutRow) => {
    const words = (v: ReactNode) => (r.text && typeof v === "string" ? <PhraseText word={v} /> : v);
    const u = r.text || (r.a != null && typeof r.a === "object" && !r.number) ? "" : (r.unit ?? unit);
    const kind = (v: ReactNode) => (r.number || typeof v === "string" || typeof v === "number" ? "" : " ro-icon");
    return (
      <Fragment key={r.key}>
        <span className={r.text ? "ro-label ro-text-label" : "ro-label"}>
          {r.mark && <MarkIcon shape={r.mark} color={r.color ?? "currentColor"} />}
          {r.label}
          {u && <small className="ro-unit">{u}</small>}
        </span>
        <span className={`ro-v${r.text ? " ro-text" : ""}${kind(r.a)}`} style={r.mark ? undefined : { color: r.color }}>
          {words(r.a)}
        </span>
        {!single && (
          <span className={`ro-v ro-b${r.text ? " ro-text" : ""}${kind(r.b ?? "—")}`} style={r.mark ? undefined : { color: r.color }}>
            {words(r.b ?? "—")}
          </span>
        )}
        {!single && (
          <span className="ro-v ro-diff">
            {r.diff || "—"}
            {r.diffNote && <small className="ro-diff-note">{r.diffNote}</small>}
          </span>
        )}
      </Fragment>
    );
  };
  return (
    <div className={bare ? "readout-bare" : live ? "readout-card live" : "readout-card"} aria-live={bare ? undefined : "polite"}>
      {lead && !single && <p className="ro-lead">{lead}</p>}
      <div className={single ? "ro-grid ro-single" : "ro-grid ro-pair"}>
        <b className="ro-title">{title}</b>
        <small className="ro-col" aria-label={single ? undefined : sideLabel("target", typeof dates?.a === "string" ? dates.a : "")}>
          {dates?.a ? <em>{dates.a}</em> : single ? "" : SIDE_HEAD.target}
        </small>
        {!single && (
          <small className="ro-col" aria-label={sideLabel("other", typeof dates?.b === "string" ? dates.b : "")}>
            {dates?.b ? <em>{dates.b}</em> : SIDE_HEAD.other}
          </small>
        )}
        {!single && <small className="ro-col">{SIDE_HEAD.diff}</small>}
        {rows.map(line)}
      </div>
      {footer}
    </div>
  );
}


/**
 * A long press (#176): `onLong` after `ms` held still; a move of more than 8px (a swipe, a scroll)
 * or lifting the finger first cancels it. When it fires, the click that follows the lift is
 * swallowed, so the tap's own job (opening the day) does not run as well. `onLong` gets the element
 * the press began on and may return false (nothing there to open): then the tap goes on as usual.
 * Spread the result on the element; nothing is attached when `onLong` is undefined.
 */
export function useLongPress(onLong: ((target: Element) => boolean | void) | undefined, ms = 450) {
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number; target: Element } | null>(null);
  const clear = () => {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  };
  useEffect(() => clear, []);
  if (!onLong) return {};
  return {
    onPointerDown: (e: ReactPointerEvent) => {
      clear();
      start.current = { x: e.clientX, y: e.clientY, target: e.target as Element };
      timer.current = window.setTimeout(() => {
        timer.current = null;
        const target = start.current?.target;
        if (target && onLong(target) !== false) swallowNextClick();
      }, ms);
    },
    onPointerMove: (e: ReactPointerEvent) => {
      if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 8) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onContextMenu: (e: ReactMouseEvent) => e.preventDefault(),
  };
}

function swallowNextClick() {
  const stop = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
  };
  window.addEventListener("click", stop, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 700);
}

/**
 * What a sideways pull will do (rule: 引っ張ったときの案内): the day it moves to appears in the space
 * the pull opens, and turns to "離すと移動" once releasing would move. `pull` is from useSwipeDays
 * (+ = next day, − = previous day; ±1 = far enough).
 */
export function SwipeHint({ pull, prev, next }: { pull: number; prev: string; next: string }) {
  const toNext = pull > 0;
  const amount = Math.min(1, Math.abs(pull));
  const ready = Math.abs(pull) >= 1;
  if (amount < 0.05) return null;
  return (
    <div className={`swipe-hint ${toNext ? "to-next" : "to-prev"}${ready ? " ready" : ""}`} style={{ opacity: Math.min(1, amount * 1.6) }} aria-hidden>
      <span className="swipe-hint-inner" style={{ transform: `translateX(${(toNext ? 1 : -1) * (1 - amount) * 40}px)` }}>
        {!toNext && <ChevronGlyph dir="left" />}
        <span className="swipe-hint-text">
          <b>{dateLabel(toNext ? next : prev)}</b>
          <small>{swipeText(ready ? "ready" : toNext ? "next" : "prev")}</small>
        </span>
        {toNext && <ChevronGlyph dir="right" />}
      </span>
    </div>
  );
}

const ChevronGlyph = ({ dir }: { dir: "left" | "right" }) => (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden className="swipe-hint-chevron">
    <path d={dir === "left" ? "M10 3L5 8l5 5" : "M6 3l5 5-5 5"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** ⓘ だけ（開くものが別の場所にあるとき：表の見出しの ⓘ で表の下に開く、など）。押せる範囲は 44px（.info-btn）。 */
export function InfoButton({ open, onToggle, what }: { open: boolean; onToggle: () => void; what: string }) {
  return (
    <button className="info-btn" onClick={onToggle} aria-expanded={open} aria-label={open ? `${what}を閉じる` : `${what}を開く`}>
      ⓘ
    </button>
  );
}

/**
 * A note that stays short: one line always shown (what you must know, or nothing), and the rest
 * behind ⓘ for whoever wants how it is worked out. The explanation is never in the way of the graph.
 */
export function InfoNote({ children, more, className, unusual }: { children?: ReactNode; more: ReactNode; className?: string; /** いつもと違うときだけ：赤い ⓘ のすぐ前に置く短い言葉（「対応待ち」など）。 */ unusual?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const button = (
    <button className={unusual ? "info-btn unusual" : "info-btn"} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${unusual ? "いつもと違うことの" : ""}${open ? "説明を閉じる" : "説明を開く"}`}>
      ⓘ
    </button>
  );
  return (
    <div className={`info-note${className ? ` ${className}` : ""}`}>
      <p>
        {children}
        {unusual ? (
          <>
            {" "}
            <span className="info-unusual">
              {unusual}
              {button}
            </span>
          </>
        ) : (
          button
        )}
      </p>
      {open && <p className="info-more">{more}</p>}
    </div>
  );
}

/**
 * 畳む・開く（Fold、2026-11-18 渡辺さん「長すぎるのでアニメーションで開く」）：長い一覧の続きを畳んでおき、ボタンの下へ
 * 高さをなめらかに開く（MOTION.enter。ボタンは動かず、指の下から中身が伸びる）。閉じている間は中身を読み上げにも出さない。動きを減らす設定では一瞬で開く。
 * ボタンの言葉は開く前・開いた後で変える（何が出てくるかを書く）。
 */
export function Fold({ open, onToggle, openLabel, closeLabel, children }: { open: boolean; onToggle: () => void; openLabel: ReactNode; closeLabel: ReactNode; children: ReactNode }) {
  return (
    <div className={`fold${open ? " open" : ""}`}>
      <Button size="sm" className="fold-btn" aria-expanded={open} onClick={onToggle}>
        <Glyph name={open ? "up" : "down"} />
        {open ? closeLabel : openLabel}
      </Button>
      <div className="fold-body" inert={!open || undefined} aria-hidden={!open || undefined}>
        <div className="fold-inner">{children}</div>
      </div>
    </div>
  );
}

/**
 * A section's heading inside a sheet (#151 時間帯の箱): a hairline above, the name at the left, and
 * an optional note or control at the right. Sections are told apart by this line, not by boxes, so
 * the boxes left are the two that mean something: the summary (raised) and a graph's readout (inset).
 */
export function SectionHead({ title, children, as: Tag = "h4" }: { title: ReactNode; children?: ReactNode; as?: "h3" | "h4" | "p" }) {
  return (
    <div className="section-head">
      <Tag className="section-title">{title}</Tag>
      {children}
    </div>
  );
}

/**
 * A help line under a setting (#151: 説明は短い1行): the first sentence shows, the rest opens with ⓘ.
 * `lead` sets it as a group's lead (a little larger) instead of a row's help.
 */
export function Help({ text, lead }: { text: string; lead?: boolean }) {
  const [open, setOpen] = useState(false);
  const cut = text.indexOf("。");
  const first = cut >= 0 ? text.slice(0, cut + 1) : text;
  const rest = cut >= 0 ? text.slice(cut + 1).trim() : "";
  const cls = lead ? "set-lead help" : "set-help help";
  return (
    <span className={cls}>
      <span className="help-first">
        {first}
        {rest && (
          <button className="info-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "説明を閉じる" : "説明を開く"}>
            ⓘ
          </button>
        )}
      </span>
      {open && rest && <span className="help-more">{rest}</span>}
    </span>
  );
}

/** A legend's neutral sample colour: the legend tells which day, the graph's colour tells what. */
const SAMPLE_INK = "var(--ink-secondary)";

/**
 * A legend's line sample, drawn by the line rule (tokens.ts lineLook) so it matches the graph's
 * lines exactly. Give `look` to copy a line as drawn, or `day` (and `color`, `kind`) to draw one.
 */
export function LineSample({ look, day = "target", color = SAMPLE_INK, kind = "value" }: { look?: LineLook; day?: LineDay; color?: string; kind?: LineKind }) {
  const l = look ?? lineLook(day, color, { kind });
  return (
    <svg className="line-sample" width="22" height="6" aria-hidden>
      <line x1="1" x2="21" y1="3" y2="3" stroke={l.stroke} strokeWidth={l.strokeWidth} strokeDasharray={l.strokeDasharray} opacity={l.opacity} />
    </svg>
  );
}

/** A legend's bar sample by the bar rule (tokens.ts barLook): the target filled, the comparison outlined. */
export function BarSample({ day, color = SAMPLE_INK }: { day: LineDay; color?: string }) {
  const b = barLook(day, color);
  // The graph's amount bar in small: top corners round, the foot square (tokens.ts barPath).
  return (
    <svg className="line-sample" width="12" height="12" aria-hidden>
      <path d={barPath(1.75, 1.75, 8.5, 9.5, SHAPE.bar.radius)} fill={b.fill} stroke={b.stroke} strokeWidth={1.5} opacity={b.opacity} />
    </svg>
  );
}

/** A legend's 幅 sample: the target a filled round bar, the comparison an outlined one (Chart RangeBars). */
export function RangeSample({ day, color = SAMPLE_INK }: { day: LineDay; color?: string }) {
  const b = barLook(day, color);
  return (
    <svg className="line-sample" width="10" height="14" aria-hidden>
      <rect x="2" y="1" width={PILL_W} height="12" rx={PILL_W / 2} fill={b.fill} stroke={b.stroke} strokeWidth={SHAPE.range.compareStroke} opacity={b.opacity} />
    </svg>
  );
}
