// 並べるの「時刻ごと」（1/1 20:02 渡辺さん「縦軸を時間にして、ヒートマップ形式」）：横に並べた日、縦に 1 日の時刻、色の濃さで値。
// 形はヒートマップの基本部品（HeatGrid）。1 時間の値は時間帯のグラフと同じ hourSeries、数は図の上の欄（LineFlow.tsx の readout）で言う。
import { type ReactNode, useContext, useLayoutEffect, useRef, useState } from "react";
import { noValueName } from "../../../shared/availability";
import { jstToday } from "../../../shared/dates";
import { DEFAULT_LAT_LON, nightHour, radiationNightHour, stationLatLon } from "../../../shared/sunTimes";
import type { ChartMetric } from "../../chartMetrics";
import { dayStateOf, hoursStateOf } from "../../data/dayStates";
import type { WeatherStore } from "../../data/store";
import { type DetailMetricId, detailMetric, formatDetail, type HourPoint, hourSeries } from "../../dayDetail";
import { FIGURE } from "../../design/figure";
import { hourValueWhy } from "../../hourCompareRead";
import { heatColumns, heatHours, heatLevel, heatScale } from "../../lineHeat";
import { changeIn } from "../../lineupRead";
import { FeelContext } from "../FeelBar";
import { HeatBars, HeatGrid, HeatLegend } from "../figures/heat";
import { HOUR_TONE } from "../hours/hourLook";
import { tickWidth } from "../figures/figures";
import { COLORS } from "./ChartMarks";
import type { LineProp } from "./LineSize";
import type { PeriodRow } from "./periodRows";

/** 項目の、1 時間ごとの値。 */
const HOUR_OF: Record<ChartMetric["id"], DetailMetricId> = { temp: "temp", rain: "rain", radiation: "radiation", light: "sun", humidity: "humidity", visibility: "visibility", wind: "wind", pressure: "pressure" };
/** 1 列のいちばん狭い幅と、行の字の幅（px）。これより多い日は横へ送る。 */
const COL_MIN = 10;
const ROW_TEXT = FIGURE.cell.label;
/** 上の棒の段の高さ。 */
const BAR_H = 56;

