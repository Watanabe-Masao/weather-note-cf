// 並べるの項目の面（1/1 20:48 渡辺さん「動線設計をみなおせますか？」）：切り替えなしの 1 枚。
// 上で並べた日を全部見渡し（一日の値の棒と、時刻ごとの濃淡）、列を選ぶと、その下に選んだ日の値と、選んだ日・対象日の前後の日が並ぶ。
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
  const name = target === today ? "今日" : `${+target.slice(5, 7)}/${+target.slice(8)}`;
  // 対象日の値が今日ここまでの観測か、予報か（言い方はほかの比べと同じ。src/dayDiff.ts の dayScope）。
  const rowOf = (d: string) => store?.getDay(station, d).row;
  const rest = restTempFor(store, station, target, today);
  const scopeOf = (r: PeriodRow) => dayScope(rowOf(target), station, r.key, { a: r.at(target).v, b: r.at(chosen).v, digits: r.digits, day: target, today, rest });
  const against = (r: PeriodRow) => name + (scopeOf(r).target === "soFar" ? "ここまで" : rowOf(target)?.type === "forecast" ? "の見込み" : "");
  const note = chosen !== target && boardNote(main.flatMap((r) => (isSoFarItem(r.key) ? [{ item: r.key, scope: scopeOf(r) }] : [])));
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
      <LinePlaces title={lineTitle(target, lineup, line.state.mode, dateLabel)} size={<LineSize line={line} />} rows={places} {...lineWait(store, station, days, !!metric.needsHours)} missing={days.length - Math.max(0, ...places.map((r) => r.others.length))} />
      <LineHeat store={store} station={station} target={target} line={line} metric={metric} chosen={chosen} hour={hour} main={main}
        onChoose={(d, h) => { if (h) setHour(h); if (d && d !== chosen) choose(d); }}
        readout={(hourText) => (
          <section className="lf-day" aria-live="polite">
            <div className="lf-head">
              <IconButton size="sm" label="1つ前の列" disabled={!prev} onClick={() => prev && choose(prev)}><ChevronIcon /></IconButton>
              <b>{dateLabel(chosen, { year: true })}{rowOf(chosen)?.type === "forecast" && <small>予報</small>}</b>
              <IconButton size="sm" label="1つ次の列" disabled={!next} onClick={() => next && choose(next)}><ChevronIcon dir="right" /></IconButton>
              {onOpenHours && <Button size="sm" onClick={() => onOpenHours(chosen)}>時間帯 ›</Button>}
            </div>
            <dl>
              {main.map((r) => {
                const { v: a, insufficient } = r.at(chosen), { v: b, insufficient: unsure } = r.at(target), apart = changeIn(r.field, target, [chosen]);
                return (
                  <div key={r.key}>
                    <dt>{r.label}</dt>
                    <dd style={{ color: r.color }}>{a == null ? NO_VALUE : withInsufficientMark(formatNumber(a, r.digits), insufficient)}<small>{r.unit}</small></dd>
                    <dd className="lf-diff">{chosen === target || a == null ? "" : b == null ? `${name}の値は${target === today ? "まだ出ていない" : "ない"}` : insufficient || unsure ? "資料不足で、差は出せない" : apart ? "測り方が違い、比べられない" : <>{against(r)}との差 <b>{signedDiffText(signedDiff(a, b, r.digits))}</b></>}</dd>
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
