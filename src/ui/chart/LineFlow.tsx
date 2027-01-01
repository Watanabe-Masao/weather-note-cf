// 並べるの項目の面（1/1 20:48 渡辺さん「動線設計をみなおせますか？」）：切り替えなしの 1 枚。
// 上で並べた日を全部見渡し（一日の値の棒と、時刻ごとの濃淡）、列を選ぶと、図の上の欄に選んだ日の値、図の下に選んだ日・対象日の前後の日が並ぶ。
// 選んだ日は、上の表の真ん中の日（lineup.look）と同じ 1 つ。
import { useContext, useState } from "react";
import { jstToday } from "../../../shared/dates";
import { formatNumber, NO_VALUE } from "../../../shared/numbers";
import { type ChartMetric, graphSeries } from "../../chartMetrics";
import { withInsufficientMark } from "../../compareBoardRead";
import type { WeatherStore } from "../../data/store";
import { boardNote, dayScope, isSoFarItem } from "../../dayDiff";
import { dateLabel } from "../../design/format";
import { lookAt, stepLine } from "../../lineup";
import { changeIn, lineTitle, othersOf } from "../../lineupRead";
import { signedDiff } from "../../shownDiff";
import { signedDiffText } from "../DiffText";
import { FeelContext } from "../FeelBar";
import { SaidText } from "../SaidText";
import { Button, IconButton } from "../kit";
import { ChevronIcon } from "../icons";
import { PERIODS, PeriodStack } from "../PeriodStack";
import { restTempFor } from "../restTemp";
import { LineHeat } from "./LineHeat";
import { LinePlaces } from "./LinePlaces";
import { type LineProp, LineSize, paneOf } from "./LineSize";
import { periodItem, type PeriodRow } from "./periodRows";
import { placeRows } from "./placeRows";
import { lineWait, useLineDays } from "./useLineDays";

