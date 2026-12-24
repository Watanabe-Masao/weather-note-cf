// 「今日」のページの配置（12/19 渡辺さん「配置計画」：1 つの画面に 1 つの問い＝今日はどんな日か。上から 答え → なぜ → くわしく）。
// 段 1 一言と今日の気温の流れ（折れ線）／段 2 札 6 枚（最高・最低・降水・日照・風・湿度）／段 4 前後 3 日の幅の棒。
// 段 5（この 1 か月の中の位置＝箱ひげ図）は、統計値を WPE の公開の入口から読む形にしてから足す（画面から演算の内部を読まない：test/wpe/front-imports）。
// 言葉と差は今までと同じ所から（src/todayAnswer.ts の文、./tiles.ts の読み取り、比べの表と同じ summaryCells）。ここでは値を作らず、札の骨組み（FactCard）と
// 図の辞書（figures）に置くだけ。「ふつう」の帯は、最近 5 年のこの時季に半分の日が入る範囲（shared/usual.ts の 1 か所。平年は使わない）。
import { type ReactNode, useEffect } from "react";
import { addDays } from "../../../shared/dates";
import { DEFAULT_FEEL } from "../../../shared/feel";
import { usualScaleAt } from "../../../shared/usual";
import { formatNumber } from "../../../shared/numbers";
import { sameDateBack } from "../../../shared/prevYear";
import { aheadAnswer, aheadPairs } from "../../aheadAnswer";
import type { CompareMode } from "../../compare";
import { seriesInsufficient } from "../../compareBoardRead";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
import { shownDayLength, shownSun } from "../../data/sun";
import { hourSeries } from "../../dayDetail";
import { DATA } from "../../design/tokens";
import { digitsOf, num, UNIT } from "../../design/format";
import { dayFigure } from "../../sourceTag";
import { todayAnswer, todayVs } from "../../todayAnswer";
import { summaryCells } from "../chartDiff";
import { kindLabel } from "../CompareBoard";
import { arrowDiff } from "../CompareSummary";
import { FactCard } from "../figures/FactCard";
import { NowCard } from "../NowCard";
import { AmountPair, FlowFigure, PositionFigure, RangeFigure, ShareRing, withBandNote } from "../figures/figures";
import { niceScale } from "../figures/scale";
import { Badge, type Kind } from "../kit";
import { restTempFor } from "../restTemp";
import { SaidText } from "../SaidText";
import { answerTile, axisOf, headlineOf, tileValue, type Tile } from "../todayAnswer/tiles";
import "./todayBoard.css";

const f1 = (v: number) => formatNumber(v, 1);
// 「どちらも」だけでは数の下を離れると言い切れないので、その文のまま出す（「降水はどちらも 0.0mm」）。
const subOf = (label: string, sub: string, say: string) => sub === "どちらも" ? say : (/^今日ここまでの/.test(label) && /^(高い|低い|多い|少ない|どちらも)/.test(sub) ? `ここまで${sub}` : sub);
/** ものさし（12/19 渡辺さん「物差しを入れて欲しい」）：端をきりのいい数にそろえ、途中の目盛りも数で書く。 */
const ruled = (s: { lo: number; hi: number } | null, count: number, marks = count) => (s ? niceScale(s.lo, s.hi, count, marks) : null);
const deltaOf = (t: Tile) => (t.arrow === "＝" ? "＝" : t.arrow ? `${t.arrow}${t.value}` : null);

