// 「今日」のページの配置（12/19 渡辺さん「配置計画」：1 つの画面に 1 つの問い＝今日はどんな日か。上から 答え → なぜ → くわしく）。
// 段 1 一言と今日の気温の流れ（折れ線）／段 2 6 つの値の札（TileDeck。最高・最低・降水・日照・風・湿度をチップで切り替える）と、体感が変わったわけ（FeelReason）／段 4 前後 3 日の幅の棒。
// 段 5（この 1 か月の中の位置＝箱ひげ図）は、統計値を WPE の公開の入口から読む形にしてから足す（画面から演算の内部を読まない：test/wpe/front-imports）。
// 最高・最低・降水は、状態から作った言葉と図の点を描くだけ（src/todayAnswer.ts、../todayAnswer/PairCards.tsx）。ほかの札の差は比べの表と同じ summaryCells。
// ここでは値を作らず、札の骨組み（FactCard）と図の辞書（figures）に置くだけ。
import { lazy, type ReactNode, Suspense, useEffect, useId } from "react";
import { addDays } from "../../../shared/dates";
import { DEFAULT_FEEL } from "../../../shared/feel";
import { formatNumber } from "../../../shared/numbers";
import { sameDateBack } from "../../../shared/prevYear";
import { AHEAD_WAIT, DAY_LABEL, DAY_MEAN, DECK_HEAD, dayLengthSaid, FLOW_HEAD, flowLinesSaid, NOW_NAME } from "../../../shared/words/todayBoard";
import { aheadAnswer, aheadPairs } from "../../aheadAnswer";
import type { CompareMode } from "../../compare";
import { seriesInsufficient } from "../../compareBoardRead";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
import { shownDayLength, shownSun } from "../../data/sun";
import { hourSeries } from "../../dayDetail";
import { dayLine, nowOf } from "../../nowPoint";
import { DATA } from "../../design/tokens";
import { digitsOf, num, UNIT } from "../../design/format";
import { dayFigure } from "../../sourceTag";
import { todayAnswer } from "../../todayAnswer";
import { summaryCells } from "../chartDiff";
import { kindLabel } from "../kindLabel";
import { arrowDiffText } from "../DiffText";
import { FactCard } from "../figures/FactCard";
import { NowCard } from "../NowCard";
import { AmountPair, FlowFigure, RangeFigure, ShareRing } from "../figures/figures";
import { niceScale, ruled } from "../figures/scale";
import { Badge, type Kind } from "../kit";
import { SaidText } from "../SaidText";
import { pairTiles } from "../todayAnswer/PairCards";
import { axisOf } from "../todayAnswer/tiles";
import { type DeckTile, TileDeck } from "./TileDeck";
import "./todayBoard.css";

// 体感が変わったわけ（12/28）は、式の分だけあとから読む（最初に読む JS の上限）。読むあいだも置き場所は空けておく。
const FeelReason = lazy(() => import("./FeelReason").then((m) => ({ default: m.FeelReason })));
// 空気の乾きの一言（2026-12-29）も同じ。当たる日だけ描くので、置き場所は空けない。
const DryLine = lazy(() => import("./DryLine").then((m) => ({ default: m.DryLine })));

