// The calendar for picking the target day or the comparison day (rule: カレンダー).
//
// Top: the pair as it will be — 対象 ↔ 比較 and the interval in words (7日前, 前年同曜日 …) — so the
// choice is seen before it is made. For the comparison day, the presets sit above the month.
// Each day shows its weather and maximum temperature; the other side's day is marked, the current
// one framed, forecast days hatched. In 比較, a tap previews (the top line changes); a second tap on the
// same day, or 決定, confirms. In 1日, one tap moves there (12/4 渡辺さん: nothing to check as a pair). Months move with ‹ › or a sideways swipe; 年 jumps far.

import { INSUFFICIENT, isInsufficient } from "../../shared/availability";
import { useEffect, useMemo, useState } from "react";
import { addDays, daysOfMonth, FORECAST_DAYS, monthOf } from "../../shared/dates";
import { roundJma } from "../../shared/numbers";
import { dayTone, holidayName, WEEKDAYS } from "../../shared/holidays";
import { COMPARE_MODES, type CompareMode, diffDays, matchDate } from "../compare";
import { useLookbackDays } from "../data/lookback";
import type { WeatherStore } from "../data/store";
import { dateLabel } from "../design/format";
import { ChevronIcon } from "./icons";
import { Button, Chip, confidenceOfRow, Glyph } from "./kit";
import { LOOKBACK_WORDS } from "./lookback/words";
import { ModalSheet, useSheetClose } from "./ModalSheet";
import { useSwipeDays } from "./useSwipeDays";
import { TyphoonTag } from "./TyphoonTag";
import { DayWeatherIcon } from "./WeatherIcon";
import { STORM, stormOfRow } from "../../shared/storm";
import { summaryAttr, useDaySummaryPress } from "./daySummaryPress";

export type CalendarSide = "target" | "compare";

interface Props {
  side: CalendarSide;
  target: string;
  compare: string | null;
  /** 1日モード：比較日は無いので、対象日だけを見せる（2026-11-22 渡辺さん）。 */
  single?: boolean;
  mode: CompareMode;
  /** Range for this side's day. */
  min: string;
  max: string;
  store: WeatherStore | null;
  station: string;
  today: string;
  /** The comparison day a target day would get (the interval stays). */
  partnerOf: (target: string) => string | null;
  onTarget: (date: string) => void;
  /** A comparison day picked freely: the interval becomes カスタム. */
  onCompare: (date: string) => void;
  onPreset: (mode: CompareMode) => void;
  onClose: () => void;
  /** 月の概要（月の振り返り）を開く（今月までの月：先の月には記録が無い）。 */
  onMonthReview?: (month: string) => void;
  /** 年の概要を開く（2026-11-22）。 */
  onYearReview?: (year: string) => void;
}

const shiftMonth = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

/** The interval between the two days in words: the preset's name when one matches, else days. */
export function intervalLabel(target: string, compare: string | null): string {
  if (!compare) return "";
  for (const { mode, label } of COMPARE_MODES) if (mode !== "custom" && matchDate(target, mode) === compare) return label;
  const d = diffDays(target, compare);
  if (d === 0) return "同じ日";
  // A year or more apart: count from the same date that many years away ("1年前の6日前"), which
  // reads far better than "371日前".
  const years = Math.round(d / 365.25);
  if (years !== 0) {
    const t = new Date(Date.parse(target + "T00:00:00Z"));
    t.setUTCFullYear(t.getUTCFullYear() + years);
    const rest = diffDays(t.toISOString().slice(0, 10), compare);
    const y = `${Math.abs(years)}年${years < 0 ? "前" : "後"}`;
    return rest === 0 ? `${y}の同じ日` : `${y}の${Math.abs(rest)}日${rest < 0 ? "前" : "後"}`;
  }
  return `${Math.abs(d)}日${d < 0 ? "前" : "後"}`;
}

interface Candidate {
  date: string;
  /** Picked through a preset: confirming applies the preset (not カスタム). */
  mode?: CompareMode;
}

const MONTHS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];

