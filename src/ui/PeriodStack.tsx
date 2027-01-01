// 並べるの、まとめと項目ごとの期間の図（1/1 渡辺さん「ここにこういう系統の図が欲しい」）：並べた日の前後を、1 年（1 週）を 1 枚の札にして縦に重ねる。
// 札は全部 1 つの横のスクロールの中にあるので、横へ送ると、どの札も同じ日どうしがそろったまま動く。縦の帯が並べた日。
import { type ReactNode, useContext, useLayoutEffect, useRef, useState } from "react";
import { addDays, FIRST_DAY } from "../../shared/dates";
import { dayTone, weekdayOf } from "../../shared/holidays";
import { formatNumber, NO_VALUE } from "../../shared/numbers";
import type { WeatherStore } from "../data/store";
import type { Lineup, Slot } from "../lineup";
import { diffDays, matchDate } from "../compare";
import { DayWeatherIcon } from "./WeatherIcon";
import { Button, Glyph } from "./kit";
import type { ChartMetric } from "../chartMetrics";
import { AIR_FIRST, useAirDays } from "../data/air";
import { changeIn } from "../lineupRead";
import type { LinePaneState } from "./chart/LineSize";
import { periodHours, periodItem, type PeriodRow } from "./chart/periodRows";
import { FeelContext } from "./FeelBar";
import { lineWait, useLineDays } from "./chart/useLineDays";
import { CalendarModal } from "./lazyScreens";

/** 並べた日の前後に見せる日数。 */
export const PERIODS = [3, 7, 15] as const;
/** 「さらに」で足す札の数。 */
const MORE = 3;
/** 年の替わり目（1/1）の左に区切りの線を引く。 */
const edge = (d: string) => (d.endsWith("-01-01") ? " ps-ny" : "");
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;