/** mode・partnerOf を渡さないときは前年の同じ日付（試験の入口）。 */
export function TodayBoard({ store, station, today, mode = "sameDate", partnerOf = sameDateBack }: { store: WeatherStore | null; station: string; today: string; mode?: CompareMode; partnerOf?: (d: string) => string | null }) {
  const prev = partnerOf(today);
  const vs = todayVs(today, mode, prev);
  const pairs = aheadPairs(today, partnerOf);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 3));
  const need = [...new Set([prev, ...pairs.flatMap((p) => [p.day, p.partner]), ...week].filter((d): d is string => d != null))].sort().join(",");
  useEffect(() => {
    if (!store) return;
    store.prefetch(station, need.split(","), "today-board", Priority.Prefetch);
    return () => store.prefetch(station, [], "today-board");
  }, [store, station, need]);
  if (!store) return null;
  const a = store.getDay(station, today);
  const latest = store.getLatest(station);
  const b = prev ? store.getDay(station, prev) : null;
  const ans = todayAnswer(today, station, a, b, restTempFor(store, station, today, today), vs);
  const ready = !ans.loading && !ans.none;
  const headline = ready ? headlineOf(ans.lines) : null;
  const tiles = ready ? ans.lines.map((say) => ({ say, t: answerTile(say) })) : [];
  const kind = kindLabel(store, station, today);
  const tag = kind ? <Badge kind={kind as Kind} /> : undefined;

  // 段 1：今日と相手の、時間ごとの気温（1〜24 時）。
  const hoursOf = (d: string | null) => {
    const h = d ? store.getHours(station, d) : null;
    return h?.state === "ready" && h.rows.length ? hourSeries(h.rows, "temp", DEFAULT_FEEL) : null;
  };
  const hA = hoursOf(today);
  const hB = hoursOf(prev);
  const fcFrom = hA ? hA.findIndex((p) => p.forecast && p.v != null) : -1;
  const nowAt = hA ? hA.findLastIndex((p) => !p.forecast && p.v != null) : -1;
  const flow = ruled(axisOf([...(hA ?? []), ...(hB ?? [])].map((p) => p.v), 1), 4, 2);

  // 段 2：気温の札の帯（「ふつう」＝最近 5 年のこの時季に半分の日が入る範囲。shared/usual.ts の 1 か所から）と、同じ目盛り。
  const BAND_NAME = "ふつう"; // 帯の名前（図の下の字と、根拠の行の「帯＝ふつう」）
  const partnerVal = (t: Tile) => (t.key ? num(b?.row?.[t.key]) : null);
  const bandOf = (key: "max" | "min") => {
    const s = usualScaleAt(station, key, today);
    return s ? { lo: s.usual[0], hi: s.usual[1] } : null;
  };
  const tempTiles = tiles.flatMap(({ t }) => (t && (t.key === "max" || t.key === "min") ? [t] : []));
  const tempScale = ruled(axisOf(tempTiles.flatMap((t) => [tileValue(t, partnerVal(t)), partnerVal(t), bandOf(t.key as "max" | "min")?.lo ?? null, bandOf(t.key as "max" | "min")?.hi ?? null]), 1), 4)?.scale;
  const answerCard = ({ say, t }: { say: string; t: Tile | null }) => {
    // 読み上げは文のまま（.ta-say）。読み取れない形の文は、札にせず文のまま出す。
    const read = <span className="sr-only ta-say">{say}</span>;
    if (!t || !t.key) return <FactCard key={say} wide label="今日" answer={say}>{read}</FactCard>;
    const p = partnerVal(t);
    const v = tileValue(t, p);
    const tone = t.key === "max" ? DATA.hot : t.key === "min" ? DATA.cold : DATA.rain;
    const label = t.label.replace(/^今日ここまでの/, "");
    const rain = t.key === "rain" ? ruled(axisOf([v, p], 0, true), 2) : null;
    const figure =
      t.key === "rain" ? (
        <AmountPair size="m" color={tone} max={rain?.scale.hi ?? 1} ticks={rain?.ticks} maxLabel={`${rain?.scale.hi ?? 1}${t.unit}`} target={v} compare={p} label={say} />
      ) : (
        <PositionFigure size="m" color={tone} scale={tempScale ?? { lo: 0, hi: 1 }} unit={t.unit} bandLabel="ふつう" target={v} compare={p} band={bandOf(t.key)} label={say} />
      );
    return (
      <FactCard key={say} tone={tone} label={label} tag={tag} answer={v == null ? t.value : f1(v)} unit={v == null ? undefined : t.unit} none={v == null} delta={deltaOf(t)} figure={figure} basis={t.key === "rain" ? (p == null ? undefined : `○ ${f1(p)}${t.unit}`) : withBandNote(p == null ? undefined : `○ ${f1(p)}${t.unit}`, bandOf(t.key), BAND_NAME)} note={[subOf(t.label, t.sub, t.say), t.note].filter(Boolean).join("、")}>
        {read}
      </FactCard>
    );
  };
  // 日照・風・湿度：値と差は比べの表と同じ書き方（summaryCells・dayFigure）。
  const dayCard = (key: "sun" | "wind" | "humidity", label: string, unit: string, tone: string, figure: (x: number | null, y: number | null) => ReactNode, note?: string) => {
    const x = num(a.row?.[key]);
    const y = num(b?.row?.[key]);
    const digits = digitsOf(unit);
    const c = summaryCells(key, x, y, digits, (v, side) => dayFigure(side === "a" ? a.row : (b?.row ?? null), key, v, digits), { dates: [today, prev], insufficient: { a: seriesInsufficient(a.row, key), b: seriesInsufficient(b?.row, key) } });
    return <FactCard key={key} tone={tone} label={label} tag={tag} answer={c.a} unit={x == null ? undefined : unit} none={x == null} delta={c.diff ? arrowDiff(c.diff) : null} figure={figure(x, y)} basis={y == null ? undefined : `○ ${c.b}${unit}`} note={note} />;
  };
  const dayLen = shownDayLength(shownSun(today, station)) / 60;
  const wind = ruled(axisOf([num(a.row?.wind), num(b?.row?.wind)], 0, true), 2);
  const sunTicks = niceScale(0, dayLen, 3).ticks.filter((v) => v < dayLen);

  // 段 4：3 日前〜3 日後の最低〜最高。
  const range = week.map((d) => {
    const r = store.getDay(station, d).row;
    const lo = num(r?.min);
    const hi = num(r?.max);
    return lo == null || hi == null ? null : { lo, hi, on: d === today };
  });
  const rangeRule = ruled(axisOf(range.flatMap((d) => (d ? [d.lo, d.hi] : [])), 1), 4, 2);
  const ahead = aheadAnswer(today, pairs.map((p) => ({ a: store.getDay(station, p.day), b: p.partner ? store.getDay(station, p.partner) : null })), mode, prev);

  return (
    <div className="today-board" aria-busy={ans.loading ? true : undefined}>
      {/* いま（12/20 渡辺さん「上に『いま』の1行を置く」）：札は 1 日の比べ、いまの値は別の問いなので札の上に 1 行。日ごとの「いま」と同じ元・同じ形。 */}
      {latest && <NowCard latest={latest} group="today" />}
      <FactCard wide tone={DATA.hot} label={ans.head} tag={tag} answer={ans.none ?? headline ?? "今日の気温の流れ"} figure={hA && flow ? <FlowFigure size="l" color={DATA.hot} scale={flow.scale} ticks={flow.ticks} points={hA.map((p) => p.v)} compare={hB?.map((p) => p.v)} now={nowAt >= 0 ? nowAt : null} forecastFrom={fcFrom >= 0 ? fcFrom : null} start="1時" mid={nowAt >= 0 ? "いま" : undefined} end="24時" label="今日の時間ごとの気温" /> : <span className="tb-wait" />} basis={hB ? `実線・●＝今日　破線・○＝${vs.name}` : "●＝今日"} />
      {ready && (
        <>
          {tiles.map(answerCard)}
          {dayCard("sun", "日照", UNIT.hours, DATA.sun, (x, y) => <AmountPair size="m" color={DATA.sun} max={dayLen} ticks={sunTicks} maxLabel={`${f1(dayLen)}${UNIT.hours}`} target={x} compare={y} label="日照時間" />, `昼の長さ ${f1(dayLen)}${UNIT.hours}`)}
          {dayCard("wind", "風", UNIT.wind, DATA.wind, (x, y) => <AmountPair size="m" color={DATA.wind} max={wind?.scale.hi ?? 1} ticks={wind?.ticks} maxLabel={`${wind?.scale.hi ?? 1}${UNIT.wind}`} target={x} compare={y} label="平均風速" />, "1日の平均")}
          {dayCard("humidity", "湿度", UNIT.percent, DATA.humidity, (x, y) => <ShareRing size="m" color={DATA.humidity} share={x == null ? null : x / 100} compare={y == null ? null : y / 100} label="平均湿度" />, "1日の平均")}
        </>
      )}
      {rangeRule && <FactCard wide tone={DATA.hot} label="前後 3 日の気温" answer={ahead ? <SaidText said={ahead} /> : "この先の予報を読み込んでいます"} figure={<RangeFigure size="l" color={DATA.hot} scale={rangeRule.scale} ticks={rangeRule.ticks} days={range} start="3日前" end="3日後" label="3 日前から 3 日後の最低と最高" />} basis="棒＝その日の最低〜最高" note="色＝今日" />}
    </div>
  );
}
