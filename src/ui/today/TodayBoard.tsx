// 「今日」のページの配置（12/19 渡辺さん「配置計画」：1 つの画面に 1 つの問い＝今日はどんな日か。上から 答え → なぜ → くわしく）。
// 段 1 一言と今日の気温の流れ（折れ線）／段 2 札 6 枚（最高・最低・降水・日照・風・湿度）／段 4 前後 3 日の幅の棒／段 5 この 1 か月の中の位置（箱ひげ図）。
// 言葉と差は今までと同じ所から（src/todayAnswer.ts の文、./tiles.ts の読み取り、比べの表と同じ summaryCells）。ここでは値を作らず、札の骨組み（FactCard）と
// 図の辞書（figures）に置くだけ。ふつうの幅の帯は「平年値 ± その時季の散らばりの 50% 点」（気温の立ち位置の「ふつう」と同じ境目、shared/normalSpread.ts）。
import { type ReactNode, useEffect } from "react";
import { addDays } from "../../../shared/dates";
import { DEFAULT_FEEL } from "../../../shared/feel";
import { NORMAL_SPREAD } from "../../../shared/normalSpread";
import { formatNumber } from "../../../shared/numbers";
import { run } from "../../../shared/wpe/op";
import { standingStats } from "../../../shared/wpe/ops/standing";
import { seriesOfDays } from "../../../shared/wpe/series";
import { aheadAnswer, aheadPairs } from "../../aheadAnswer";
import type { CompareMode } from "../../compare";
import { seriesInsufficient } from "../../compareBoardRead";
import { useNormals } from "../../data/normals";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
import { shownDayLength, shownSun } from "../../data/sun";
import { hourSeries } from "../../dayDetail";
import { DATA } from "../../design/tokens";
import { digitsOf, num, UNIT } from "../../design/format";
import { dayFigure } from "../../sourceTag";
import { aheadVsName, todayAnswer, todayVs } from "../../todayAnswer";
import { summaryCells } from "../chartDiff";
import { kindLabel } from "../CompareBoard";
import { arrowDiff } from "../CompareSummary";
import { FactCard } from "../figures/FactCard";
import { AmountPair, FlowFigure, PositionFigure, RangeFigure, ShareRing } from "../figures/figures";
import { BoxFigure } from "../figures/statFigures";
import { Badge, type Kind } from "../kit";
import { restTempFor } from "../restTemp";
import { placeWord, r1, spreadRefAt, type Stats } from "../tempStanding";
import { answerTile, axisOf, headlineOf, tileValue, type Tile } from "../todayAnswer/tiles";
import "./todayBoard.css";

const MONTH_DAYS = 30;
const f1 = (v: number) => formatNumber(v, 1);
const subOf = (label: string, sub: string) => (/^今日ここまでの/.test(label) && /^(高い|低い|多い|少ない|どちらも)/.test(sub) ? `ここまで${sub}` : sub);
const deltaOf = (t: Tile) => (t.arrow === "＝" ? "＝" : t.arrow ? `${t.arrow}${t.value}` : null);

