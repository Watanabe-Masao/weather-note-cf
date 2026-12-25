// その日の要約 (#176): a long press on a day's weather picture opens the day at a glance, beside
// its comparison day — the weather, temperatures, rain, sunshine and wind — and, on a 強風／暴風
// day, how far the wind went past JMA's criteria. Under the values: the day by time band (weather) and
// by the hour (temperature and rain, a small graph).

import { closingPending, dayValueClaim } from "../../shared/claims/day";
import { tap } from "../claimTap";
import { claimValueText, soFarLabel } from "../claimWords";
import { dayText } from "../sourceTag";
import { TyphoonSheet } from "./lazyScreens";
import { dayWeatherOf } from "../../shared/dayWeather";
import { STORM, stormOfRow, type StormLevel } from "../../shared/storm";
import type { WeatherRow } from "../../shared/types";
import { hourlyExtreme } from "../chartMetrics";
import type { WeatherStore } from "../data/store";
import { restTempFor } from "./restTemp";
import { Priority } from "../data/plan";
import { kindLabel } from "./CompareBoard";
import { seriesInsufficient } from "../compareBoardRead";
import type { DaySummaryAsk } from "./daySummaryPress";
import { typhoonSentence } from "../data/dayComment";
import { dayInputOf, insightDates, pairInputOf } from "../data/insightInput";
import { dayInsights } from "../../shared/insightText";
import { glance, pairInsights } from "../../shared/insights";
import { jstHour, jstToday } from "../../shared/dates";
import { useX1Hours } from "../data/x1/input";
import { dateLabel, digitsOf, formatValue, monthDay, num, shortDay } from "../design/format";
import { shownDiffOf } from "../shownDiff";
import { dayScope, soFarNoteOf } from "../dayDiff";
import { signedDiffText } from "./DiffText";
import { SaidText } from "./SaidText";
import { DATA } from "../design/tokens";
import { Badge, BarSample, confidenceOfRow, GraphReadout, type Kind, LineSample, Num, type ReadoutRow, SectionHead } from "./kit";
import { MiniDayChart } from "./MiniDayChart";
import { DayGlance } from "./DayGlance";
import { PartsWeather } from "./PartsWeather";
import { useEffect, useState } from "react";
import { ModalSheet } from "./ModalSheet";
import { DayWeatherIcon, StormMark } from "./WeatherIcon";
import { useTyphoonOn } from "../data/typhoonDays";
import type { TyphoonInfo } from "../data/typhoonNow";
import { TyphoonTag } from "./TyphoonTag";
import { formatNumber, NO_VALUE } from "../../shared/numbers";
import { useNearTime } from "./nearBars/nearPick";

export type { DaySummaryAsk };