export function LineHeat({ store, station, target, line, metric, chosen, hour, main, onChoose, readout }: { store: WeatherStore | null; station: string; target: string; line: LineProp; metric: ChartMetric; /** 選んだ日と、選んだ時刻。 */ chosen: string; hour: number | null; /** 上の棒にする行（2 つなら最高と最低）。 */ main: PeriodRow[]; onChoose: (date: string | null, hour: number | null) => void; /** 選んだ日の欄（図のすぐ上）。 */ readout: (hourText: (date: string, hour: number) => string) => ReactNode }) {
  const feel = useContext(FeelContext);
  const box = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(0);
  const { slots } = line.lineup, n = slots.length;
  const today = jstToday(), mine = slots.findIndex((s) => s.date === target);
  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setWide(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // 横へ送るほど日が多いときは、対象日の列が見える所から（並びに無ければ、いちばん新しい日から）。
  useLayoutEffect(() => {
    const el = box.current!;
    el.scrollLeft = mine < 0 ? el.scrollWidth : ROW_TEXT + ((el.scrollWidth - ROW_TEXT) * (mine + 0.5)) / n - el.clientWidth / 2;
  }, [n, mine, wide]);
  const m = detailMetric(HOUR_OF[metric.id]), color = COLORS[HOUR_TONE[m.id]];
  const daylight = m.id === "radiation" || m.id === "sun";
  const at = stationLatLon(station) ?? DEFAULT_LAT_LON;
  const night = (d: string, h: number) => daylight && (m.id === "sun" ? nightHour : radiationNightHour)(d, h, at);
  const stateOf = (d: string) => { const day = dayStateOf(store, station, d); return day === "ready" ? hoursStateOf(store, station, d) : day; };
  const read = (d: string) => hourSeries(store?.getHours(station, d).rows ?? [], m.id, feel, station);
  const days: (HourPoint[] | null)[] = slots.map((s) => (s.date ? read(s.date) : null));
  const all = days.map((d) => d?.map((p) => p.v) ?? null);
  const scale = heatScale(all.flatMap((d) => d ?? []), m.floor != null, m.ceiling);
  const hours = heatHours(all, daylight);
  const rowH = hours.length <= 14 ? FIGURE.cell.tall : FIGURE.cell.row.l;
  const say = (v: number) => formatDetail(v, m) + (m.unit === "h" ? "" : m.unit);
  /** ますの値の言い方：値が無いときは、そのわけ。 */
  const tell = (d: string, h: number, p: HourPoint | undefined): string => {
    if (p?.v != null) return say(p.v) + (p.forecast ? "（予報）" : p.lent ? "（予報の値）" : "");
    if (stateOf(d) === "loading") return "読み込み中";
    if (night(d, h)) return "日の出ていない時刻";
    const hv = store?.getHours(station, d);
    const why = hourValueWhy({ rows: hv?.state === "ready" ? hv.rows : [], hour: h, id: m.id, date: d, today, station, dayState: store?.getDay(station, d).state ?? "empty", hoursState: hv?.state });
    return why ? `値なし（${noValueName(why)}）` : "値なし";
  };
  const text = heatColumns(slots, line.state.mode === "sameDate" || line.state.mode === "sameWeekday");
  const colWidth = Math.max(COL_MIN, (wide - ROW_TEXT) / n), every = Math.ceil((Math.max(...text.map((t) => tickWidth(t))) + FIGURE.tickText.gap) / colWidth);
  const dated = slots.flatMap((s) => s.date ?? []);
  const loading = dated.filter((d) => stateOf(d) === "loading").length, failed = dated.filter((d) => stateOf(d) === "failed").length;
  const changed = changeIn(m.id, target, dated);
  const name = target === today ? "今日" : "対象日";
  const at2 = slots.findIndex((s) => s.date === chosen), sel = at2 < 0 || at2 === mine ? null : at2, row = hour == null ? -1 : hours.indexOf(hour);
  const [hiRow, loRow] = main;
  const bars = slots.map((s) => { const hi = s.date ? hiRow?.at(s.date).v : null, lo = s.date && loRow ? loRow.at(s.date).v : null; return hi == null || (loRow && lo == null) ? null : { hi, lo, soft: store?.getDay(station, s.date!).row?.type === "forecast" }; });
  const marks = days.flatMap((d) => d ?? []);
  return (
    <div className="line-heat">
      {readout((d, h) => tell(d, h, read(d)[h - 1]))}
      <div className="lh-frame">
      {/* 横へ送る図でも、時刻の字は左に止める（送った先で、どの行が何時かが分からなくならない）。 */}
      {wide > 0 && <div className="lh-hours" aria-hidden="true" style={{ width: ROW_TEXT }}><span style={{ height: BAR_H }}>一日</span>{hours.map((h) => <span key={h} style={{ height: rowH }}>{h}時</span>)}</div>}
      <div ref={box} className="lh-scroll">
        <div style={{ minWidth: ROW_TEXT + n * COL_MIN }}>
          {hiRow && <HeatBars bars={bars} height={BAR_H} color={hiRow.color} lowColor={loRow?.color} line={loRow ? null : hiRow.at(target).v} mark={mine >= 0 ? mine : null} chosen={sel} onCol={(i) => onChoose(slots[i]!.date, null)} label={`${m.label}の、並べた日の一日の値`} />}
          <HeatGrid
            size="l"
            rowHeight={rowH}
            color={color}
            rows={hours.map((h) => ({
              label: `${h}時`,
              cells: slots.map((s, i) => {
                const v = days[i]?.[h - 1]?.v;
                if (v != null) return heatLevel(v, scale);
                return !s.date ? null : stateOf(s.date) === "loading" ? "pending" : stateOf(s.date) === "ready" && night(s.date, h) ? 0 : null;
              }),
            }))}
            cols={text.flatMap((t, i) => ((n - 1 - i) % every === 0 ? [{ at: i, text: t }] : []))}
            soft={(r, c) => { const p = days[c]?.[hours[r]! - 1]; return p?.v != null && (p.forecast || !!p.lent); }}
            mark={mine >= 0 ? mine : null}
            chosen={sel}
            picked={row >= 0 && at2 >= 0 ? { row, col: at2 } : null}
            onCell={(r, c) => onChoose(slots[c]!.date, hours[r]!)}
            label={`${m.label}の、並べた日と時刻の濃淡の図`}
          />
        </div>
      </div>
      </div>
      {scale && (scale.hi > scale.lo
        ? <HeatLegend color={color} zero={scale.zero ? say(0) : undefined} low={scale.zero ? "" : say(scale.lo)} high={say(scale.hi)} none="値なし" />
        : <p className="chart-note">どの時刻も{say(scale.hi)}です。</p>)}
      {(loading > 0 || failed > 0) && <p className="chart-note">{loading > 0 && `あと${loading}日を読み込み中。`}{failed > 0 && `${failed}日は読み込めませんでした。`}</p>}
      {changed && <p className="chart-note">{m.label}は{+changed.slice(0, 4)}年{+changed.slice(5, 7)}月に測り方が変わりました。それより前の列とは、濃さを比べられません。</p>}
      <p className="chart-note">{mine >= 0 ? sel == null ? `枠は${name}。` : `色つきの枠が${name}、もう1つの枠が選んだ日。` : sel != null && "枠は選んだ日。"}{marks.some((p) => p.v != null && p.forecast) ? `斜線は予報${marks.some((p) => p.lent) ? "と、予報の値で補った時刻" : ""}。` : marks.some((p) => p.lent) && "斜線は、予報の値で補った時刻。"}列を押すと、上の値と下の前後の日が、その日に替わります。</p>
    </div>
  );
}
