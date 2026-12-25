// "◀ 2026/11/10 ▶" header of a strip.
// Tap an arrow: one day. Long-press an arrow and slide down (or sideways in its direction): whole
// weeks, more the farther the finger goes; the badge shows the day it will land on. Slide back up to cancel.
// Tap the date: open the calendar.

import { type MouseEvent, type PointerEvent, type ReactNode, useRef, useState } from "react";
import { addDays } from "../../shared/dates";
import { weekSteps } from "../compare";
import { dateLabel, shortDay } from "../design/format";
import { ChevronIcon } from "./icons";
import { weeksHint, weeksText } from "../partText";

const LONG_PRESS_MS = 400;
/** 長押しを離してから、捨てる click が来るまでの猶予（長押しの長さと同じ。click は離した直後に来る）。 */
const LONG_CLICK_MS = LONG_PRESS_MS;

interface Props {
  label: string;
  date: string | null;
  canBack: boolean;
  canForward: boolean;
  onStep: (days: number) => void;
  onOpenCalendar: () => void;
  todayChip?: "back" | "forward" | null;
  onToday?: () => void;
  /** Controls at the right end of the header (linking and compare rule, or the focus button). */
  extra?: ReactNode;
  /** 見ている日の呼び方（今日・明日・昨日・対象日、11/29）。日付の前に小さく。 */
  role?: string;
  /** 年を付けるかの基準の日（今日）：同じ年なら「11/10（火）」、ほかの年は「’25/11/10（月）」。 */
  yearOf?: string;
}

function Arrow({
  dir,
  disabled,
  onStep,
  side,
  onPreview,
}: {
  dir: -1 | 1;
  disabled: boolean;
  onStep: (days: number) => void;
  side: string;
  /** While held: the weeks it would jump (0 = cancel), null when let go. */
  onPreview: (weeks: number | null) => void;
}) {
  const press = useRef<{ x: number; y: number; timer: number; long: boolean } | null>(null);
  // 長押しを離した直後に来る、その長押しと同じ操作（指・マウス）から来た click だけを捨てる（短く押したときの1日送りは click だけ
  // が行う）。キーボードの click（detail が 0）は捨てない。印は長押しを離したときだけ付き、時刻つきなので、click が来なかったとき
  // （キャンセル・指がずれた）に残っても、次の別の押下を捨てない（12/4 レビュー：前は起動から 0.4 秒の押下や、長押しの直後の
  // Enter も捨てていた）。
  const afterLong = useRef<number | null>(null);
  const [weeks, setWeeksState] = useState<number | null>(null);
  const setWeeks = (w: number | null) => {
    setWeeksState(w);
    onPreview(w);
  };

  // 短く押す：ボタンの標準の押下（click。タッチ・マウス・Enter・Space のどれでも）で、ちょうど1日（12/4：WebKit のタッチで
  // 短く押しても動かないことがあり、Enter・Space でも動かなかった。前は pointerup で1日送りしていた）。
  // 長押し：pointer の時間で週送り（今までどおり）。
  const click = (e: MouseEvent<HTMLButtonElement>) => {
    const at = afterLong.current;
    afterLong.current = null;
    const fromLong = at != null && e.detail > 0 && performance.now() - at < LONG_CLICK_MS;
    if (fromLong || disabled) return;
    onStep(dir);
  };
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    afterLong.current = null;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = { x: e.clientX, y: e.clientY, timer: 0, long: false };
    p.timer = window.setTimeout(() => {
      p.long = true;
      setWeeks(1);
      navigator.vibrate?.(10);
    }, LONG_PRESS_MS);
    press.current = p;
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p?.long) return;
    const next = weekSteps(e.clientX - p.x, e.clientY - p.y, dir);
    if (next !== weeks) {
      setWeeks(next);
      navigator.vibrate?.(5);
    }
  };
  const up = () => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    window.clearTimeout(p.timer);
    if (p.long) {
      afterLong.current = performance.now();
      if (weeks) onStep(dir * 7 * weeks);
    }
    setWeeks(null);
  };
  const cancel = () => {
    // キャンセルのあとは click が来ないので、印は付けない（付けると次の Enter・Space が捨てられていた）。
    if (press.current) window.clearTimeout(press.current.timer);
    afterLong.current = null;
    press.current = null;
    setWeeks(null);
  };

  return (
    <span className="arrow-wrap">
      <button
        className="arrow"
        aria-label={`${side}を${dir < 0 ? "1日前へ" : "1日後へ"}`}
        aria-description="長押しして下へ引くと週単位で移動します"
        disabled={disabled}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onClick={click}
        onContextMenu={(e) => e.preventDefault()}
      >
        <ChevronIcon dir={dir < 0 ? "left" : "right"} />
      </button>
    </span>
  );
}

export function DateNav({ label, date, canBack, canForward, onStep, onOpenCalendar, todayChip, onToday, extra, role, yearOf }: Props) {
  // 見出しの日付（11/29）：曜日を添え、年は基準の日と違うときだけ短く。基準が無ければ前のとおり年つき。
  const head = (d: string) => (yearOf ? shortDay(d, yearOf, { weekday: true }) : dateLabel(d, { year: true, weekday: false }));
  // While an arrow is held, the date itself shows where the jump will land (it sits above the
  // finger, so it stays in sight while sliding down).
  const [preview, setPreview] = useState<{ dir: -1 | 1; weeks: number } | null>(null);
  const side = label.split(" ")[0];
  const landing = preview && date && preview.weeks > 0 ? addDays(date, preview.dir * 7 * preview.weeks) : null;
  return (
    // Left-aligned and compact: it stays clear of the centre band that runs through both tables.
    // The side is told by the label for screen readers and by the table's own shade on screen.
    <div className="date-nav" role="group" aria-label={label}>
      <Arrow dir={-1} disabled={!canBack} onStep={onStep} side={side} onPreview={(w) => setPreview(w == null ? null : { dir: -1, weeks: w })} />
      <button className="date-button" onClick={onOpenCalendar} disabled={!date} aria-label={date ? `${label.split(" ")[0]} ${dateLabel(date, { year: true })}。カレンダーを開く` : undefined}>
        {preview ? (
          <span className="week-preview">{landing ? head(landing) : date ? head(date) : ""}</span>
        ) : date ? (
          <>
            {role && <span className="date-role">{role}</span>}
            <span className="date-text">{head(date)}</span>
          </>
        ) : (
          "該当日なし"
        )}
      </button>
      <Arrow dir={1} disabled={!canForward} onStep={onStep} side={side} onPreview={(w) => setPreview(w == null ? null : { dir: 1, weeks: w })} />
      <span className="today-slot">
        {preview ? (
          <span className="week-badge" role="status" aria-live="assertive">
            {weeksText(preview.weeks || null, preview.dir < 0)}
            <em>{weeksHint(preview.weeks || null)}</em>
          </span>
        ) : todayChip && (
          <button className="today-chip" onClick={onToday}>
            {todayChip === "back" ? <><ChevronIcon dir="left" size={13} />今日</> : <>今日<ChevronIcon dir="right" size={13} /></>}
          </button>
        )}
      </span>
      {extra && <span className="date-nav-extra">{extra}</span>}
    </div>
  );
}
