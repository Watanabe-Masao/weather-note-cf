// Comparison chart for the seven days around the target day.
// Line style says which day, nothing else: target solid (bars filled), comparison dashed (bars
// outlined) and lighter. Forecast days are a hatched background with 予報 at the top.
// Missing values break the line (never interpolated).

import { dayStateOf, hoursStateOf } from "../data/dayStates";
import type { DataColor } from "../design/tokens";
import { usualLightOf } from "../light";
import { useContext, useRef, useState } from "react";
import { lineTitle, othersOf } from "../lineupRead";
import { LineHeat } from "./chart/LineHeat";
import { LineFace } from "./chart/LinePane";
import { LinePlaces } from "./chart/LinePlaces";
import { placeRows } from "./chart/placeRows";
import { lineWait, useLineDays } from "./chart/useLineDays";
import { addDays, jstToday } from "../../shared/dates";
import { dayTone } from "../../shared/holidays";
import { type ChartMetric, extremeNote, graphSeries } from "../chartMetrics";
import { barLook, barPath, lineLook, RADIUS, SHAPE } from "../design/tokens";
import { Button, ForecastHatch, GraphReadout, GuideLines, guideTags, BarSample, InfoNote, LineSample, RangeSample, Segmented } from "./kit";
import type { WeatherStore } from "../data/store";
import { restTempFor } from "./restTemp";
import { seriesInsufficient } from "../compareBoardRead";
import { dateLabel, digitsOf, niceTicks, shortDay, tickLabel } from "../design/format";
import { FeelContext } from "./FeelBar";
import { BetaContext } from "../beta/settings";
import { baselineOf, useBaselineHistory } from "../beta/useBaseline";
import { useDrumPan } from "./useDrumPan";
import { PartsWeather } from "./PartsWeather";
import { dayScope, diffSentence, partnerDay } from "../dayDiff";
import { atLeastCapOf, tableCells } from "./chartDiff";
import type { Said } from "../../shared/said";
import { signedDiffText } from "./DiffText";
import { rowNameOf } from "./RowName";
import { SaidText } from "./SaidText";
import { ValueLabels } from "./ValueLabels";
import { comparable } from "../../shared/availability";
import { todayAnswerSays } from "../todayAnswer";
import { formatNumber, roundJma } from "../../shared/numbers";
import { useHidden, useLook } from "./chart/chartPrefs";
import { COLORS, type Point, RangeBars, rangeWidth, runsOf, Spread } from "./chart/ChartMarks";
import { ChartNotes } from "./chart/ChartNotes";
import { ChartChips } from "./chart/ChartChips";
import { useChartRoom } from "./chart/useChartRoom";
import { BUFFER, useScrub } from "./chart/useScrub";
import { DayTiles, LineDates, TargetLines } from "./chart/LineMarks";
import { type LineProp, LineSize, paneOf } from "./chart/LineSize";
import { lineAtOf } from "../lineup";

interface Props {
  store: WeatherStore | null;
  station: string;
  target: string;
  /** Comparison day for each target day (null when it has none). */
  partner: (date: string) => string | null;
  metric: ChartMetric;
  /** Drawing height: the graph grows with the sheet. */
  height?: number;
  /** Tap on a day (its column, bars, points or dates): open that day's hours. */
  onPickDay?: (date: string) => void;
  /** Swipe sideways: the graph follows the finger and moves the selected day by whole days. */
  onShiftDays?: (days: number) => void;
  /** Switch 日なた ↔ 日かげ (the shared setting). The 肌感 chip cycles 日なた → 日かげ → オフ. */
  onToggleSun?: () => void;
  /** 見ている日の呼び方（今日・明日・昨日・対象日、11/29）：値の表の列の頭。 */
  roleOf?: (day: string) => string;
  /** 差の 1 文で比べる相手（前年・先週・1週前…、日付を選んだときは null）。 */
  nounOf?: (day: string) => Said | null;
  /** 画面の上に今日の答え（src/todayAnswer.ts）が出ているとき、その相手の日（出ていなければ null）。同じ差の 1 文をここで言わない（todayAnswerSays）。 */
  todayAnswered?: string | null;
  /** 並べる（src/lineup.ts）：横の並びを、毎日でなく下の表の並びにする。続きの日でないので線でつながず、1 日ずつ離した棒にする。対象日の値は横に通す帯か線。 */
  line?: LineProp | null;
  /** 並べるで、押した日の時間帯を開く。 */
  onOpenHours?: (date: string) => void;
}
// Bottom: two rows of dates (the target days, then their comparison days).
const PAD = { left: 34, right: 10, top: 14, bottom: 44 };
/** The band under the plot with one row of dates (the comparison days are the same dates). */
const DATE_ROW_ONE = 26;
/** Height of one row of small numbers under the plot (spread, rain chance, snow). */
const UNDER_ROW = 13;