const f1 = (v: number) => formatNumber(v, 1);
/** mode・partnerOf を渡さないときは前年の同じ日付（試験の入口）。 */
export function TodayBoard({ store, station, today, mode = "sameDate", partnerOf = sameDateBack }: { store: WeatherStore | null; station: string; today: string; mode?: CompareMode; partnerOf?: (d: string) => string | null }) {
  const sayId = useId();
  const prev = partnerOf(today);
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
  const hours = store.getHours(station, today);
  const { vs, answer } = todayAnswer(today, a, b, hours.state === "ready" ? hours.rows : null, Date.now(), mode, prev);
  const cards = answer?.said.cards;
  const kind = kindLabel(store, station, today);
  const tag = kind ? <Badge kind={kind as Kind} /> : undefined;

  // 段 1：今日と相手の、時間ごとの気温（1〜24 時）。
  const hoursOf = (d: string | null) => {
    const h = d ? store.getHours(station, d) : null;
    return h?.state === "ready" && h.rows.length ? hourSeries(h.rows, "temp", DEFAULT_FEEL) : null;
  };
  const hA = hoursOf(today);
  const hB = hoursOf(prev);
  const now = hA && nowOf({ latest, date: today, today, item: "temp", points: hA });
  const line = hA && dayLine(hA);
  const flow = ruled(axisOf([...(line?.values ?? []), now?.v ?? null, ...(now?.ends ?? []).map((e) => e.v), ...(hB ?? []).map((p) => p.v)], 1), 4, 2);

  // 日照・風・湿度：値と差は比べの表と同じ書き方（summaryCells・dayFigure）。
  const dayCard = (key: "sun" | "wind" | "humidity", unit: string, tone: string, figure: (x: number | null, y: number | null) => ReactNode, note?: ReactNode): DeckTile => {
    const x = num(a.row?.[key]);
    const y = num(b?.row?.[key]);
    const digits = digitsOf(unit);
    const c = summaryCells(key, x, y, digits, (v, side) => dayFigure(side === "a" ? a.row : (b?.row ?? null), key, v, digits), { dates: [today, prev], insufficient: { a: seriesInsufficient(a.row, key), b: seriesInsufficient(b?.row, key) } });
    return { id: key, tone, label: <SaidText said={DAY_LABEL[key]} />, answer: c.a, unit: x == null ? undefined : unit, none: x == null, delta: arrowDiffText(c.diff), figure: figure(x, y), basis: y == null ? undefined : `○ ${c.b}${unit}`, note };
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
    <div className="today-board" aria-busy={answer ? undefined : true}>
      {/* いま（12/20 渡辺さん「上に『いま』の1行を置く」）：札は 1 日の比べ、いまの値は別の問いなので札の上に 1 行。日ごとの「いま」と同じ元・同じ形。 */}
      {latest && <NowCard latest={latest} group="today" />}
      <FactCard wide tone={DATA.hot} label={<SaidText said={vs.head} />} tag={tag} answer={<SaidText said={answer?.said.top ?? FLOW_HEAD} />} figure={line && flow ? <FlowFigure size="l" color={DATA.hot} scale={flow.scale} ticks={flow.ticks} points={line.values} compare={hB?.map((p) => p.v)} now={now} forecastFrom={line.forecastFrom} start="1時" mid={now && now.t >= 1 ? NOW_NAME : undefined} end="24時" label="今日の時間ごとの気温" /> : <span className="tb-wait" />} basis={<SaidText said={flowLinesSaid(hB ? vs.name : null)} />} />
      {answer && cards && (
        <>
          <TileDeck
            label={<SaidText said={DECK_HEAD} />}
            tag={tag}
            answer={<Suspense><DryLine store={store} station={station} today={today} /></Suspense>}
            tiles={[
              ...pairTiles({ cards, figures: answer.figures, station, today, id: sayId }),
              dayCard("sun", UNIT.hours, DATA.sun, (x, y) => <AmountPair size="m" color={DATA.sun} max={dayLen} ticks={sunTicks} maxLabel={`${f1(dayLen)}${UNIT.hours}`} target={x} compare={y} label="日照時間" />, <SaidText said={dayLengthSaid(dayLen)} />),
              dayCard("wind", UNIT.wind, DATA.wind, (x, y) => <AmountPair size="m" color={DATA.wind} max={wind?.scale.hi ?? 1} ticks={wind?.ticks} maxLabel={`${wind?.scale.hi ?? 1}${UNIT.wind}`} target={x} compare={y} label="平均風速" />, <SaidText said={DAY_MEAN} />),
              dayCard("humidity", UNIT.percent, DATA.humidity, (x, y) => <ShareRing size="m" color={DATA.humidity} share={x == null ? null : x / 100} compare={y == null ? null : y / 100} label="平均湿度" />, <SaidText said={DAY_MEAN} />),
            ]}
          />
          <Suspense fallback={<div className="wide tb-feel-wait" />}><FeelReason store={store} station={station} today={today} /></Suspense>
        </>
      )}
      {rangeRule && <FactCard wide tone={DATA.hot} label="前後 3 日の気温" answer={<SaidText said={ahead ?? AHEAD_WAIT} />} figure={<RangeFigure size="l" color={DATA.hot} scale={rangeRule.scale} ticks={rangeRule.ticks} days={range} start="3日前" end="3日後" label="3 日前から 3 日後の最低と最高" />} basis="棒＝その日の最低〜最高" note="色＝今日" />}
    </div>
  );
}