function Body(p: Props) {
  const close = useSheetClose();
  const value = p.side === "target" ? p.target : (p.compare ?? p.target);
  const [cand, setCand] = useState<Candidate | null>(null);
  const shown = cand?.date ?? value;
  const [month, setMonth] = useState(monthOf(value));
  const thisMonth = p.today < p.min ? p.min : p.today > p.max ? p.max : p.today;
  const canPrev = shiftMonth(month, -1) >= monthOf(p.min);
  const canNext = shiftMonth(month, 1) <= monthOf(p.max);
  const move = (n: number) => {
    const next = shiftMonth(month, n);
    if (next >= monthOf(p.min) && next <= monthOf(p.max)) setMonth(next);
  };
  const swipe = useSwipeDays(move);
  // A long press on a day's picture: that day's summary (#176), over the calendar.
  const press = useDaySummaryPress();

  // The pair as it would be with the candidate.
  const pairTarget = p.side === "target" ? shown : p.target;
  const pairCompare = p.side === "target" ? p.partnerOf(shown) : shown;
  const other = p.single ? null : p.side === "target" ? p.compare : p.target;

  // Load this month's days quietly, so each cell can show its weather.
  const days = daysOfMonth(month);
  useEffect(() => {
    p.store?.prefetch(
      p.station,
      days.filter((d) => d >= p.min && d <= p.max),
      "calendar",
    );
    return () => p.store?.prefetch(p.station, [], "calendar");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, p.station]);

  // 記事がある日の小さな点（12/28 渡辺さん）。
  const articles = useLookbackDays(p.station, month);

  const lead = new Date(days[0] + "T00:00:00Z").getUTCDay();
  const years = useMemo(() => {
    const out: number[] = [];
    for (let y = +p.max.slice(0, 4); y >= +p.min.slice(0, 4); y--) out.push(y);
    return out;
  }, [p.min, p.max]);

  const confirm = (c: Candidate | null) => {
    if (!c || (c.date === value && !c.mode)) return close();
    if (p.side === "target") p.onTarget(c.date);
    else if (c.mode) p.onPreset(c.mode);
    else p.onCompare(c.date);
    close();
  };
  const tap = (d: string) => {
    // 「1日」は組み合わせを確かめるものが無いので、1回のタップでその日に移る（12/4 渡辺さん）。
    if (p.single && p.side === "target") return confirm({ date: d });
    // A second tap on the previewed day confirms it.
    if (cand?.date === d) return confirm(cand);
    setCand({ date: d });
    if (monthOf(d) !== month) setMonth(monthOf(d));
  };

  const presets = p.side === "compare" ? COMPARE_MODES.filter((m) => m.mode !== "custom") : [];

  return (
    <>
      {/* The pair as it will be. */}
      <div className={`cal-pair${cand ? " changed" : ""}${p.single ? " single" : ""}`} aria-live="polite">
        <span className={p.side === "target" ? "cal-pair-side picking" : "cal-pair-side"}>
          {!p.single && <small>対象</small>}
          {dateLabel(pairTarget)}
          {holidayName(pairTarget) && <small className="cal-pair-holiday">{holidayName(pairTarget)}</small>}
        </span>
        {!p.single && (
          <>
          <span className="cal-pair-link" aria-hidden>
            <Glyph name="pair" size="14px" />
          </span>
          <span className={p.side === "compare" ? "cal-pair-side picking" : "cal-pair-side"}>
            <small>比較</small>
            {pairCompare ? dateLabel(pairCompare, { year: pairCompare.slice(0, 4) !== pairTarget.slice(0, 4) }) : "—"}
            {pairCompare && holidayName(pairCompare) && <small className="cal-pair-holiday">{holidayName(pairCompare)}</small>}
          </span>
          <span className="cal-pair-interval">
            {intervalLabel(pairTarget, pairCompare)}
            {p.side === "compare" && cand && !cand.mode && !COMPARE_MODES.some((m) => m.mode !== "custom" && matchDate(pairTarget, m.mode) === pairCompare)
              ? "・日付を選ぶ"
              : ""}
          </span>
          </>
        )}
      </div>

      {presets.length > 0 && (
        <div className="chip-row cal-presets">
          {presets.map(({ mode, label }) => {
            const d = matchDate(p.target, mode);
            const on = cand ? cand.mode === mode : p.mode === mode;
            return (
              <Chip
                key={mode}
                size="sm"
                on={on}
                onClick={() => {
                  if (!d) return;
                  if (cand?.mode === mode) return confirm(cand);
                  setCand({ date: d, mode });
                  setMonth(monthOf(d));
                }}
              >
                {label}
              </Chip>
            );
          })}
        </div>
      )}

      <header className="calendar-head">
        <button className="icon-btn sm" disabled={!canPrev} onClick={() => move(-1)} aria-label="前の月">
          <ChevronIcon />
        </button>
        <strong>
          <select
            className="cal-year"
            value={month.slice(0, 4)}
            onChange={(e) => {
              const m = `${e.target.value}-${month.slice(5)}`;
              setMonth(m < monthOf(p.min) ? monthOf(p.min) : m > monthOf(p.max) ? monthOf(p.max) : m);
            }}
            aria-label="年"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}年
              </option>
            ))}
          </select>
          {/* 月：年と同じ選び方（2026-11-22 渡辺さん「年をタップ → 月をタップ で月を選ぶのが自然」）。
              月の概要は、日の並びの下の1行から開く。 */}
          <select
            className="cal-year cal-month"
            value={month.slice(5)}
            onChange={(e) => {
              const m = `${month.slice(0, 4)}-${e.target.value}`;
              setMonth(m < monthOf(p.min) ? monthOf(p.min) : m > monthOf(p.max) ? monthOf(p.max) : m);
            }}
            aria-label="月"
          >
            {MONTHS.map((mm) => {
              const m = `${month.slice(0, 4)}-${mm}`;
              return (
                <option key={mm} value={mm} disabled={m < monthOf(p.min) || m > monthOf(p.max)}>
                  {+mm}月
                </option>
              );
            })}
          </select>
        </strong>
        <button className="icon-btn sm flip" disabled={!canNext} onClick={() => move(1)} aria-label="次の月">
          <ChevronIcon />
        </button>
        {/* Beside the month it moves, not down with 決定. */}
        <Button kind="quiet" size="sm" disabled={month === monthOf(thisMonth)} onClick={() => setMonth(monthOf(thisMonth))}>
          今月
        </Button>
      </header>

      <div ref={swipe.ref} style={swipe.style} className="calendar-grid" {...press}>
        {WEEKDAYS.map((w, i) => (
          <span key={w} className={i === 0 ? "cal-wd holiday" : i === 6 ? "cal-wd saturday" : "cal-wd"}>
            {w}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={"pad" + i} />
        ))}
        {days.map((d) => {
          const enabled = d >= p.min && d <= p.max;
          const day = enabled ? p.store?.getDay(p.station, d) : null;
          const row = day?.state === "ready" ? day.row : null;
          const max = typeof row?.max === "number" && Number.isFinite(row.max) ? roundJma(row.max as number, 0) : null;
          // 資料不足（気象庁の表の「]」）：値は出し、気象庁の表と同じ「]」を添える（DS-10、ui-9）。
          const ins = isInsufficient(row, "max");
          const forecast = d >= p.today;
          // Each cell says which of four it is: a value, still loading, failed, or no data that day.
          const status = !enabled ? "outside" : !day || day.state === "empty" ? "loading" : day.state === "error" ? "failed" : max == null ? "none" : "ready";
          const cls = [
            "cal-day",
            `tone-${dayTone(d)}`,
            d === value ? "current" : "",
            d === cand?.date ? "candidate" : "",
            d === other ? "other" : "",
            d === p.today ? "today" : "",
            forecast && enabled ? "forecast" : "",
            `is-${status}`,
          ].join(" ");
          const spoken =
            status === "outside" ? (d > p.max ? "予報の範囲外" : "選べません") : status === "loading" ? "読み込み中" : status === "failed" ? "取得できませんでした" : status === "none" ? "データなし" : `最高${max}℃${ins ? ` ${INSUFFICIENT.label}` : ""}`;
          return (
            <button
              key={d}
              className={cls}
              disabled={!enabled}
              title={holidayName(d) || undefined}
              onClick={() => tap(d)}
              aria-label={`${dateLabel(d)}${holidayName(d) ? ` ${holidayName(d)}` : ""}${d === p.today ? " 今日" : ""}${forecast && enabled ? " 予報" : ""} ${spoken}${confidenceOfRow(row) === "C" ? " 信頼度C" : ""}${stormOfRow(row) ? ` ${STORM[stormOfRow(row)!].label}` : ""}${d === other ? (p.side === "target" ? " 比較日" : " 対象日") : ""}${articles.days.has(d) ? ` ${LOOKBACK_WORDS.calSpoken}` : ""}${d === value ? " 選択中" : ""}`}
              aria-pressed={d === cand?.date}
            >
              <span className="cal-n">{+d.slice(8)}</span>
              <span className="cal-icon" aria-hidden {...(row ? summaryAttr(d, p.side === "target" ? p.partnerOf(d) : p.target) : {})}>
                {row ? <DayWeatherIcon row={row} station={p.station} /> : status === "loading" ? <i className="cal-skel" /> : null}
                {row && <TyphoonTag date={d} />}
              </span>
              <span className="cal-max" aria-hidden>
                {status === "loading" ? <i className="cal-skel short" /> : status === "failed" || status === "none" ? <span className="cal-none">—</span> : (max ?? "")}
                {ins && max != null ? <i className="cal-c cal-ins">]</i> : null}
                {confidenceOfRow(row) === "C" ? <i className="cal-c">C</i> : null}
              </span>
              {d === other && <span className="cal-other">{p.side === "target" ? "比較" : "対象"}</span>}
              {articles.days.has(d) && <i className="cal-article" aria-hidden />}
            </button>
          );
        })}
      </div>

      {(() => {
        // Say why cells are blank, once, under the month.
        const ds = days.filter((d) => d >= p.min && d <= p.max);
        const failed = ds.some((d) => p.store?.getDay(p.station, d).state === "error");
        const beyond = days.some((d) => d > p.max);
        const ins = ds.some((d) => isInsufficient(p.store?.getDay(p.station, d).row, "max"));
        const marked = articles.days.size > 0;
        if (!failed && !beyond && !ins && !marked && !articles.failed) return null;
        return (
          <p className="cal-note" role="status">
            {marked && (
              <span className="cal-article-key">
                <i className="cal-article" aria-hidden />
                {LOOKBACK_WORDS.calNote}
              </span>
            )}
            {articles.failed && <span>{LOOKBACK_WORDS.calFailed}</span>}
            {beyond && <span>{dateLabel(addDays(p.max, 1))}以降は予報がありません（{FORECAST_DAYS + 1}日先まで）。</span>}
            {ins && <span>「]」は{INSUFFICIENT.label}（気象庁の表の印）。値は出しますが、月の概要などの計算には入れません。</span>}
            {failed && (
              <span>
                取れなかった日があります（—）。
                <Button size="sm" onClick={() => p.store?.retryAll()}>
                  再試行
                </Button>
              </span>
            )}
          </p>
        );
      })()}

      {p.onMonthReview && month <= monthOf(p.today) && (
        <p className="cal-review-line">
          {p.onYearReview && (
            <button className="cs-date-btn cal-month-review" onClick={() => p.onYearReview!(month.slice(0, 4))}>
              {+month.slice(0, 4)}年の概要
            </button>
          )}
          <button className="cs-date-btn cal-month-review" onClick={() => p.onMonthReview!(month)}>
            {+month.slice(0, 4)}年{+month.slice(5)}月の概要
          </button>
        </p>
      )}

      {/* The one next step here: 決定, across the width once a day is picked (比較 only: 1日 moves on the tap). */}
      {!(p.single && p.side === "target") && (
        <footer className="calendar-foot">
          <Button kind="primary" block onClick={() => confirm(cand)} disabled={!cand}>
            決定
          </Button>
        </footer>
      )}
      <p className="hint cal-hint">{p.single && p.side === "target" ? "日をタップすると、その日に移ります。" : "日をタップすると上の組み合わせが変わります。もう一度タップするか［決定］で決まります。"}</p>
    </>
  );
}

export function CalendarModal(props: Props) {
  return (
    <ModalSheet title={props.single ? "日を選ぶ" : props.side === "target" ? "対象日を選ぶ" : "比較日を選ぶ"} onClose={props.onClose} className="calendar" size="fit">
      <Body {...props} />
    </ModalSheet>
  );
}