export function TodayBoard({ store, station, today, mode, partnerOf }: { store: WeatherStore | null; station: string; today: string; mode: CompareMode; partnerOf: (d: string) => string | null }) {
  const prev = partnerOf(today);
  const vs = todayVs(today, mode, prev);
  const pairs = aheadPairs(today, partnerOf);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 3));
  const month = Array.from({ length: MONTH_DAYS }, (_, i) => addDays(today, i - MONTH_DAYS));
  const normals = useNormals(station);
  const need = [...new Set([prev, ...pairs.flatMap((p) => [p.day, p.partner]), ...week, ...month].filter((d): d is string => d != null))].sort().join(",");
  useEffect(() => {
    if (!store) return;
    store.prefetch(station, need.split(","), "today-board", Priority.Prefetch);
    return () => store.prefetch(station, [], "today-board");
  }, [store, station, need]);
  if (!store) return null;
  const a = store.getDay(station, today);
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
  const flowScale = axisOf([...(hA ?? []), ...(hB ?? [])].map((p) => p.v), 1);

  // 段 2：気温の札の帯（平年値 ± 50% 点）と、同じ目盛り。
  const partnerVal = (t: Tile) => (t.key ? num(b?.row?.[t.key]) : null);
  const bandOf = (key: "max" | "min") => {
    const n = normals?.days.get(today.slice(5))?.[key];
    const ref = spreadRefAt(NORMAL_SPREAD, station, key, today);
    return n == null || !ref ? null : { lo: r1(n) - ref.p[0], hi: r1(n) + ref.p[0] };
  };
  const tempTiles = tiles.flatMap(({ t }) => (t && (t.key === "max" || t.key === "min") ? [t] : []));
  const tempScale = axisOf(tempTiles.flatMap((t) => [tileValue(t, partnerVal(t)), partnerVal(t), bandOf(t.key as "max" | "min")?.lo ?? null, bandOf(t.key as "max" | "min")?.hi ?? null]), 2);
  const answerCard = ({ say, t }: { say: string; t: Tile | null }) => {
    if (!t || !t.key) return <FactCard key={say} wide label="今日" answer={say} />;
    const p = partnerVal(t);
    const v = tileValue(t, p);
    const tone = t.key === "max" ? DATA.hot : t.key === "min" ? DATA.cold : DATA.rain;
    const label = t.label.replace(/^今日ここまでの/, "");
    const rainScale = t.key === "rain" ? axisOf([v, p], 0.15, true) : null;
    const figure =
      t.key === "rain" ? (
        <AmountPair color={tone} max={rainScale?.hi ?? 1} target={v} compare={p} label={say} />
      ) : (
        <PositionFigure color={tone} scale={tempScale ?? { lo: 0, hi: 1 }} target={v} compare={p} band={bandOf(t.key)} label={say} />
      );
    return (
      <FactCard key={say} tone={tone} label={label} tag={tag} answer={v == null ? "—" : f1(v)} unit={v == null ? undefined : t.unit} none={v == null} delta={deltaOf(t)} figure={figure} basis={p == null ? undefined : `○ ${f1(p)}${t.unit}`} note={[subOf(t.label, t.sub), t.note].filter(Boolean).join("、")} />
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
  const windScale = axisOf([num(a.row?.wind), num(b?.row?.wind)], 0.15, true);

  // 段 4：3 日前〜3 日後の最低〜最高。
  const range = week.map((d) => {
    const r = store.getDay(station, d).row;
    const lo = num(r?.min);
    const hi = num(r?.max);
    return lo == null || hi == null ? null : { lo, hi, on: d === today };
  });
  const rangeScale = axisOf(range.flatMap((d) => (d ? [d.lo, d.hi] : [])), 1);
  const aheadName = aheadVsName(today, mode, prev);
  const ahead = aheadAnswer(pairs.map((p) => ({ a: store.getDay(station, p.day), b: p.partner ? store.getDay(station, p.partner) : null })), aheadName);

  // 段 5：昨日までの 1 か月（観測の日だけ）の最高気温の中の、今日の最高。統計値は WPE の演算（気温の立ち位置と同じ）。
  const rowOf = (d: string) => {
    const r = store.getDay(station, d).row;
    return r && r.type !== "forecast" ? r : null;
  };
  const statsRun = run(standingStats, seriesOfDays("day.max", month, rowOf));
  const stats = "finding" in statsRun ? (statsRun.finding.claim as unknown as Stats) : null;
  const monthVals = month.flatMap((d) => {
    const r = rowOf(d);
    const v = seriesInsufficient(r, "max") ? null : num(r?.max);
    return v == null ? [] : [r1(v)];
  });
  const maxTile = tempTiles.find((t) => t.key === "max");
  const todayMax = maxTile ? tileValue(maxTile, partnerVal(maxTile)) : null;
  const boxScale = stats ? axisOf([stats.lo, stats.hi, todayMax], 1) : null;

  return (
    <div className="today-board" aria-busy={ans.loading ? true : undefined}>
      <FactCard wide tone={DATA.hot} label={ans.head} tag={tag} answer={ans.none ?? headline ?? "今日の気温の流れ"} figure={hA && flowScale ? <FlowFigure size="l" color={DATA.hot} scale={flowScale} points={hA.map((p) => p.v)} compare={hB?.map((p) => p.v)} now={nowAt >= 0 ? nowAt : null} forecastFrom={fcFrom >= 0 ? fcFrom : null} start="1時" mid={nowAt >= 0 ? "いま" : undefined} end="24時" label="今日の時間ごとの気温" /> : <span className="tb-wait" />} basis={hB ? `実線・●＝今日　破線・○＝${vs.name}` : "●＝今日"} />
      {ready && (
        <>
          {tiles.map(answerCard)}
          {dayCard("sun", "日照", UNIT.hours, DATA.sun, (x, y) => <AmountPair color={DATA.sun} max={dayLen} target={x} compare={y} label="日照時間" />, `昼の長さ ${f1(dayLen)}${UNIT.hours}`)}
          {dayCard("wind", "風", UNIT.wind, DATA.wind, (x, y) => <AmountPair color={DATA.wind} max={windScale?.hi ?? 1} target={x} compare={y} label="平均風速" />, "1日の平均")}
          {dayCard("humidity", "湿度", UNIT.percent, DATA.humidity, (x, y) => <ShareRing color={DATA.humidity} share={x == null ? null : x / 100} compare={y == null ? null : y / 100} label="平均湿度" />, "1日の平均")}
        </>
      )}
      {rangeScale && <FactCard wide tone={DATA.hot} label="前後 3 日の気温" answer={ahead.line ?? "この先の予報を読み込んでいます"} figure={<RangeFigure size="l" color={DATA.hot} scale={rangeScale} days={range} start="3日前" end="3日後" label="3 日前から 3 日後の最低と最高" />} basis="棒＝その日の最低〜最高" note="色＝今日" />}
      {stats && boxScale && stats.n >= 7 && (
        <FactCard wide tone={DATA.hot} label="この 1 か月の最高気温の中で" answer={todayMax == null ? "今日の最高はまだ置けません" : `今日の最高は${placeWord(monthVals, r1(todayMax))}`} figure={<BoxFigure size="m" color={DATA.hot} scale={boxScale} box={{ min: stats.lo, q1: stats.q1, median: stats.median, q3: stats.q3, max: stats.hi }} target={todayMax} boxLabel="真ん中の半分" format={f1} unit={UNIT.temp} label="この 1 か月の最高気温の分布と今日" />} basis={`昨日までの観測 ${stats.n} 日`} />
      )}
    </div>
  );
}
