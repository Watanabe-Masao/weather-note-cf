// 今日の1日モード：その日の値を「ここまで（観測）」と「このあと（予報）」に分けて見せる（2026-11-22 渡辺さん、案A）。
// 今日の時間は、過ぎた時間が観測、これからの時間が予報（authority.ts）。このあとの値は残りの時間の予報（日の予報の値は入れない、12/16 B02）。
// 2つの区切りの値と1行の言葉。線は24時間のグラフ1本に任せる（2026-11-24 渡辺さん「1日画面の重なり」：線が2本あった）。
// 出す値は帯で選んだ仲間のもの：気温は最高・最低、雨・風は降水・風。
import { hoursWeather } from "../../shared/dayWeather";
import type { WeatherRow } from "../../shared/types";
import { WeatherIcon, wxMarkClass } from "./WeatherIcon";

import { fig, rainPart, restLine, splitToday, t1, shownOf, type Shown, type SplitGroup } from "../todaySplit";
import { formatNumber } from "../../shared/numbers";
import { SaidText } from "./SaidText";

/** 値の横の時刻：気象庁のその時点の値は起きた時刻（0:30）、正時の値はその時（1時）。 */
const whenOf = (m: Shown["max"]) => m?.at ?? (m?.n != null ? `${m.n}時` : "");

export function TodaySplit({
  rows,
  station,
  group,
  nextMin,
  latest,
  hourNow,
}: {
  rows: WeatherRow[] | null;
  station: string;
  group: SplitGroup;
  /** 明日の最低（夜の冷え込みは明日の朝の最低で言う、2026-11-24 渡辺さん C） */
  nextMin: number | null;
  /** アメダスのいちばん新しい 10 分の観測。ここまでの最高・最低（気象庁のその時点の値）と、明日の朝を「下がりそう」と言うかの決め手（shared/nextMorning.ts）。 */
  latest: WeatherRow | null;
  /** 今の時（0〜23、日本時間）。「このあと」をこの時より後の予報の時間にする。渡さなければ観測の最後の次から（前の形）。 */
  hourNow?: number;
}) {
  // 「このあと」は時計で決める（過ぎた時間の予報を入れない。まとめの雨の行と同じ今の時。12/16 外部の点検 B03・B04）。
  const raw = splitToday(rows, hourNow, latest);
  if (!raw) return null;
  // このあとの値と言葉は、残りの時間の予報のまま（日の予報の値は表の欄だけ。12/16 外部の点検 B02）。
  const s = shownOf(raw);
  const cell = (p: Shown, kind: "obs" | "fc") => {
    const w = hoursWeather(s.rows, p.hours, station);
    const wx = w.text;
    const end = group === "temp" ? p.tempUpTo : p.rainUpTo;
    const part = rainPart(s, kind);
    return (
      <div className={`ts-cell ${kind}`}>
        <p className="ts-cap">
          <span className={`ts-tag ${kind}`}>{kind === "obs" ? "観測" : "予報"}</span>
          <span className="ts-when">{kind === "obs" ? "ここまで" : "このあと"}</span>
          <small>
            {end ? `${p.from}:00〜${end}` : `${p.from}〜${p.to}時`}
          </small>
        </p>
        {wx && (
          <div className="ts-wx">
            <span className={wxMarkClass(w).trim() || undefined}>
              <WeatherIcon wx={w.wx} size={22} />
            </span>
            <span>{wx}</span>
          </div>
        )}
        <dl className="ts-vals">
          {group === "temp" && p.hours.length < 2 ? (
            // 残りが1時間だけ（23時台の「このあと」）は最高と最低が同じ値になるので、1つだけ（12/1 渡辺さん）。
            <>
          <dt>気温</dt>
          <dd>
            <b className="tone-hot">{p.max ? fig(p.max) : "—"}</b>
            <small>{whenOf(p.max)}</small>
          </dd>
            </>
          ) : group === "temp" ? (
            <>
          <dt>最高</dt>
          <dd>
            <b className="tone-hot">{p.max ? fig(p.max) : "—"}</b>
            <small>{whenOf(p.max)}</small>
          </dd>
          <dt>最低</dt>
          <dd>
            <b className="tone-cold">{p.min ? fig(p.min) : "—"}</b>
            <small>{whenOf(p.min)}</small>
          </dd>
            </>
          ) : (
            <>
          <dt>降水</dt>
          <dd>
            <b className="tone-rain">{p.rain == null ? "—" : formatNumber(p.rain, 1)}</b>
            {/* 欠けた時間があれば、合計は分かっている時間の分だと添える（そろった合計に見せない。12/13 外の審査 T1-01） */}
            <small>mm{p.rain != null && part && <SaidText said={part} />}</small>
          </dd>
          <dt>風</dt>
          <dd>
            <b className="tone-wind">{t1(p.wind?.v)}</b>
            <small>m/s{p.wind ? `・${whenOf(p.wind)}` : ""}</small>
          </dd>
            </>
          )}
        </dl>
      </div>
    );
  };
  const word = restLine(s, group, nextMin, typeof latest?.temp === "number" ? latest.temp : null);
  return (
    <section className="ts" aria-label="今日：ここまでの観測と、このあとの予報">
      <div className="ts-cells">
        {cell(s.obs, "obs")}
        {cell(s.fc, "fc")}
      </div>
      {word && <p className="ts-say"><SaidText said={word} /></p>}
    </section>
  );
}
