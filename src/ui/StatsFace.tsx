// まとめの「統計」の面（12/1 渡辺さん「概要・発表と実績・統計 の別タブに」）。気温の立ち位置（TempStanding）と、
// 降水と気温の下がりが重なった時間（RainCoolOverlap、WPE M3a、12/7 渡辺さん「統計の面に枠を足す」）。
// 概要（ひと目）の気温のグラフの下から移した。［最高｜最低｜平均］はここで選ぶ（ひと目の選びとは別）。
import { useState } from "react";
import type { WeatherRow } from "../../shared/types";
import { useNormals } from "../data/normals";
import type { WeatherStore } from "../data/store";
import { UNIT } from "../design/format";
import { DATA } from "../design/tokens";
import { Chip } from "./kit";
import { RainCoolOverlap } from "./RainCoolOverlap";
import { FactCard } from "./figures/FactCard";
import { ChangeBars, signed, signedTick } from "./ChangeBars";
import { changeInputOf } from "./changeRows";
import { rulerRows, StandRulers } from "./StandRulers";
import { TempStanding } from "./TempStanding";

type TempKey = "max" | "min" | "temp";
const NAME: Record<TempKey, string> = { max: "最高", min: "最低", temp: "平均" };

export function StatsFace({ store, station, date, today }: { store: WeatherStore | null; station: string; date: string; today: string }) {
  const [tk, setTk] = useState<TempKey>("max");
  const normals = useNormals(station);
  const rowOf = (d: string): WeatherRow | null => {
    const v = store?.getDay(station, d);
    return v?.state === "ready" ? (v.row ?? null) : null;
  };
  const color = tk === "min" ? DATA.cold : DATA.hot;
  const rulers = rulerRows({ tk, station, date, today, rowOf, normals });
  const change = changeInputOf({ store, station, date, today, tk });
  const changeColor = change?.d == null || change.d === 0 ? "var(--ink-secondary)" : change.d > 0 ? DATA.hot : DATA.cold;
  const selfName = date === today ? "今日" : date > today ? "今日まで" : "この日";
  return (
    <div className="dd-sec dd-stats">
      <div className="dg-graph">
        <div className="dg-graph-head">
          <b style={{ color }}>気温</b>
          <span className="dg-pick" role="group" aria-label="立ち位置を見る気温">
            {(["max", "min", "temp"] as const).map((k) => (
              <Chip key={k} size="sm" on={tk === k} tone={k === "min" ? DATA.cold : DATA.hot} onClick={() => setTk(k)}>
                {NAME[k]}
              </Chip>
            ))}
          </span>
        </div>
        {rulers.rows.length > 0 && (
          <FactCard
            wide
            tone={color}
            label={`${NAME[tk]}気温　ものさしを替えて見る`}
            answer={null}
            figure={<StandRulers {...rulers} color={color} label={`${NAME[tk]}気温を、この1週間・1か月・3か月と平年のものさしで見た位置`} />}
            basis="縦の線＝この日　帯＝半分の日が入る幅"
            note="点線の枠＝平年"
          />
        )}
        {change && (
          <>
            <FactCard
              wide
              tone={color}
              label={`${NAME[tk]}気温　前の日からの変わり幅`}
              answer={null}
              figure={
                <StandRulers
                  rows={change.rows}
                  v={change.d}
                  forecast={false}
                  color={changeColor}
                  label={`${NAME[tk]}気温の前の日との差を、この1週間・1か月・3か月のものさしで見た位置`}
                  around={{ self: change.d == null ? "" : `前の日から ${signed(change.d)}${UNIT.temp}`, tick: signedTick, ends: { low: "← 前の日より下がった", high: "上がった →", lowColor: DATA.cold, highColor: DATA.hot } }}
                />
              }
              basis={change.d == null ? (date >= today ? "今日の差は、日が終わってから" : "この日の差は作れません") : "縦の線＝この日　帯＝半分の日が入る幅"}
              note="点線＝変わらない"
            />
            <FactCard
              wide
              tone="var(--ink-secondary)"
              label="この1か月の、前の日との差"
              answer={null}
              figure={<ChangeBars days={change.days} self={date} reach={change.reach} name={NAME[tk]} selfName={selfName} station={station} upColor={DATA.hot} downColor={DATA.cold} label={`この1か月の${NAME[tk]}気温の、前の日との差`} />}
              basis="上＝上がった　下＝下がった"
              note="棒に触れるとその日"
            />
          </>
        )}
        <TempStanding store={store} station={station} date={date} today={today} tk={tk} color={color} rowOf={rowOf} normals={normals} />
      </div>
      <RainCoolOverlap store={store} station={station} date={date} today={today} />
    </div>
  );
}
