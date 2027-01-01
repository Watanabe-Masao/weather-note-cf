// 並べるの「まとめ」の期間の図（1/1 渡辺さん「ここにこういう系統の図が欲しい」）：並べた日の前後を、1 年（1 週）を 1 枚の札にして縦に重ねる。
// 札は全部 1 つの横のスクロールの中にあるので、横へ送ると、どの札も同じ日どうしがそろったまま動く。縦の帯が並べた日。
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { addDays, FIRST_DAY } from "../../shared/dates";
import { dayTone, weekdayOf } from "../../shared/holidays";
import { formatNumber, NO_VALUE } from "../../shared/numbers";
import { seriesInsufficient } from "../compareBoardRead";
import type { WeatherStore } from "../data/store";
import { digitsOf } from "../design/format";
import { DATA } from "../design/tokens";
import type { Lineup, Slot } from "../lineup";
import { dayStateOf } from "../data/dayStates";
import { diffDays, matchDate } from "../compare";
import { DayWeatherIcon } from "./WeatherIcon";
import { Button, Glyph } from "./kit";
import type { LinePaneState } from "./chart/LinePane";
import { lineWait, useLineDays } from "./chart/useLineDays";
import { CalendarModal } from "./lazyScreens";

/** 並べた日の前後に見せる日数。 */
export const PERIODS = [3, 7, 15] as const;
/** 「さらに」で足す札の数。 */
const MORE = 3;
const ROWS = [
  { key: "max", label: "最高", unit: "℃", tone: "hot" },
  { key: "min", label: "最低", unit: "℃", tone: "cold" },
  { key: "rain", label: "降水", unit: "mm", tone: "rain" },
  { key: "sun", label: "日照", unit: "h", tone: "sun" },
] as const;
/** 年の替わり目（1/1）の左に区切りの線を引く。 */
const edge = (d: string) => (d.endsWith("-01-01") ? " ps-ny" : "");
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;

export function PeriodStack({ store, station, today, last, lineup, target, state: { span, count, added }, onState, control }: {
  store: WeatherStore | null;
  station: string;
  today: string;
  /** 予報のある最後の日。 */
  last: string;
  lineup: Lineup;
  target: string;
  state: LinePaneState;
  onState: (s: Partial<LinePaneState>) => void;
  control: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [adding, setAdding] = useState(false);
  // 上が対象日、下へ行くほど離れた日。足した日はその下。
  const away = (s: Slot) => Math.abs(diffDays(target, s.date ?? `${s.year}-02-28`));
  const line = [...lineup.slots].sort((a, b) => away(a) - away(b));
  const others = line.filter((s) => s.date !== target);
  const cards: { id: string; date: string | null; year: number; own?: boolean }[] = [{ id: target, date: target, year: +target.slice(0, 4) }, ...others.slice(0, count - 1), ...added.map((d) => ({ id: `+${d}`, date: d, year: +d.slice(0, 4), own: true }))];
  const offsets = Array.from({ length: 2 * span + 1 }, (_, i) => i - span);
  // 開いたとき・日数を替えたときは、並べた日を真ん中に置く。
  useLayoutEffect(() => {
    const el = box.current, mid = el?.querySelector<HTMLElement>(".ps-at");
    if (!el || !mid) return;
    const names = el.querySelector<HTMLElement>(".ps-name")!.offsetWidth;
    el.scrollLeft = mid.offsetLeft - names - (el.clientWidth - names - mid.offsetWidth) / 2;
  }, [span, target]);
  const days = cards.flatMap((c) => (c.date ? offsets.map((n) => addDays(c.date!, n)).filter((d) => d <= last) : []));
  useLineDays(store, station, days);
  const { failed } = lineWait(store, station, days);
  const cell = (date: string, key: string, unit: string) => {
    const day = store?.getDay(station, date), row = day?.row as Record<string, unknown> | null | undefined, v = row?.[key];
    if (date <= last && dayStateOf(store, station, date) === "loading") return <span className="skeleton" />;
    return typeof v === "number" ? formatNumber(v, digitsOf(unit)) + (seriesInsufficient(day?.row, key) ? "]" : "") : NO_VALUE;
  };
  return (
    <section className="period-stack">
      <div className="lp-head">
        <b className="ro-title">並べた日の前後{span}日</b>
        {control}
      </div>
      <div className="ps-scroll" ref={box}>
        {cards.map((c) => {
          if (!c.date) return <div key={c.id} className="ps-card"><p className="ps-title"><b>{c.year}年</b>同じ日付がありません</p></div>;
          const from = addDays(c.date, -span), to = addDays(c.date, span);
          return (
            <div key={c.id} className={c.date === target ? "ps-card on" : "ps-card"}>
              <p className="ps-title">
                <b>{from.slice(0, 4)}年 {md(from)}〜{from.slice(0, 4) === to.slice(0, 4) ? "" : `${to.slice(0, 4)}年 `}{md(to)}</b>
                {c.date === today && <small>今日を含む</small>}
                {c.own && <Button size="sm" kind="quiet" onClick={() => onState({ added: added.filter((d) => d !== c.date) })}>外す</Button>}
              </p>
              <div className="ps-grid" style={{ gridTemplateColumns: `var(--ps-name) repeat(${offsets.length}, var(--ps-col))` }}>
                <span className="ps-name">日付</span>
                {offsets.map((n) => {
                  const d = addDays(c.date!, n);
                  return <span key={n} className={`ps-date tone-${dayTone(d)}${n ? "" : " ps-at"}${edge(d)}`}>{md(d)}<small className={d === today ? "on" : ""}>{weekdayOf(d)}</small></span>;
                })}
                <span className="ps-name">天気</span>
                {offsets.map((n) => {
                  const d = addDays(c.date!, n), row = d <= last ? store?.getDay(station, d).row : null;
                  return <span key={n} className={`ps-icon${n ? "" : " ps-at"}${edge(d)}`}>{row ? <DayWeatherIcon row={row} station={station} /> : NO_VALUE}{row?.type === "forecast" && <small>予報</small>}</span>;
                })}
                {ROWS.map((r) => [
                  <span key={r.key} className="ps-name">{r.label}<small>{r.unit}</small></span>,
                  ...offsets.map((n) => <span key={`${r.key}${n}`} className={`ps-num${n ? "" : " ps-at"}${edge(addDays(c.date!, n))}`} style={{ color: DATA[r.tone] }}>{cell(addDays(c.date!, n), r.key, r.unit)}</span>),
                ])}
              </div>
            </div>
          );
        })}
      </div>
      <div className="ps-more">
        {others.length > count - 1 && <Button size="sm" onClick={() => onState({ count: count + MORE })}>さらに{Math.min(MORE, others.length - count + 1)}つ重ねる</Button>}
        <Button size="sm" onClick={() => setAdding(true)}><Glyph name="plus" /> 日付を足す</Button>
      </div>
      <p className="chart-note">横へ送ると、どの札も一緒に動きます。</p>
      {failed > 0 && <p className="chart-note">{failed}日は読み込めませんでした。</p>}
      {adding && (
        <CalendarModal side="compare" target={target} compare={lineup.look} mode="custom" min={FIRST_DAY} max={last} store={store} station={station} today={today}
          partnerOf={() => null} onTarget={() => {}} onCompare={(d) => onState({ added: [...new Set([...added, d])] })}
          onPreset={(m) => { const d = matchDate(target, m); if (d) onState({ added: [...new Set([...added, d])] }); }} onClose={() => setAdding(false)} />
      )}
    </section>
  );
}
