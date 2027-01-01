// 並べるの「時刻ごと」（1/1 20:02 渡辺さん「縦軸を時間にして、ヒートマップ形式」）：横に並べた日、縦に 1 日の時刻、色の濃さで値。
// 形はヒートマップの基本部品（HeatGrid）。1 時間の値は時間帯のグラフと同じ hourSeries、数はますを押したときの吹き出しで言う。
import { useContext, useLayoutEffect, useRef, useState } from "react";
import { jstToday } from "../../../shared/dates";
import type { ChartMetric } from "../../chartMetrics";
import { dayStateOf, hoursStateOf } from "../../data/dayStates";
import type { WeatherStore } from "../../data/store";
import { type DetailMetricId, detailMetric, formatDetail, type HourPoint, hourSeries } from "../../dayDetail";
import { FIGURE } from "../../design/figure";
import { dateLabel } from "../../design/format";
import type { Lineup } from "../../lineup";
import { heatHours, heatLevel, heatScale } from "../../lineHeat";
import { FeelContext } from "../FeelBar";
import { FloatNote } from "../figures/FloatNote";
import { HeatGrid, HeatLegend } from "../figures/heat";
import { HOUR_TONE } from "../hours/hourLook";
import { COLORS } from "./ChartMarks";

/** 項目の、1 時間ごとの値。 */
const HOUR_OF: Record<ChartMetric["id"], DetailMetricId> = { temp: "temp", rain: "rain", radiation: "radiation", light: "sun", humidity: "humidity", visibility: "visibility", wind: "wind", pressure: "pressure" };
/** 1 列のいちばん狭い幅と、列の字を置く間（px）。これより多い日は横へ送る。 */
const COL_MIN = 10;
const COL_TEXT = 34;

export function LineHeat({ store, station, target, lineup, metric }: { store: WeatherStore | null; station: string; target: string; lineup: Lineup; metric: ChartMetric }) {
  const feel = useContext(FeelContext);
  const box = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(0);
  const [pick, setPick] = useState<{ row: number; col: number; at: Element } | null>(null);
  const { slots } = lineup, n = slots.length;
  // 日が多いときは、新しい日（右の端）から見せる。
  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setWide(el.clientWidth));
    ro.observe(el);
    el.scrollLeft = el.scrollWidth;
    return () => ro.disconnect();
  }, [n]);
  const m = detailMetric(HOUR_OF[metric.id]), color = COLORS[HOUR_TONE[m.id]];
  const waiting = (d: string) => dayStateOf(store, station, d) === "loading" || hoursStateOf(store, station, d) === "loading";
  const days: (HourPoint[] | null)[] = slots.map((s) => (s.date ? hourSeries(store?.getHours(station, s.date).rows ?? [], m.id, feel, station) : null));
  const all = days.map((d) => d?.map((p) => p.v) ?? null);
  const scale = heatScale(all.flatMap((d) => d ?? []), m.floor != null, m.ceiling);
  const hours = heatHours(all, m.id === "radiation" || m.id === "sun");
  const say = (v: number | null | undefined) => formatDetail(v ?? null, m) + (v == null || m.unit === "h" ? "" : m.unit);
  const years = new Set(slots.map((s) => s.year)).size > 1;
  const colWidth = Math.max(COL_MIN, (wide - COL_TEXT) / n), every = Math.ceil(COL_TEXT / (years ? 1.3 : 1) / colWidth);
  const loading = slots.filter((s) => s.date && waiting(s.date)).length;
  const on = pick && slots[pick.col], point = pick && days[pick.col]?.[hours[pick.row]! - 1];
  const mine = slots.findIndex((s) => s.date === target), same = pick && mine >= 0 ? days[mine]?.[hours[pick.row]! - 1] : null;
  return (
    <div className="line-heat">
      <div ref={box} className="lh-scroll">
        <div style={{ minWidth: COL_TEXT + n * COL_MIN }}>
          <HeatGrid
            size="l"
            rowHeight={hours.length <= 14 ? FIGURE.cell.tall : undefined}
            color={color}
            rows={hours.map((h) => ({ label: `${h}時`, cells: slots.map((s, i) => { const p = days[i]?.[h - 1]; return p?.v != null ? heatLevel(p.v, scale) : s.date && waiting(s.date) ? "pending" : null; }) }))}
            cols={slots.flatMap((s, i) => ((n - 1 - i) % every === 0 ? [{ at: i, text: years ? `’${String(s.year).slice(2)}` : s.date ? `${+s.date.slice(5, 7)}/${+s.date.slice(8)}` : "なし" }] : []))}
            soft={(r, c) => !!days[c]?.[hours[r]! - 1]?.forecast}
            mark={mine >= 0 ? mine : null}
            picked={pick}
            onCell={(row, col, at) => setPick(pick?.row === row && pick.col === col ? null : { row, col, at })}
            label={`${m.label}の、並べた日と時刻の濃淡の図`}
          />
        </div>
      </div>
      {scale && <HeatLegend color={color} low={say(scale.lo)} high={say(scale.hi)} none="値なし" />}
      <p className="chart-note">{loading > 0 ? `あと${loading}日を読み込み中。` : ""}枠は{target === jstToday() ? "今日" : dateLabel(target)}、斜線は予報。ますを押すと、その時刻の値が出ます。</p>
      <FloatNote anchor={pick?.at ?? null} open={!!on} onClose={() => setPick(null)} title={on ? `${on.date ? dateLabel(on.date, { year: true }) : "日なし"} ${hours[pick!.row]}時` : null}>
        {say(point?.v)}{point?.forecast ? "（予報）" : ""}
        {pick && pick.col !== mine && same?.v != null && <><br />{target === jstToday() ? "今日" : dateLabel(target)}の同じ時刻は {say(same.v)}{same.forecast ? "（予報）" : ""}</>}
      </FloatNote>
    </div>
  );
}
