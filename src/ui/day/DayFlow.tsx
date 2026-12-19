// 1 日の流れ（12/19 渡辺さん「一日全体の流れが分かるグラフはありませんか？」→ 見本 B）：気温は目盛りつきの線（何度かを読む）、
// 雨・日照・風・湿度は同じ時刻にそろえた帯（いつかを読む）。図の辞書（4.1a）：折れ線＝時間の流れ、ヒートマップ＝いつ・どこに集まるか。
// 値は時間ごとの行をそのまま（hourSeries）。帯の濃さは見せ方の刻み（0〜上の端を 5 等分、scale.ts stepOf）で、気象の判定ではない：
// 上の端は図の下に書く。雨の上の端 5mm は日の小さなグラフ（MiniDayChart）と同じ頭打ち、風は強風の線（shared/storm.ts）。
import { DEFAULT_FEEL } from "../../../shared/feel";
import { STORM } from "../../../shared/storm";
import type { WeatherStore } from "../../data/store";
import { hourSeries, type HourPoint } from "../../dayDetail";
import { UNIT } from "../../design/format";
import { DATA } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { FlowFigure, HeatGrid } from "../figures/figures";
import { niceScale, stepOf } from "../figures/scale";
import { axisOf } from "../todayAnswer/tiles";

/** 帯の項目と、いちばん濃い段にあたる量（見せ方の上の端）。 */
const BANDS = [
  { id: "rain", name: "雨", color: DATA.rain, top: 5, unit: UNIT.rain },
  { id: "sun", name: "日照", color: DATA.sun, top: 1, unit: UNIT.hours },
  { id: "wind", name: "風", color: DATA.wind, top: STORM.strong.mean, unit: UNIT.wind },
  { id: "humidity", name: "湿度", color: DATA.humidity, top: 100, unit: UNIT.percent },
] as const;
const COLS = [0, 6, 12, 18].map((h) => ({ at: h, text: `${h + 1}時` }));

export function DayFlow({ store, station, date }: { store: WeatherStore | null; station: string; date: string }) {
  const hv = store?.getHours(station, date);
  const rows = hv?.state === "ready" && hv.rows.length ? hv.rows : null;
  if (!rows) return null;
  const series = (id: "temp" | (typeof BANDS)[number]["id"]): HourPoint[] => hourSeries(rows, id, DEFAULT_FEEL);
  const temp = series("temp");
  const span = axisOf(temp.map((p) => p.v), 1);
  const rule = span ? niceScale(span.lo, span.hi, 4, 2) : null;
  const fcFrom = temp.findIndex((p) => p.forecast && p.v != null);
  const nowAt = fcFrom > 0 ? temp.findLastIndex((p) => !p.forecast && p.v != null) : -1;
  return (
    <FactCard
      wide
      tone={DATA.hot}
      label="1 日の流れ"
      answer={null}
      figure={
        <div className="day-flow">
          {rule && (
            <div className="day-flow-line">
              <FlowFigure size="l" color={DATA.hot} scale={rule.scale} ticks={rule.ticks} points={temp.map((p) => p.v)} now={nowAt >= 0 ? nowAt : null} forecastFrom={fcFrom >= 0 ? fcFrom : null} label="1時間ごとの気温" />
            </div>
          )}
          {BANDS.map((b, i) => (
            <HeatGrid key={b.id} size="m" color={b.color} rows={[{ label: b.name, cells: series(b.id).map((p) => stepOf(p.v, b.top)) }]} cols={i === BANDS.length - 1 ? COLS : []} label={`1時間ごとの${b.name}（濃いほど多い・強い。いちばん濃い段は ${b.top}${b.unit} 以上）`} />
          ))}
        </div>
      }
      basis={`線＝気温（${UNIT.temp}）　帯＝濃いほど多い・強い`}
      note={fcFrom >= 0 ? "網かけ＝予報" : undefined}
    >
      <div className="fact-basis day-flow-tops">
        <span>いちばん濃い段：{BANDS.map((b) => `${b.name} ${b.top}${b.unit}`).join("・")} 以上</span>
      </div>
    </FactCard>
  );
}
