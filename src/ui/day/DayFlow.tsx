// 1 日の流れ（12/19 渡辺さん「一日全体の流れが分かるグラフはありませんか？」→ 帯の形は「見た目もパッとしない」→ 札で「線と色の面」）：
// 気温の線の下を色で満たし、いちばん高い時・低い時・いまに数。日照は線の下の黄の帯、雨は時間ごとの棒。風・湿度は下の札に任せる。
// 値は時間ごとの行をそのまま（hourSeries）。数は 1 時間ごとの値の端で、日の最高・最低（札）とは別の値なので、根拠の行にそう書く。
// 雨の棒の上の端は 5mm。それより多い時間がある日は、いちばん多い時間を上の端にする（5.0mm と 8.3mm が同じ高さに見えないように、
// 12/25 渡辺さん）。いちばん多い時間の数を棒の上に書くので、高さの目安はそこで読める。
import { DEFAULT_FEEL } from "../../../shared/feel";
import type { WeatherStore } from "../../data/store";
import { hourSeries } from "../../dayDetail";
import { DATA } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { axisOf } from "../todayAnswer/tiles";
import { DayCurve } from "./DayCurve";
import { BASIS } from "../../partText";

/** 雨の棒の上の端（mm）の下限：弱い雨だけの日に、棒を大きく見せない。 */
const RAIN_TOP = 5;
const at = (i: number) => (i >= 0 ? i : null);

export function DayFlow({ store, station, date }: { store: WeatherStore | null; station: string; date: string }) {
  const hv = store?.getHours(station, date);
  const rows = hv?.state === "ready" && hv.rows.length ? hv.rows : null;
  if (!rows) return null;
  const pts = hourSeries(rows, "temp", DEFAULT_FEEL);
  const temp = pts.map((p) => p.v);
  const sun = hourSeries(rows, "sun", DEFAULT_FEEL).map((p) => p.v);
  const rain = hourSeries(rows, "rain", DEFAULT_FEEL).map((p) => p.v);
  const span = axisOf(temp, 0);
  if (!span) return null;
  const wet = axisOf(rain, 0);
  const fcFrom = pts.findIndex((p) => p.forecast && p.v != null);
  const nowAt = fcFrom > 0 ? pts.findLastIndex((p) => !p.forecast && p.v != null) : -1;
  return (
    <FactCard
      wide
      tone={DATA.hot}
      label="1 日の流れ（1時間ごと）"
      answer={null}
      figure={
        <DayCurve
          scale={span}
          temp={temp}
          sun={sun}
          rain={rain}
          rainTop={wet && wet.hi > RAIN_TOP ? wet.hi : RAIN_TOP}
          peak={at(temp.indexOf(span.hi))}
          trough={span.lo === span.hi ? null : at(temp.indexOf(span.lo))}
          rainPeak={wet && wet.hi > 0 ? at(rain.indexOf(wet.hi)) : null}
          now={at(nowAt)}
          forecastFrom={at(fcFrom)}
          label="1時間ごとの気温・日照・雨"
        />
      }
      basis="線＝気温　黄＝日照　棒＝雨"
      note={fcFrom >= 0 ? BASIS.forecastMark : undefined}
    />
  );
}