/**
 * Items that can be drawn as each day's range (幅): which series are its top, bottom and mean, and the
 * colours from top to bottom. 気温 (最高〜最低) and 視程 (最大〜最小, 2026-11-22 渡辺さん「UIはできるだけ揃えたい」).
 */
const RANGE: Partial<Record<ChartMetric["id"], { top: string; bottom: string; mean: string; meanName: string; from: DataColor; to: DataColor; what: string; name: string }>> = {
  temp: { top: "max", bottom: "min", mean: "temp", meanName: "平均", from: "hot", to: "cold", what: "最高（上）から最低（下）", name: "気温" },
  visibility: { top: "visibilityMax", bottom: "visibilityMin", mean: "visibilityMedian", meanName: "中央値", from: "visibility", to: "visibility", what: "最大（上）から最小（下）", name: "視程" },
};

/** 並べるで、幅の棒にする項目（ほかは 0 からの棒）。気圧は、日別では線だけなのでここにだけ置く。 */
const LINE_RANGE: typeof RANGE = {
  ...RANGE,
  pressure: { top: "pressureMax", bottom: "pressureMin", mean: "pressure", meanName: "平均", from: "pressureHigh", to: "pressureLow", what: "最高（上）から最低（下）", name: "気圧" },
};

/** The plot is never smaller than this (a short sheet scrolls instead), nor the graph taller than MAX_SVG. */
const MIN_PLOT = 150;
const MAX_SVG = 640;

/** 表の 1 行の値と差を、読み取りの枠に渡す形に。 */
const withDiffText = ({ a, b, diff }: ReturnType<typeof tableCells>) => ({ a, b, diff: signedDiffText(diff) });

/** 並べるでは、期間を重ねる面との切り替えを上に置く。 */
export function Chart(p: Props) {
  if (!p.line) return <ChartBody {...p} />;
  return (
    <LineFace store={p.store} station={p.station} today={jstToday()} target={p.target} line={p.line} metric={p.metric}>
      <ChartBody {...p} />
      {paneOf(p.line).mark === "day" && <p className="chart-note">列を押すと、その日との差が出ます。</p>}
    </LineFace>
  );
}