export function PeriodStack({ store, station, today, last, lineup, target, state: { span, count, added }, onState, control, metric, first }: {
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
  /** 項目（無ければまとめ）。 */
  metric?: ChartMetric;
  /** いちばん上の札にする日（項目の面で選んだ日。src/ui/chart/LineFlow.tsx）。 */
  first?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [adding, setAdding] = useState(false);
  // 上が対象日、下へ行くほど離れた日。足した日はその下。
  const away = (s: Slot) => Math.abs(diffDays(target, s.date ?? `${s.year}-02-28`));
  const line = [...lineup.slots].sort((a, b) => away(a) - away(b));
  const own = [...new Set(first ? [first, target] : [target])];
  const others = line.filter((s) => !s.date || !own.includes(s.date));
  const cards: { id: string; date: string | null; year: number; own?: boolean }[] = [...own.map((d) => ({ id: d, date: d, year: +d.slice(0, 4) })), ...others.slice(0, Math.max(0, count - own.length)), ...added.map((d) => ({ id: `+${d}`, date: d, year: +d.slice(0, 4), own: true }))];
  const offsets = Array.from({ length: 2 * span + 1 }, (_, i) => i - span);
  // 開いたとき・日数を替えたときは、並べた日を真ん中に置く。
  useLayoutEffect(() => {
    const el = box.current, mid = el?.querySelector<HTMLElement>(".ps-at");
    if (!el || !mid) return;
    const names = el.querySelector<HTMLElement>(".ps-name")!.offsetWidth;
    el.scrollLeft = mid.offsetLeft - names - (el.clientWidth - names - mid.offsetWidth) / 2;
  }, [span, target]);
  const days = cards.flatMap((c) => (c.date ? offsets.map((n) => addDays(c.date!, n)).filter((d) => d <= last) : []));
  const hours = periodHours(metric), isAir = metric?.id === "visibility";
  useLineDays(store, station, days, hours, "line-period");
  const feel = useContext(FeelContext), air = useAirDays(station, isAir ? days : []);
  const { failed } = lineWait(store, station, days, hours);
  const item = periodItem({ store, station, feel, metric, air });
  const rows = item.rows.filter((r) => !r.onlyWhenAny || days.some((d) => (r.at(d).v ?? 0) > 0));
  // 主な値（最高・最低・棒の値）は太く、添える値（平均・寒暖差など）は細く（docs/design-system.md 4.13）。
  const main = (r: PeriodRow) => r.bar || r.key === "max" || r.key === "min" || r === item.range?.top || r === item.range?.bottom;
  const cell = (date: string, r: PeriodRow) => {
    const { v, loading, insufficient } = r.at(date);
    if (date <= last && loading) return <span className="skeleton" />;
    return v == null ? NO_VALUE : formatNumber(v, r.digits) + (insufficient ? "]" : "");
  };
  // 棒の目盛りは、重ねた札の全部で同じにする（札どうしで高さを見比べられる）。
  const axis = (hi: PeriodRow, lo: PeriodRow | null): [number, number] => {
    const of = (r: PeriodRow) => days.flatMap((d) => r.at(d).v ?? []);
    return [lo ? Math.floor(Math.min(...of(lo))) : 0, hi.top ?? Math.ceil(Math.max(lo ? -Infinity : 1, ...of(hi)))];
  };
  /** 棒の 1 段。lo があれば最高から最低まで、無ければ 0 から。 */
  const bars = (date: string, hi: PeriodRow, lo: PeriodRow | null) => {
    const [from, to] = axis(hi, lo), ok = Number.isFinite(from) && Number.isFinite(to) && to > from;
    const y = (v: number) => `${(100 * (v - from)) / (to - from)}%`;
    return [
      <span key={`${hi.key}-axis`} className="ps-name ps-axis" aria-hidden>{ok && <><small>{to}</small><small>{from}</small></>}</span>,
      ...offsets.map((n) => {
        const d = addDays(date, n), a = hi.at(d).v, b = lo ? lo.at(d).v : 0;
        const forecast = d <= last && store?.getDay(station, d).row?.type === "forecast";
        return (
          <span key={`${hi.key}-bar${n}`} className={`ps-bar${forecast ? " forecast" : ""}${n ? "" : " ps-at"}${edge(d)}`} aria-hidden>
            {ok && a != null && b != null && (lo || a > 0) && <i className={lo ? "range" : ""} style={{ bottom: y(b), top: `calc(100% - ${y(a)})`, background: lo ? `linear-gradient(${hi.color}, ${lo.color})` : hi.color }} />}
          </span>
        );
      }),
    ];
  };
  // 測り方の変わり目をまたぐ札：大きさを比べられないことを言う（src/lineupRead.ts の changeIn と同じ台帳）。
  const changed = new Map<string, string>();
  for (const r of rows) {
    const c = changeIn(r.field, target, days);
    if (c) changed.set(r.name, c);
  }
  return (
    <section className={`period-stack${metric ? " item" : ""}${rows.some((r) => r.unit === "hPa") ? " wide" : ""}`}>
      <div className="lp-head">
        <b className="ro-title">{first && first !== target ? `選んだ日と${target === today ? "今日" : "対象日"}の、前後${span}日` : `並べた日の前後${span}日`}</b>
        {control}
      </div>
      <div className="ps-scroll" ref={box}>
        {cards.map((c) => {
          if (!c.date) return <div key={c.id} className="ps-card"><p className="ps-title"><b>{c.year}年</b>同じ日付がありません</p></div>;
          const from = addDays(c.date, -span), to = addDays(c.date, span);
          return (
            <div key={c.id} className="ps-card">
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
                {item.range && bars(c.date, item.range.top, item.range.bottom)}
                {rows.map((r) => [
                  ...(r.bar ? bars(c.date!, r, null) : []),
                  <span key={r.key} className="ps-name">{r.label}<small>{r.unit}</small></span>,
                  ...offsets.map((n) => <span key={`${r.key}${n}`} className={`ps-num${main(r) ? " main" : ""}${n ? "" : " ps-at"}${edge(addDays(c.date!, n))}`} style={{ color: r.color }}>{cell(addDays(c.date!, n), r)}</span>),
                ])}
              </div>
            </div>
          );
        })}
      </div>
      <div className="ps-more">
        {others.length > count - own.length && <Button size="sm" onClick={() => onState({ count: count + MORE })}>さらに{Math.min(MORE, others.length - count + own.length)}つ重ねる</Button>}
        <Button size="sm" onClick={() => setAdding(true)}><Glyph name="plus" /> 日付を足す</Button>
      </div>
      <p className="chart-note">横へ送ると、どの札も一緒に動きます。{(item.range || rows.some((r) => r.bar)) && "棒の目盛りは、どの札も同じです。"}</p>
      {[...changed].map(([name, d]) => <p key={name} className="chart-note">{name}は{+d.slice(0, 4)}年{+d.slice(5, 7)}月に測り方が変わりました。それより前の札とは、大きさを比べられません。</p>)}
      {isAir && <p className="chart-note">PM2.5・黄砂（CAMS）は{AIR_FIRST.slice(0, 4)}年からの値です。先の日は予測です。</p>}
      {failed > 0 && <p className="chart-note">{failed}日は読み込めませんでした。</p>}
      {adding && (
        <CalendarModal side="compare" target={target} compare={lineup.look} mode="custom" min={FIRST_DAY} max={last} store={store} station={station} today={today}
          partnerOf={() => null} onTarget={() => {}} onCompare={(d) => onState({ added: [...new Set([...added, d])] })}
          onPreset={(m) => { const d = matchDate(target, m); if (d) onState({ added: [...new Set([...added, d])] }); }} onClose={() => setAdding(false)} />
      )}
    </section>
  );
}