export function LineFlow({ store, station, target, line, metric, onOpenHours }: { store: WeatherStore | null; station: string; target: string; line: LineProp; metric: ChartMetric; onOpenHours?: (date: string) => void }) {
  const feel = useContext(FeelContext), pane = paneOf(line), today = jstToday();
  const [hour, setHour] = useState<number | null>(12);
  const { lineup } = line, chosen = lineup.look ?? target;
  const choose = (date: string) => line.onLine("line", lookAt({ target, line: line.state }, date, line.last).line);
  const item = periodItem({ store, station, feel, metric });
  const main = item.range ? [item.range.top, item.range.bottom] : item.rows.filter((r) => r.bar);
  // 日付で呼ぶと、毎年の同じ日付の並びでは、選んだ日と同じ月日になって取り違える。日付は読み取りの欄の題にある。
  const name = target === today ? "今日" : "対象日";
  // 今日の値は、今日が対象日でも選んだ日でも、今日ここまでの観測か予報かを言う（言い方はほかの比べと同じ。src/dayDiff.ts の dayScope）。
  const rowOf = (d: string) => store?.getDay(station, d).row;
  const rest = restTempFor(store, station, today, today);
  const scopeOf = (r: PeriodRow, d: string, other: string) => dayScope(rowOf(d), station, r.key, { a: r.at(d).v, b: r.at(other).v, digits: r.digits, day: d, today, rest: d === today ? rest : null });
  const soFar = (r: PeriodRow, d: string, other: string) => scopeOf(r, d, other).target === "soFar";
  const against = (r: PeriodRow) => name + (soFar(r, target, chosen) ? "ここまで" : rowOf(target)?.type === "forecast" ? "の見込み" : "");
  const [now, than] = chosen === today ? [chosen, target] : [target, chosen];
  const note = chosen !== target && now === today && boardNote(main.flatMap((r) => (isSoFarItem(r.key) ? [{ item: r.key, scope: scopeOf(r, now, than) }] : [])));
  const kind = main.length > 0 && main.every((r) => soFar(r, chosen, target)) ? "ここまで" : rowOf(chosen)?.type === "forecast" ? "予報" : "";
  // 日照の行は日ごとの表の値なので、時間ごとの値は待たない。
  const hourly = !!metric.needsHours && metric.id !== "light";
  /** 対象日の値が無いわけ。 */
  const gone = (loading: boolean) => (loading ? `${name}を読み込み中` : lineWait(store, station, [target], hourly).failed ? `${name}は読み込めなかった` : `${name}の値は${target === today ? "まだ出ていない" : "ない"}`);
  const prev = stepLine(lineup, -1), next = stepLine(lineup, 1);
  // 読み取り：並べた日の全体の中での、対象日の位置。
  const days = othersOf(lineup, target);
  useLineDays(store, station, [target, ...days], true);
  const places = placeRows({
    store, station, target, days, feel, metric,
    keys: graphSeries(metric).filter((s) => !s.thin && !s.history && s.key !== "feel").map((s) => s.key),
    spread: item.range && { top: item.range.top.key, bottom: item.range.bottom.key, label: metric.spread ?? "1日の幅" },
  });
  return (
    <>
      <LinePlaces title={lineTitle(target, lineup, line.state.mode, dateLabel)} size={<LineSize line={line} />} rows={places} {...lineWait(store, station, days, hourly)} missing={days.length - Math.max(0, ...places.map((r) => r.others.length))} />
      <LineHeat store={store} station={station} target={target} line={line} metric={metric} chosen={chosen} hour={hour} main={main}
        onChoose={(d, h) => { if (h) setHour(h); if (d && d !== chosen) choose(d); }}
        readout={(hourText) => (
          <section className="lf-day" aria-live="polite">
            <div className="lf-head">
              <IconButton size="sm" label="1つ前の列" disabled={!prev} onClick={() => prev && choose(prev)}><ChevronIcon /></IconButton>
              <b>{dateLabel(chosen, { year: true })}{kind && <small>{kind}</small>}</b>
              <IconButton size="sm" label="1つ次の列" disabled={!next} onClick={() => next && choose(next)}><ChevronIcon dir="right" /></IconButton>
              {onOpenHours && <Button size="sm" onClick={() => onOpenHours(chosen)}>時間帯 ›</Button>}
            </div>
            <dl>
              {main.map((r) => {
                const { v: a, insufficient, loading } = r.at(chosen), { v: b, insufficient: unsure, loading: wait } = r.at(target), apart = changeIn(r.field, target, [chosen]);
                return (
                  <div key={r.key}>
                    <dt>{r.label}</dt>
                    <dd style={{ color: r.color }}>{a == null ? loading ? <span className="skeleton" /> : NO_VALUE : withInsufficientMark(formatNumber(a, r.digits), insufficient)}<small>{r.unit}</small></dd>
                    <dd className="lf-diff">{chosen === target || a == null ? "" : b == null ? gone(wait) : insufficient || unsure ? "資料不足で、差は出せない" : apart ? "測り方が違い、比べられない" : <>{against(r)}との差 <b>{signedDiffText(signedDiff(a, b, r.digits))}</b></>}</dd>
                  </div>
                );
              })}
              {hour != null && <div className="lf-hour"><dt>{hour}時</dt><dd>{hourText(chosen, hour)}</dd><dd className="lf-diff">{chosen !== target && <>{name} {hourText(target, hour)}</>}</dd></div>}
            </dl>
          </section>
        )} />
      {note && <p className="chart-note"><SaidText said={note} /></p>}
      <PeriodStack store={store} station={station} today={today} last={line.last} lineup={lineup} target={target} metric={metric} first={chosen}
        state={{ ...pane, count: pane.count - 1 }} onState={(s) => line.onPane({ ...pane, ...s, ...(s.count != null && { count: s.count + 1 }) })} control={
          <select className="chip sm mode" aria-label="前後の日数" value={pane.span} onChange={(e) => line.onPane({ ...pane, span: +e.target.value })}>
            {PERIODS.map((n) => <option key={n} value={n}>前後{n}日</option>)}
          </select>
        } />
    </>
  );
}