function ChartBody({ store, station, target, partner, metric, height = 190, onPickDay, onShiftDays, onToggleSun, roleOf, nounOf, todayAnswered = null, line = null, onOpenHours }: Props) {
  const feel = useContext(FeelContext);
  const beta = useContext(BetaContext);
  const { shown, toggle, reset } = useHidden(metric);
  const [look, setLook] = useLook();
  // 幅: the items whose two series are one day's range (RANGE); other pairs are not drawn this way.
  const rk = (line ? LINE_RANGE : RANGE)[metric.id] ?? null;
  const range = !!rk && (!!line || look === "range");
  // 0 からの棒で描くか。並べるでは、幅の棒にしない項目の全部（湿度・風も、線でつながない）。
  const bars = line ? !range : metric.chart === "bar";
  const zero = metric.zero || (!!line && bars);
  const spreadOn = !!metric.spread && shown("spread");
  // In 幅 the bar is the 最高〜最低 itself: those two are drawn by it, whatever their chips said.
  const ranged = (key: string) => range && (key === rk!.top || key === rk!.bottom);
  const ref = useRef<HTMLDivElement>(null);
  const { w, fit } = useChartRoom(ref);

  // Seven visible days plus a buffer on each side; index BUFFER is the first visible day.
  const slots = line && Array.from({ length: 7 + 2 * BUFFER }, (_, i) => line.lineup.slots[lineAtOf(line.lineup) + i - 3 - BUFFER] ?? null);
  const days: (string | null)[] = slots ? slots.map((x) => x?.date ?? null) : Array.from({ length: 7 + 2 * BUFFER }, (_, i) => addDays(target, i - 3 - BUFFER));
  // 列の日と組になる日。並べるでは、どの列も対象日。
  const mate = (d: string | null) => (slots ? target : d && partner(d));
  const typeOf = (d: string | null | undefined) => (d ? store?.getDay(station, d).row?.type : undefined);
  // β: the days before each drawn day, for the 最近の基準 line (only while that line is on).
  const wantsBaseline = beta.enabled && metric.series.some((s) => s.history === "baseline") && shown("baseline");
  useBaselineHistory(store, station, wantsBaseline ? [...days, ...days.map(mate)] : [], "chart-baseline");
  // The left margin holds the labels of the rows under the plot (寒暖差, 明るい, いつも比) whole:
  // never narrower than the axis needs, wider when a label is longer (いつも比 was cut to つも比).
  const underWords = [...(metric.id === "temp" ? ["寒暖差"] : []), ...(metric.under ?? []).map((r) => r.label)];
  const frame = { ...PAD, left: Math.max(PAD.left, 12 + 11 * Math.max(0, ...underWords.map((l) => l.length))) };
  const step = (w - frame.left - PAD.right) / 7;
  const bw = rangeWidth(step, !!slots);
  const xOf = (i: number) => frame.left + step * (i - BUFFER + 0.5);
  // Long press (or mouse hover) scrubs: a guide follows the finger and the card above reads that day.
  const scrubbing = useRef(false);
  const pan = useDrumPan(ref, step, onShiftDays, () => scrubbing.current);
  const { scrub, scrubbedAt } = useScrub(ref, scrubbing, step, frame.left);

  const read = (date: string | null, s: ChartMetric["series"][number]): { v: number | null; forecast: boolean } => {
    if (!date) return { v: null, forecast: false };
    if (s.history === "usualLight") return { v: usualLightOf(store, station, date), forecast: store?.getDay(station, date).row?.type === "forecast" };
    if (s.history === "baseline") {
      const b = baselineOf(store, station, date, beta.alpha);
      return { v: b?.value ?? null, forecast: !!b?.forecastMixed };
    }
    const day = store?.getDay(station, date);
    const hours = store?.getHours(station, date).rows ?? null;
    return { v: s.value(day?.row, hours, feel, station), forecast: day?.row?.type === "forecast" };
  };

  // β lines (最近の基準) only for a logged-in person.
  const lines = graphSeries(metric).filter((s) => beta.enabled || s.history !== "baseline");
  const all = lines.flatMap((s) => [
    { s, compare: false, points: days.map((d, i): Point => ({ x: xOf(i), ...read(d, s) })) },
    { s, compare: true, points: days.map((d, i): Point => ({ x: xOf(i), ...read(mate(d), s) })) },
  ]);
  const series = all.filter(({ s }) => ranged(s.key) || shown(s.key));
  // What is drawn as lines (and dots): in 幅, everything but 最高・最低.
  const lineSeries = series.filter(({ s }) => !ranged(s.key));
  // 列に描く物。並べるでは、対象日は列ごとに描かず、横に通す線（TargetLines）にする。
  const marks = (bars ? series : lineSeries).filter((x) => !slots || (!x.compare && (bars || !x.s.thin)));
  const pick = (key: string, compare: boolean) => all.find((x) => x.s.key === key && x.compare === compare)!;

  // Rows of small numbers under the plot: the spread (temperature), rain chance and snow (rain).
  const under: { label: string; cells: string[]; muted?: boolean }[] = [];
  const cell = (date: string | null, key: string) => {
    const s = metric.series.find((x) => x.key === key)!;
    return read(date, s).v;
  };
  if (spreadOn) {
    const gap = (compare: boolean, i: number) => {
      const a = pick("max", compare).points[i].v;
      const b = pick("min", compare).points[i].v;
      // From the values as shown (one decimal each), so 最高 − 最低 on screen adds up.
      return a == null || b == null ? "—" : formatNumber(roundJma(a, 1) - roundJma(b, 1), 1);
    };
    under.push({ label: "寒暖差", cells: days.map((d, i) => (d ? gap(false, i) : "")) });
    if (!slots) under.push({ label: "", cells: days.map((_, i) => gap(true, i)), muted: true });
  }
  for (const row of metric.under ?? []) {
    const own = days.map((d) => cell(d, row.key));
    const other = row.compare && !slots ? days.map((d) => cell(mate(d), row.key)) : [];
    if (row.onlyWhenAny && ![...own, ...other].some((v) => v != null && v > 0)) continue;
    const text = (v: number | null) => (v == null ? "" : row.format(v));
    under.push({ label: row.label, cells: own.map(text) });
    if (row.compare && !slots) under.push({ label: "", cells: other.map(text), muted: true });
  }
  // One row of dates when every comparison day is the same date (前年同日): the second row would
  // repeat the first; which year it is, the card says. Otherwise both rows (前週, 前年同曜日, custom).
  const oneDateRow = !slots && days.slice(BUFFER - 1, BUFFER + 8).every((d) => {
    const p = mate(d);
    return !p || p.slice(5) === d?.slice(5);
  });
  const dateBand = oneDateRow ? DATE_ROW_ONE : PAD.bottom;
  const bottom = dateBand + (under.length ? under.length * UNDER_ROW + 4 : 0);
  // The rows of numbers add to the height, so the plot keeps its size however many there are — unless
  // the sheet's room is measured (`fit`): then the whole graph takes that room, never less than MIN_PLOT.
  const H = fit != null ? Math.max(MIN_PLOT + (bottom - dateBand), Math.min(MAX_SVG, fit)) : height + (bottom - dateBand);

  // The axis fits the seven days shown and one beside each (what a swipe of a day reveals): the days
  // drawn further out for a long swipe would stretch it (a cold day four days off once took the
  // axis to 0 and left a third of the graph empty).
  // 量の棒（降水・日照など）は見えている 7 日だけで決める（12/10 渡辺さん A）：日による差が大きく、見えない隣の日の大雨
  // （80mm）が目盛りを決めると、見ている日の棒がつぶれる（12/10 22:46 の画面）。線は今までどおり隣の日まで。
  const edge = bars || slots ? 0 : 1;
  const values = series
    .flatMap((x) => x.points.filter((_, i) => i >= BUFFER - edge && i <= BUFFER + 6 + edge).map((p) => p.v))
    .filter((v): v is number => v != null);
  let lo = values.length ? Math.min(...values) : 0;
  let hi = values.length ? Math.max(...values) : 1;
  if (zero) lo = 0;
  const nothing = metric.emptyNote && !values.some((v) => v > 0);
  // Room for the value labels above the highest point and below the lowest (SHAPE.valueLabel),
  // as a share of the plot's height, so a label is never cut by the frame.
  const labelled = (metric.chart === "line" || !!slots) && series.some(({ s }) => slots || s.valueLabel);
  const plotH = H - PAD.top - bottom;
  const room = labelled ? ((hi - lo) * (SHAPE.valueLabel.below + 2)) / Math.max(1, plotH - 2 * (SHAPE.valueLabel.below + 2)) : 0;
  // A little room beyond the values (the labels' room when there are labels); the round ticks widen
  // it further. 12% here as well used to tip the axis a whole step lower (0 to 30 for 7 to 26 ℃).
  const pad = Math.max((hi - lo) * 0.04, metric.unit === "℃" ? 0.5 : 0.25, room);
  if (lo !== 0) lo -= pad;
  // 並べるの棒は、いちばん高い棒の上にも数を置く（上限のある項目は上限まで）。
  hi = metric.max ?? hi + pad;
  // Round ticks, widened to whole steps (a fixed top such as 100% stays).
  const nice = niceTicks(lo, hi, 5);
  if (metric.max == null) hi = nice.hi;
  lo = zero ? Math.max(0, nice.lo) : nice.lo;
  const ticks = nice.ticks.filter((t) => t >= lo - 1e-9 && t <= hi + 1e-9);
  const yOf = (v: number) => PAD.top + ((hi - v) * (H - PAD.top - bottom)) / (hi - lo);
  const shownIndex = scrub ?? BUFFER + 3;
  // 読み取りの表は、いつも左が対象日、右が比べる日。並べるでは、触れた列（ふだんは真ん中）が右。
  const shownDay = slots ? target : days[shownIndex]!;
  const shownPartner = slots ? days[shownIndex] : mate(shownDay);
  /** その線の、対象日の値と比べる日の値。 */
  const pair = (key: string) => [pick(key, !!slots).points[shownIndex].v, pick(key, !slots).points[shownIndex].v] as const;
  // 観測の方法が違う日どうし（高知の視程は 2020-02-03 に目視から自動に。当日は混ざる）：表と1文は差を言わない（12/4 19:51 渡辺さん）。
  const apart = !!shownPartner && !comparable(metric.id, shownDay, shownPartner);
  // 時間から出す日の最高・最低（気圧・視程）の添え書き（12/4 16:30 渡辺さん、chartMetrics の extremeNote）：今日は観測が
  // そろうまで空のまま理由を 1 行、20〜23 時間の観測から出した値には「観測できた範囲」。
  const obsNotes = (() => {
    if (metric.id !== "pressure" && metric.id !== "visibility") return [];
    const today = jstToday();
    const of = (d: string | null) => (d ? extremeNote(store?.getHours(station, d).rows ?? null, metric.id, d, today) : null);
    const na = of(shownDay);
    const nb = of(shownPartner);
    const out: string[] = [];
    for (const n of [na, nb]) if (n?.kind === "waiting" && !out.includes(n.text)) out.push(n.text);
    const part = [
      na?.kind === "partial" ? `${roleOf?.(shownDay) || "対象"} ${na.hours}時間` : null,
      nb?.kind === "partial" && shownPartner ? `${shortDay(shownPartner, shownDay)} ${nb.hours}時間` : null,
    ].filter((x): x is string => !!x);
    if (part.length) out.push(`観測できた範囲の値です（${part.join("・")}）。`);
    return out;
  })();

  // 並べるの読み取り：ふだんは、並べた日の全体の中での対象日の位置。列を押すと、その日との差（下の GraphReadout）。
  const [detail, setDetail] = useState(false);
  const setDays = line ? othersOf(line.lineup, target) : [];
  // 日照の線は日ごとの表の値なので、時間ごとは要らない。
  const setHours = !!metric.needsHours && metric.id !== "light";
  const heat = !!line && !detail && paneOf(line).mark === "hours";
  useLineDays(store, station, heat ? [target, ...setDays] : setDays, setHours || heat);
  const places = () => placeRows({
    store, station, target, days: setDays, feel, metric,
    keys: lines.filter((s) => !s.thin && s.key !== "feel" && !s.history && (ranged(s.key) || shown(s.key))).map((s) => s.key),
    spread: range && metric.id !== "visibility" ? { top: rk!.top, bottom: rk!.bottom, label: metric.spread ?? "1日の幅" } : null,
  });
  const rowsOfPlace = line && !detail ? places() : null;

  // 触れた日の値の札と、その置き場。
  const guides = scrub == null ? [] : series
      .filter((x) => !x.compare && !x.s.thin)
      .flatMap(({ s, points }) => {
        const v = points[scrub]!.v;
        return v == null ? [] : [{ y: yOf(v), color: COLORS[s.tone], label: formatNumber(v, digitsOf(s.unit ?? metric.unit)) }];
      });
  const tagYs = guideTags(guides, PAD.top, H - bottom).map((t) => t.ty);
  const placeCard = rowsOfPlace && (
    <LinePlaces
      title={lineTitle(target, line!.lineup, line!.state.mode, dateLabel)}
      size={<LineSize line={line!} />}
      rows={rowsOfPlace}
      {...lineWait(store, station, setDays, setHours)}
      missing={setDays.length - Math.max(0, ...rowsOfPlace.map((r) => r.others.length))}
    />
  );
  const markPick = line && !detail && (
    <div className="chart-look">
      <Segmented label="図の見せ方" value={paneOf(line).mark} options={[{ id: "hours", label: "時刻ごと" }, { id: "day", label: "一日の値" }]} onChange={(mark) => line.onPane({ ...paneOf(line), mark })} />
    </div>
  );
  // 濃淡の図は、棒の図の横の動き（useDrumPan・触れて読む）の外に置く：横になぞると図だけが送られ、表の日は動かない。
  if (heat)
    return (
      <>
        <div ref={ref} className="chart">{placeCard}{markPick}</div>
        <LineHeat store={store} station={station} target={target} line={line!} metric={metric} />
      </>
    );
  return (
    <>
    <div ref={ref} className="chart">
      {nothing && <p className="chart-note">{metric.emptyNote}</p>}
      {!series.length && (
        <p className="chart-note">
          表示する線がありません。
          <Button kind="quiet" size="sm" onClick={reset}>
            元に戻す
          </Button>
        </p>
      )}
      {metric.forecastOnly && <p className="chart-note">予報の日だけの値です（過去の日にはありません）</p>}
      {placeCard}
      {markPick}
      {line && detail && (
        <div className="lp-back">
          <Button size="sm" onClick={() => setDetail(false)}>‹ 全体の中の位置</Button>
          {shownPartner && onOpenHours && <Button size="sm" onClick={() => onOpenHours(shownPartner)}>{shortDay(shownPartner, target)} の時間帯</Button>}
        </div>
      )}
      {!rowsOfPlace && <GraphReadout
        live={scrub != null}
        unit={metric.unit}
        title={dateLabel(shownDay)}
        // 列の頭（11/29）：見ている日は「今日」など、比べる日は曜日つき（年は違う年だけ）。
        dates={{ a: roleOf?.(shownDay), b: shownPartner ? shortDay(shownPartner, shownDay) : undefined }}
        lead={(() => {
          if (!shownPartner) return null;
          const first = series.find((x) => !x.compare && !x.s.thin && x.s.key !== "feel");
          if (!first) return null;
          // 今日の答え（画面の上）がもう言っている差は、ここで 2 回目を言わない（表の数は残す。12/17 段3 の重なり）。
          if (todayAnswered && todayAnswerSays(jstToday(), shownDay, shownPartner, first.s.key, todayAnswered)) return null;
          const [a, b] = pair(first.s.key);
          // 読み込み中の側があれば、差の文は出さない（「確認できず」は、読み終わって値が無いときだけ。全体レビュー C-05）。
          const loadingOf = (d: string) => dayStateOf(store, station, d) === "loading" || (!!metric.needsHours && hoursStateOf(store, station, d) === "loading");
          if ((a == null && loadingOf(shownDay)) || (b == null && loadingOf(shownPartner))) return null;
          // 並べるで触れているときは、真ん中の日の呼び名（前年など）でなく、触れた日の日付で呼ぶ。
          const who = (slots && scrub != null ? null : nounOf?.(shownDay)) ?? partnerDay(shownPartner, shownDay);
          const unit = first.s.unit ?? metric.unit;
          const digits = digitsOf(unit);
          const today = jstToday();
          const scope = dayScope(store?.getDay(station, shownDay).row, station, first.s.key, { a, b, digits, day: shownDay, today, rest: restTempFor(store, station, shownDay, today) }); // 今日ここまで・予報のまま（K4-01）
          const cap = atLeastCapOf(metric.id);
          // 上限のある項目（視程）は「最小視程」のように項目の名前まで言う（12/4 レビューの言い方）。
          // 資料不足（「]」）の値からは差の文を作らない（DS-10、12/12 渡辺さん）。
          const ins = seriesInsufficient(store?.getDay(station, shownDay).row, first.s.key) || seriesInsufficient(store?.getDay(station, shownPartner).row, first.s.key);
          const said = diffSentence({ key: first.s.key, unit, digits, a, b, scope, who, cap, apart, insufficient: ins });
          return said && <SaidText said={said} />;
        })()}
        rows={series
          .filter((x) => !x.compare && !x.s.thin)
          .map(({ s }) => {
            const [a, b] = pair(s.key);
            const d = digitsOf(s.unit ?? metric.unit);
            return {
              key: s.key,
              label: s.key === "feel" ? (feel.sun ? "肌感（日なた）" : "肌感（日かげ）") : rowNameOf(store, station, shownDay, s),
              color: COLORS[s.tone],
              // 肌感 is an index, not a temperature (D18): no ℃ on its row.
              ...(s.key === "feel" ? { unit: "" } : {}),
              // 桁は項目ごとに 1 つ、出どころで変えない（src/sourceTag.ts dayText、11/29）。
              // 上限のある項目（視程）は、上の 1 文と同じ判定で「20以上」「不明」「+7.9以上」（12/4 レビュー）。
              // 観測の方法が違う日どうし（視程の目視と自動）は、値を残して差だけ「比べられない」（12/4 19:51 渡辺さん）。
              // 資料不足（「]」）は値に札、差は出さない（DS-10、12/12）。
              ...withDiffText(tableCells(a, b, d, atLeastCapOf(metric.id), {
                unit: s.unit ?? metric.unit,
                apart,
                insufficient: { a: seriesInsufficient(store?.getDay(station, shownDay).row, s.key), b: !!shownPartner && seriesInsufficient(store?.getDay(station, shownPartner).row, s.key) },
              })),
            };
          })}
        footer={
          <>
            {obsNotes.map((t) => (
              <p key={t} className="chart-note">
                {t}
              </p>
            ))}
            <PartsWeather store={store} station={station} date={shownDay} partner={shownPartner} />
          </>
        }
      />}
      {rk && !slots && (
        <div className="chart-look">
          <Segmented
            label={`${rk.name}の見せ方`}
            value={look}
            options={[
              { id: "line", label: "線" },
              { id: "range", label: "幅" },
            ]}
            onChange={setLook}
          />
        </div>
      )}
      <svg width={w} height={H} role="img" aria-label={`${metric.title ?? metric.label}の${slots ? "並べた" : "日別"}グラフ${range ? `（${rk!.what}の幅）` : ""}`}>
        {/* centre day */}
        <defs>
          <ForecastHatch id={`fc-${metric.id}`} />
          <clipPath id={`plot-${metric.id}`}>
            <rect x={frame.left - (slots ? 0 : 4)} y={0} width={w - frame.left - PAD.right + (slots ? 0 : 8)} height={H} />
          </clipPath>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={frame.left} x2={w - PAD.right} y1={yOf(t)} y2={yOf(t)} className="chart-grid" />
            {/* 触れた日の値の札が乗る目盛りは、札にゆずる（HourCompare と同じ）。 */}
            {!tagYs.some((y) => Math.abs(yOf(t) - y) < 13) && (
              <text x={frame.left - 6} y={yOf(t) + 4} className="chart-tick" textAnchor="end">
                {tickLabel(t)}
              </text>
            )}
          </g>
        ))}
        {/* The unit once, above the axis. */}
        <text x={2} y={PAD.top - 6} className="chart-unit">
          {metric.unit === "h" ? "時間" : metric.unit}
        </text>

        <g clipPath={`url(#plot-${metric.id})`}>
        {slots && (
          <TargetLines
            band={range ? [pick(rk!.top, true).points[0].v, pick(rk!.bottom, true).points[0].v] : null}
            items={series.filter((x) => x.compare && (range ? ranged(x.s.key) : !x.s.thin)).map(({ s, points }) => ({ key: s.key, v: points[0].v, color: COLORS[s.tone] }))}
            yOf={yOf}
            left={frame.left}
            right={w - PAD.right}
          />
        )}
        <g style={pan.style}>
        {/* Forecast days: hatched behind everything, 予報 over the first of them. */}
        {days.map((d, i) => {
          if (typeOf(d) !== "forecast") return null;
          const first = i === 0 || typeOf(days[i - 1]) !== "forecast";
          return (
            <g key={`fc-${d}`}>
              <rect x={xOf(i) - step / 2} y={PAD.top} width={step} height={H - PAD.top - bottom} fill={`url(#fc-${metric.id})`} className="chart-forecast" />
              {first && !slots && (
                <text x={xOf(i) - step / 2 + 4} y={PAD.top + 10} className="chart-forecast-label">
                  予報
                </text>
              )}
            </g>
          );
        })}
        {slots && <DayTiles slots={slots} xOf={xOf} step={step} top={PAD.top} bottom={H - bottom} />}
        {spreadOn && !range && <Spread top={pick("max", false).points} low={pick("min", false).points} yOf={yOf} />}
        {range && (
          <RangeBars
            width={bw}
            yOf={yOf}
            id={metric.id}
            colors={[COLORS[rk!.from], COLORS[rk!.to]]}
            target={{ max: pick(rk!.top, false).points, min: pick(rk!.bottom, false).points, mean: shown(rk!.mean) ? pick(rk!.mean, false).points : null }}
            compare={slots ? null : { max: pick(rk!.top, true).points, min: pick(rk!.bottom, true).points }}
          />
        )}

        {bars
          ? marks.map(({ s, compare, points }) =>
              points.map((p, i) =>
                p.v == null ? null : (
                  <path
                    key={`${s.key}-${compare}-${i}`}
                    d={barPath(p.x + (slots ? -bw / 2 : compare ? 1 : -step * 0.32), yOf(p.v), slots ? bw : step * 0.3, Math.max(0, yOf(0) - yOf(p.v)))}
                    {...barLook(compare ? "compare" : "target", COLORS[s.tone])}
                  />
                ),
              ),
            )
          : !slots && marks.map(({ s, compare, points }) => {
              // The rule (tokens.ts): which day by form, a second series (平均) thinner. One path per
              // unbroken run (a missing day breaks it), so the joins are round and a dash runs on.
              const look = lineLook(compare ? "compare" : "target", COLORS[s.tone], { weight: s.thin ? "minor" : "main" });
              return runsOf(points).map((run, k) => (
                <path
                  key={`${s.key}-${compare}-${k}`}
                  d={run.map((p, i) => `${i ? "L" : "M"}${p.x},${yOf(p.v!)}`).join("")}
                  fill="none"
                  stroke={look.stroke}
                  strokeWidth={look.strokeWidth}
                  strokeDasharray={look.strokeDasharray}
                  strokeLinecap={compare ? "butt" : "round"}
                  strokeLinejoin="round"
                  opacity={look.opacity}
                />
              ));
            })}
        {!bars &&
          marks.filter(({ s }) => !s.thin).map(({ s, compare, points }) =>
            points.map((p, i) =>
              p.v == null ? null : (
                <circle
                  key={`${s.key}-${compare}-dot-${i}`}
                  cx={p.x}
                  cy={yOf(p.v)}
                  r={compare ? 2.5 : slots ? 4 : 3.2}
                  fill={compare ? "var(--surface-base)" : COLORS[s.tone]}
                  stroke={slots ? "var(--surface-base)" : COLORS[s.tone]}
                  opacity={compare ? 0.75 : 1}
                />
              ),
            ),
          )}
        {(metric.chart === "line" || slots) && (
          <ValueLabels
            yOf={yOf}
            top={PAD.top}
            bottom={H - bottom}
            tagAt={slots ? -1 : days.findIndex((d) => typeOf(d) === "forecast")}
            items={series
              .filter(({ s, compare }) => !compare && (slots ? !s.thin && s.key !== "feel" && !(bars && s.valueLabel === "below") : s.valueLabel))
              .map(({ s, points }) => ({
                key: s.key,
                side: s.valueLabel === "below" && !bars ? "below" : slots ? "above" : s.valueLabel!,
                color: COLORS[s.tone],
                digits: digitsOf(s.unit ?? metric.unit),
                points,
                // In 幅 the 最低 label sits under the bar's round foot (a bar is never shorter than wide).
                // In 幅 the labels stand over the target's bar (left of the day's centre), and the 最低
                // label sits under the bar's round foot (a bar is never shorter than it is wide).
                ...(ranged(s.key) && !slots ? { dx: -bw * SHAPE.range.offset } : {}),
                ...(ranged(s.key) && s.key === rk!.bottom ? { floor: pick(rk!.top, false).points.map((p) => (p.v == null ? null : yOf(p.v) + bw)) } : {}),
              }))}
          />
        )}

        {under.map((row, k) => (
          <g key={`under-${k}`}>
            {row.cells.map((c, i) => (
              <text key={i} x={xOf(i)} y={H - bottom + 14 + k * UNDER_ROW} textAnchor="middle" className={row.muted ? "chart-spread other" : "chart-spread"}>
                {c}
              </text>
            ))}
          </g>
        ))}

        {slots ? (
          <LineDates slots={slots} target={target} xOf={xOf} y={H} />
        ) : days.map((d, i) => d && (
          <g key={d}>
            <text x={xOf(i)} y={oneDateRow ? H - 9 : H - 24} textAnchor="middle" className={`chart-x tone-${dayTone(d)}`}>
              {+d.slice(5, 7)}/{+d.slice(8)}
            </text>
            {!oneDateRow && (() => {
              // The comparison day each column is compared with (it differs from the target date
              // with 前年同曜日, 前週 or a custom pair).
              const p = mate(d);
              return p ? (
                <text x={xOf(i)} y={H - 9} textAnchor="middle" className={`chart-x partner tone-${dayTone(p)}`}>
                  {+p.slice(5, 7)}/{+p.slice(8)}
                </text>
              ) : null;
            })()}
          </g>
        ))}
        {/* Tap targets: each day's whole column, on top of everything drawn. */}
        {onPickDay &&
          days.map((d, i) => d && (
            <rect
              key={`hit-${d}`}
              className="chart-hit"
              x={xOf(i) - step / 2}
              y={0}
              width={step}
              height={H}
              onClick={() => !pan.justDragged() && performance.now() - scrubbedAt.current > 350 && (slots && setDetail(d !== target), onPickDay(d))}
              role="button"
              aria-label={`${+d.slice(5, 7)}月${+d.slice(8)}日${slots ? "との差" : "の時間帯"}を見る`}
            />
          ))}
        </g>
        
        {/* The selected day: a frame fixed in the middle (like the tables' drum) — the days slide
            through it while panning; the background is kept for 予報. */}
        <rect x={xOf(3 + BUFFER) - step / 2 + 1} y={PAD.top - 4} width={step - 2} height={H - PAD.top - bottom + 4} rx={RADIUS.md} className="chart-center" />
        </g>
        {scrub != null && (
          <GuideLines
            x={xOf(scrub)}
            top={PAD.top}
            bottom={H - bottom}
            left={frame.left}
            points={guides}
          />
        )}

        {/* Fixed labels at the left edge (they do not move with the days). */}
        {under.map((row, k) =>
          row.label ? (
            <text key={`ul-${k}`} x={frame.left - 6} y={H - bottom + 14 + k * UNDER_ROW} textAnchor="end" className="chart-spread label">
              {row.label}
            </text>
          ) : null,
        )}
        {!oneDateRow && !slots && (
          <>
            <text x={frame.left - 6} y={H - 24} textAnchor="end" className="chart-x-side">
              対象
            </text>
            <text x={frame.left - 6} y={H - 9} textAnchor="end" className="chart-x-side">
              比較
            </text>
          </>
        )}
      </svg>
      {/* Legend in the graph's own marks, on one line: which day (lines, fills or round bars), 予報.
          Everything that explains rather than names (信頼度, what a bar or a number is) is behind ⓘ. */}
      <InfoNote className="chart-key" more={<ChartNotes lined={!!slots} metric={metric} range={range ? rk!.what : null} meanName={rk?.meanName ?? "平均"} spread={spreadOn} feel={shown("feel") && lines.some((s) => s.key === "feel")} mean={!!rk && shown(rk.mean)} />}>
        <span className="line-legend">
          <span>
            {bars ? <BarSample day="target" /> : range ? <RangeSample day="target" /> : <LineSample day="target" />}
            {slots ? "並べた日" : "対象日"}
          </span>
          <span>
            {slots ? <i className={range ? "ls-target-line band" : "ls-target-line"} /> : metric.chart === "bar" ? <BarSample day="compare" /> : range ? <RangeSample day="compare" /> : <LineSample day="compare" />}
            {slots ? roleOf?.(target) || "対象日" : "比較日"}
          </span>
          <span>
            <i className="ls-forecast" />
            予報
          </span>
        </span>
      </InfoNote>
      {(lines.length > 1 || metric.spread) && (
        <ChartChips lines={lines.filter((s) => !ranged(s.key))} spread={metric.spread} spreadOn={spreadOn} shown={shown} toggle={toggle} onToggleSun={onToggleSun} />
      )}
    </div>
    </>
  );
}