export function DaySummaryCard({ store, station, ask, typhoons, onClose }: { store: WeatherStore | null; station: string; ask: DaySummaryAsk; typhoons: TyphoonInfo; onClose: () => void }) {
  const { date, other } = ask;
  // 台風の日 (#220): the same 台 as on the table, said first in the words, and the way into the typhoon.
  const typhoonOn = useTyphoonOn();
  const ty = typhoonOn(date);
  const typhoon = ty === "none" || ty === "unknown" ? null : ty;
  const [tyOpen, setTyOpen] = useState(false);
  const dayA = store?.getDay(station, date);
  const dayB = other ? store?.getDay(station, other) : null;
  const a = dayA?.row ?? null;
  const b = dayB?.row ?? null;
  // The hours, for the lowest pressure (the table may not have asked for them).
  useEffect(() => {
    store?.wantHours(station, [date, ...(other ? [other] : [])], Priority.Visible, "summary");
    return () => store?.wantHours(station, [], Priority.Visible, "summary");
  }, [store, station, date, other]);
  // 日の値の書き方は表と同じ（桁は項目ごとに 1 つ、src/sourceTag.ts dayText、2026-11-24・11/29）。
  const v = (row: WeatherRow | null, k: string, unit: string) => (row ? dayText(row, k, formatValue(row[k], unit)) : "—");
  // 段2（移すだけ）：最高・最低・雨は日の主張から（1 日の画面・ひと目と同じ言葉、D9）。
  const cv = (row: WeatherRow | null, k: "max" | "min" | "rain") => (row ? claimValueText(tap(`summary.${row.date}.${k}`, store, dayValueClaim(row, station, k)), 1) : NO_VALUE);
  const d = (k: string, unit: string) => (a && b && !seriesInsufficient(a, k) && !seriesInsufficient(b, k) && !closingPending(a, k) && !closingPending(b, k) ? signedDiffText(shownDiffOf(num(a[k]), num(b[k]), digitsOf(unit))) : null); // 資料不足の値からは差を作らない（DS-10・決定 (a)、K4-02。比べの表・グラフと同じ空欄）
  // 今日ここまでの観測に替えた最高・最低は、見出しで「今日ここまでの」と言う（判断 4。1 日の画面・ひと目と同じ主張から）。
  const sf = (k: "max" | "min", name: string) => soFarLabel([a, b].map((r) => (r ? dayValueClaim(r, station, k) : null)).find((c) => c?.marks.soFar) ?? null, name);
  // An estimated weather says so in its word, and why under the words (not only in a title, #296).
  const word = (row: WeatherRow | null) => {
    if (!row) return "—";
    const w = dayWeatherOf(row, station);
    return w.text == null ? "—" : w.estimated ? `${w.text}（推定）` : w.text;
  };
  const estimated = [a, other ? b : null].some((r) => r && dayWeatherOf(r, station).estimated);
  const rows: ReadoutRow[] = [
    { key: "wx", label: "天気", text: true, a: word(a), b: other ? word(b) : "—" },
    { key: "max", label: sf("max", "最高"), unit: "℃", color: DATA.hot, a: cv(a, "max"), b: cv(b, "max"), diff: d("max", "℃") },
    { key: "min", label: sf("min", "最低"), unit: "℃", color: DATA.cold, a: cv(a, "min"), b: cv(b, "min"), diff: d("min", "℃") },
    { key: "rain", label: "降水", unit: "mm", color: DATA.rain, a: cv(a, "rain"), b: cv(b, "rain"), diff: d("rain", "mm") },
    { key: "sun", label: "日照", unit: "h", color: DATA.sun, a: v(a, "sun", "h"), b: v(b, "sun", "h"), diff: d("sun", "h") },
    { key: "wind", label: "平均風速", unit: "m/s", color: DATA.wind, a: v(a, "wind", "m/s"), b: v(b, "wind", "m/s"), diff: d("wind", "m/s") },
    { key: "windMax", label: "最大風速", unit: "m/s", color: DATA.wind, a: v(a, "windMax", "m/s"), b: v(b, "windMax", "m/s"), diff: d("windMax", "m/s") },
    { key: "gust", label: "最大瞬間", unit: "m/s", color: DATA.gust, a: v(a, "gust", "m/s"), b: v(b, "gust", "m/s"), diff: d("gust", "m/s") },
  ];
  const storm = stormOfRow(a);
  const lowest = (day: string | null) => (day ? hourlyExtreme(store?.getHours(station, day).rows ?? null, "pressure", "min") : null);
  const otherName = other ? shortDay(other, date) : null;
  // 一言（11/30 渡辺さん）：まとめ（概要・比較日のまとめ）と同じ候補から、大事な順に3文まで（shared/insights glance）。
  // カードはひと目で読む物なので、数で切る決まりは残す。1か月の流れに要る日は、開いたときに取りに行く。
  const today = jstToday();
  // 今日ここまでの観測で、相手に対して向きがまだ決まらないとき（今日ここまでの最高が相手以下など）は、表の下に 1 回添える
  // （12/15 21:16 決定 ①。比較のグラフと同じ決まり、src/dayDiff.ts。差の数は今日ここまでの観測の事実なので出したまま）。
  const rest = restTempFor(store, station, date, today);
  const soFarNote = (["max", "min"] as const).map((k) => soFarNoteOf(dayScope(a, station, k, { a: num(a?.[k]), b: num(b?.[k]), digits: 1, day: date, today, rest }), k)).find(Boolean);
  useEffect(() => store?.prefetch(station, insightDates(date), "summary-insights"), [store, station, date]);
  useX1Hours(store, "card", station, date, today, jstHour());
  // 要約の文の前後の日の比べは、ひと目の差の棒のスライダーと同じ T で（表示の矛盾の審査 V12）。
  const near = useNearTime(station, date, today);
  const tyOther = other ? typhoonOn(other) : null;
  const tyPair = other && ty !== "unknown" && tyOther !== "unknown" ? { target: ty !== "none", compare: tyOther !== "none" } : null;
  const comment = a
    ? glance(dayInsights(dayInputOf(store, station, date, today, typhoonSentence(typhoon), near.now)), other ? pairInsights(pairInputOf(store, station, date, other, tyPair, today)) : null)
    : [];
  const lowA = lowest(date);
  const lowB = lowest(other);
  const kind = kindLabel(store, station, date);
  const ready = (day: string | null) => {
    const h = day ? store?.getHours(station, day) : null;
    return h?.state === "ready" && h.rows.length ? h.rows : null;
  };
  const hoursA = ready(date);
  const hoursB = ready(other);

  // 台風の詳細へ（#220）：1日・比較のどちらの形でも同じ1つ。
  const tyButton = typhoon && (
    <button className="ds-typhoon" onClick={() => setTyOpen(true)}>
      <span>
        台風{typhoon.number}号の情報
        <small>進路・{typhoon.area === "warning" ? "今の発表" : "当時の予報"}・地図</small>
      </span>
      <span aria-hidden className="ds-typhoon-go">›</span>
    </button>
  );

  return (
    <ModalSheet title={`${dateLabel(date)}の天気`} label={`${dateLabel(date)}の要約`} onClose={onClose} size="fit" className="day-summary-sheet">
      {/* 1日（比べる日が無い）：大きな最高・最低、要約の文、気温の順位、最高気温の比較、空模様、時間ごと、その日の詳細（12/1 渡辺さんの見本）。 */}
      {/* 1日（比べる日が無い）：1日の画面の「ひと目」と同じ（DayGlance、12/1）。 */}
      {!other && <DayGlance store={store} station={station} date={date} kind={kind} lead={comment[0] ?? null} extra={tyButton} />}
      {/* まとめ（浮いた面）: the day's picture, weather and status, and the numbers in words. */}
      {other && a && (
        <div className="ds-lead">
          <div className="ds-head">
            <DayWeatherIcon row={a} station={station} size={30} compound />
            <TyphoonTag date={date} inline />
            <b className="ds-word">{word(a)}</b>
            {kind && <Badge kind={kind as Kind} confidence={confidenceOfRow(a)} />}
          </div>
          {comment.length > 0 && (
            <p className="ds-comment">
              {comment.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </p>
          )}
          {estimated && <p className="ds-note">天気の「推定」は、日照と降水から決めたもの（気象庁の天気概況がまだ無い日）。</p>}
          {tyButton}
        </div>
      )}
      {/* 数字を読む所（沈んだ面）: the same readout as every graph. */}
      {other && <GraphReadout
        title={storm ? <StormTitle level={storm} /> : "その日の値"}
        unit=""
        dates={{ a: monthDay(date), b: otherName ?? undefined }}
        rows={rows}
        footer={<PartsWeather store={store} station={station} date={date} partner={other} />}
      />}
      {other && soFarNote && <p className="ds-note ds-sofar"><SaidText said={soFarNote} /></p>}
      {/* 時間ごと: the day's temperature beside its comparison day's, and its rain, at a glance. */}
      {other && (hoursA || hoursB) && (
        <>
          <SectionHead title="時間ごと" />
          <div className="ds-hours">
            <MiniDayChart rows={hoursA} otherRows={hoursB} label={`${dateLabel(date)}の時間ごとの気温${other ? `（破線は${otherName}）` : ""}と降水`} />
            <p className="line-legend">
              <span>
                <LineSample day="target" color={DATA.temp} />
                気温 ℃（{monthDay(date)}）
              </span>
              {other && (
                <span>
                  <LineSample day="compare" color={DATA.temp} />
                  {otherName}
                </span>
              )}
              <span>
                <BarSample day="target" color={DATA.rain} />
                降水（{other ? "枠は比較" : "mm"}）
              </span>
            </p>
          </div>
        </>
      )}
      {storm && a && (
        <>
          <SectionHead title="風の強さ" />
          <div className="ds-wind">
            <Meter label="最大風速（10分平均）" tone="wind" value={num(a.windMax)} max={25} marks={[STORM.strong.mean, STORM.storm.mean]} />
            <Meter label="最大瞬間風速" tone="gust" value={num(a.gust)} max={40} marks={[STORM.strong.gust, STORM.storm.gust]} />
            {(lowA != null || lowB != null) && (
              <p className="ds-line">
                <span className="ds-line-label">最低気圧</span>
                <Num value={lowA} unit="hPa" tone="pressureLow" />
                {lowB != null && (
                  <span className="ds-line-other">
                    比較 <Num value={lowB} unit="hPa" />
                  </span>
                )}
              </p>
            )}
            <p className="ds-note">
              目安：平均 <span className="nowrap">{STORM.strong.mean}・{STORM.storm.mean} m/s</span> は気象庁 高知市の強風注意報・暴風警報の基準、瞬間{" "}
              <span className="nowrap">
                {STORM.strong.gust}・{STORM.storm.gust} m/s
              </span>{" "}
              は Weather Note の目安。注意報・警報が出たという意味ではありません。実績と予報で同じ目安です。
            </p>
          </div>
        </>
      )}
      {tyOpen && typhoon && <TyphoonSheet station={station} date={date} number={typhoon.number} info={typhoons} onClose={() => setTyOpen(false)} />}
    </ModalSheet>
  );
}

function StormTitle({ level }: { level: StormLevel }) {
  return (
    <span className="ds-storm-title">
      <StormMark level={level} />
      {STORM[level].label}
    </span>
  );
}

/**
 * How far a wind went past the criteria: a bar to `max` in the value's data colour, and ticks at
 * 強風 and 暴風 in the warning colour (the storm mark's colour: the criteria, not the value).
 */
function Meter({ label, tone, value, max, marks }: { label: string; tone: "wind" | "gust"; value: number | null; max: number; marks: [number, number] }) {
  const pos = (x: number) => `${Math.min(100, (x / max) * 100)}%`;
  return (
    <div className="ds-meter">
      <span className="ds-meter-label">
        {label}
        <Num value={value} unit="m/s" tone={tone} />
      </span>
      <span className="ds-meter-bar" role="img" aria-label={`${label} ${value == null ? "値なし" : `${formatNumber(value, 1)} m/s`}。強風 ${marks[0]}、暴風 ${marks[1]}`}>
        {value != null && <i className={`ds-meter-fill fill-${tone}`} style={{ width: pos(value) }} />}
        {marks.map((m, k) => (
          <i key={m} className="ds-meter-tick" style={{ left: pos(m) }}>
            <small>
              {m} {k ? "暴風" : "強風"}
            </small>
          </i>
        ))}
      </span>
    </div>
  );
}
