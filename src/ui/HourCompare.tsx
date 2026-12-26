// The 24 hours of one day next to its partner day, for one hourly item.
// Shared by the day detail and the sheet's 時間帯 tab, so both look and behave the same.

import { TempFallNote, useTempFall } from "./TempFallNote";
import { useContext, useEffect, useMemo, useState } from "react";
import { addDays, jstHour } from "../../shared/dates";
import { altitudeCurve, dayEdges, dayParts } from "../../shared/dayParts";
import { brightnessRatio, dayLights } from "../../shared/brightness";
import { usualLightOf } from "../light";
import { daySky, type SkyColour, stepTime } from "../../shared/sky";
import { hoursWeather } from "../../shared/dayWeather";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../data/store";
import { Button, GraphReadout, InfoButton, InfoNote, LineSample } from "./kit";
import { stormLevel } from "../../shared/storm";
import { windOf } from "../../shared/windDirection";
import { isNightAt, shownSunHours } from "../data/sun";
import { type DetailMetricId, detailMetric, formatDetail, type HourPoint, hourSeries, initialHour, lentMark, lentNote } from "../dayDetail";
import { signedDiffText } from "./DiffText";
import { averageWord, dayMaxPair, devPairDiff, fewDaysNote, hourDiff, hourValueWhy, jmaDiffCell, jmaSameHour, pairDiff } from "../hourCompareRead";
import { nowOf } from "../nowPoint";
import { DATA, lineLook } from "../design/tokens";
import { NoValue } from "./NoValue";
import { wxMissing, wxMissingDetail } from "./wxMissing";
import { type AverageWindow, AVERAGE_WINDOWS, byHourFor, daysBefore, nextWindow, WINDOW_LABEL } from "../hourAverage";
import { Priority } from "../data/plan";
import { dateLabel, shortDay } from "../design/format";
import { FeelContext, legendOf, levelName, levelRanges } from "./FeelBar";
import { levelOf, type Thresholds } from "../../shared/feel";
import { Segmented } from "./kit";
import { SunSheet } from "./lazyScreens";
import { hourOf, md } from "../../shared/forecastHistoryModel";
import { jmaNearText, useJmaTemps } from "./jmaTemps";
import { personalThresholds, useDayComfortState } from "../beta/useDayComfort";
import { feelOn } from "../feelSeason";
import { formatNumber } from "../../shared/numbers";
import { DIAMOND, HourChart, jmaLabel, type LineId } from "./hours/HourChart";
import { type BandWx, HourWeather, WX_TICKS } from "./hours/HourWeather";
import { HOUR_TONE } from "./hours/hourLook";
import { LightStrip, LightWords } from "./hours/LightStrip";
import { LegendLine } from "./hours/HourLegend";

/** Which boundaries colour the 肌感 graph: everyone's (the app's settings) or the person's (β, #118). */
type Bands = "shared" | "you";
const BANDS_KEY = "wn.hourBands";
const readBands = (): Bands => {
  try {
    return localStorage.getItem(BANDS_KEY) === "you" ? "you" : "shared";
  } catch {
    return "shared";
  }
};


interface Props {
  store: WeatherStore | null;
  station: string;
  date: string;
  other: string | null;
  metricId: DetailMetricId;
  today: string;
  /** Drawing height of the graph. */
  height?: number;
}

export function HourCompare({ store, station, date, other, metricId, today, height = 210 }: Props) {
  const settings = useContext(FeelContext);
  const metric = detailMetric(metricId);
  const hours = store?.getHours(station, date);
  const otherHours = other ? store?.getHours(station, other) : null;
  // The parts of the day and the sun's height, by the sun at this station (shared/dayParts.ts).
  const day = useMemo(() => ({ parts: dayParts(date, station), edges: dayEdges(date, station), curve: altitudeCurve(date, station, 10) }), [date, station]);
  // Before sunrise or after sunset a clear sky is drawn as the moon (the readout and the weather row).
  // Each day's own sunrise and sunset (the comparison day may be another season), for drawing a
  // clear night as the moon in the readout and the weather rows.
  // 画面の日の出入りは計算の値だけ（src/data/sun.ts shownSun、2026-11-19）。
  const sunMain = useMemo(() => shownSunHours(date, station), [date, station]);
  // The plot's left edge (its axis column), reported by the graph: the parts under it line up with it.
  const [plotLeft, setPlotLeft] = useState(34);
  const sunOther = useMemo(() => (other ? shownSunHours(other, station) : null), [other, station]);
  // 月のこよみで選んだ日の毎時の天気（11/20 渡辺さん「別の日を選んだとき、その日の天気も読み込む」）。
  // of は呼んだ時に store から読む（読み込まれると画面ごと描き直されるので、その時の分が出る）。
  const moonWeather = {
    of: (d: string) => {
      const h = store?.getHours(station, d);
      // まだ来ていない日は、この後来るなら「読み込み中」（empty）、来ないなら「無い」（none）。
      const state = h?.state === "empty" && !store?.hoursComing(station, d) ? "none" : (h?.state ?? "outside");
      return { rows: h?.rows ?? [], state };
    },
    want: (d: string | null) => store?.wantHours(station, d ? [d] : [], Priority.Visible, "moon-sheet"),
  };

  // 気温の下がりの帯（WPE M3b、12/8）：1日の気温のときだけ（比べる日があるとき・肌感のときは出さない）
  const fall = useTempFall(store, station, date, today, metricId === "temp" && !other);
  const main = useMemo(() => hourSeries(hours?.rows ?? [], metricId, settings, station), [hours, metricId, settings]);
  // 気象庁の予報（府県天気予報の3時間ごとの気温、2026-11-23）：気温のときの対象日だけ。
  const jma = useJmaTemps(station, metricId === "temp" ? date : null);
  const jmaAt = (h: number) => jmaSameHour(jma?.points ?? [], h);
  // 3時間ごとの間の時刻は、いちばん近い時刻の値を、その時刻つきで（12/1 渡辺さん：案1・いちばん近い値。14時なら「15.0（15時）」、DS-05）。
  // ずれはいつも1時間以内で、グラフで目に入る ◇ と同じ値になる。値を作り足さない（間を埋める計算はしない）。点が無ければ「—」。
  const jmaNear = (h: number) => jmaNearText(jma?.points ?? [], h);
  // 予報との差を出さない理由（12/1 渡辺さん：同じ時刻の比べではないので算出していないことを、ⓘ で明示する）。
  const [diffWhyOpen, setDiffWhyOpen] = useState(false);
  const second = useMemo(() => hourSeries(otherHours?.rows ?? [], metricId, settings, station), [otherHours, metricId, settings]);
  const air = useMemo(() => (metricId === "feel" ? hourSeries(hours?.rows ?? [], "temp", settings) : null), [hours, metricId, settings]);
  // 手前の平均 (src/hourAverage.ts): each day's own weeks before it, hour by hour. Tapping the legend
  // steps the span (1週 → 2週 → 1か月) and sets a line aside (grey); both are the person's to choose.
  const [avgWindow, setAvgWindow] = useState<AverageWindow>(readWindow);
  const [sunOpen, setSunOpen] = useState(false);
  const stepWindow = () => {
    const w = nextWindow(avgWindow);
    setAvgWindow(w);
    try {
      localStorage.setItem(WINDOW_KEY, String(w));
    } catch {
      /* not kept: fine */
    }
  };
  const [dim, setDim] = useState<Record<LineId, boolean>>({ main: false, other: false, avgMain: false, avgOther: false });
  const toggleDim = (k: LineId) => setDim((d) => ({ ...d, [k]: !d[k] }));
  // Every span's days are asked for (the month holds the week and the two weeks), so the graph's
  // axis can be set from all three spans and does not move when the span is switched.
  const LONGEST = AVERAGE_WINDOWS.at(-1)!;
  const avgDaysMain = useMemo(() => daysBefore(date, LONGEST, today), [date, LONGEST, today]);
  const avgDaysOther = useMemo(() => (other ? daysBefore(other, LONGEST, today) : []), [other, LONGEST, today]);
  const avgWanted = [...avgDaysMain, ...avgDaysOther].join(",");
  useEffect(() => {
    store?.wantHours(station, avgWanted ? avgWanted.split(",") : [], Priority.Behind, "hour-average");
  }, [store, station, avgWanted]);
  useEffect(() => () => store?.wantHours(station, [], Priority.Behind, "hour-average"), [store, station]);
  // daysBefore gives the nearest first, so a span's days are the first `w` of the month's.
  const seriesOf = (days: string[]) => days.map((d) => store?.getHours(station, d)).map((h) => (h?.state === "ready" ? hourSeries(h.rows, metricId, settings, station) : null));
  const daySeriesMain = seriesOf(avgDaysMain);
  const daySeriesOther = seriesOf(avgDaysOther);
  const averageOf = (series: (HourPoint[] | null)[], days: string[], anchor: string, w: number) => {
    const span = days.filter((d) => d >= addDays(anchor, -w)); // a prefix: nearest first
    if (!span.length) return null;
    // 視程は中央値（上限 20 で止まり、霞んだ日に引っぱられるため。2026-11-22 渡辺さん承認）、ほかは平均。
    const m = byHourFor(metricId)(series.slice(0, span.length).filter((x): x is HourPoint[] => !!x), span.length, metricId);
    return m.some((p) => p.v != null) ? m : null;
  };
  const avgMain = averageOf(daySeriesMain, avgDaysMain, date, avgWindow);
  const avgWord = averageWord(metricId);
  // 差の出し方・言葉は src/hourCompareRead.ts（段1 比べ、12/11 に移した）。
  const diffOf = (x: number | null, y: number | null) => signedDiffText(hourDiff(metricId, metric.unit, x, y));
  const avgOther = other ? averageOf(daySeriesOther, avgDaysOther, other, avgWindow) : null;
  // The axis: the days' own values and every span's averages, whichever span is shown.
  const axisExtra = AVERAGE_WINDOWS.flatMap((w) => [averageOf(daySeriesMain, avgDaysMain, date, w), other ? averageOf(daySeriesOther, avgDaysOther, other, w) : null])
    .flatMap((a) => a?.map((p) => p.v) ?? [])
    .filter((v): v is number => v != null);
  const chance = useMemo(() => hourSeries(hours?.rows ?? [], "probability", settings), [hours, settings]);
  // 明るさ for each hour 1–24 (null where the hour is missing), both days, at the station.
  // dayLights: a twilight hour's clouds come from the nearest hour of daylight when it has no weather text.
  const lightOf = (rows: WeatherRow[] | undefined) => {
    const sorted = [...(rows ?? [])].sort((x, y) => x.n - y.n);
    const byHour = new Map(dayLights(sorted, station, settings.alpha).map((l, i) => [sorted[i].n, l.index]));
    return Array.from({ length: 24 }, (_, i) => byHour.get(i + 1) ?? null);
  };
  const lightMain = useMemo(() => lightOf(hours?.rows), [hours, station]); // eslint-disable-line react-hooks/exhaustive-deps
  const lightOther = useMemo(() => lightOf(otherHours?.rows), [otherHours, station]); // eslint-disable-line react-hooks/exhaustive-deps
  // 空の色（模式, shared/sky.ts）: six 10-minute colours per hour, only for the 日照 item.
  const skyOf = (rows: WeatherRow[] | undefined) => {
    const sorted = [...(rows ?? [])].sort((x, y) => x.n - y.n);
    const byHour = new Map(daySky(sorted, station, settings.alpha).map((h) => [h.n, h.steps])); // the town's glow by 周りの様子
    return Array.from({ length: 24 }, (_, i) => byHour.get(i + 1) ?? null);
  };
  // The day's sky: the 太陽 strip under every item's graph (#151), and 明るさと空 under 日照's.
  const skyStrip = useMemo(() => skyOf(hours?.rows), [hours, station, settings.alpha]); // eslint-disable-line react-hooks/exhaustive-deps
  const skyMain = metricId === "sun" ? skyStrip : [];
  const skyOther = useMemo(() => (metricId === "sun" && other ? skyOf(otherHours?.rows) : null), [otherHours, station, metricId, other, settings.alpha]); // eslint-disable-line react-hooks/exhaustive-deps
  // The weather under each time tick (0, 3, … 24 o'clock): the hour either side of it.
  const missingWx = (rows: WeatherRow[], hs: number[]) => {
    const missing = wxMissing(rows, hs);
    return { missing, detail: wxMissingDetail(rows, hs, missing) };
  };
  // 読み取りの枠の天気（その時間だけ）。無いときの理由は下の天気の行と同じ決め方。
  const hourWx = (rows: WeatherRow[], n: number): BandWx => {
    const w = hoursWeather(rows, [n], station, 1);
    return w.text ? w : { ...w, ...missingWx(rows, [n]) };
  };
  const bandWx = useMemo(() => {
    // JMA hour n covers n−1 to n o'clock: hours h and h + 1 are the hour either side of h o'clock.
    const around = (h: number) => [h, h + 1].filter((n) => n >= 1 && n <= 24);
    // Hours carry a mean wind in records and forecasts alike (gusts only in forecasts), so an hour's
    // mark reads the mean alone: 12 m/s 強風, 20 m/s 暴風 (shared/storm.ts, the data rule).
    const tick = (rows: WeatherRow[], h: number): BandWx => {
      const winds = rows.filter((r) => around(h).includes(r.n) && typeof r.wind === "number").map((r) => r.wind as number);
      const top = winds.length ? Math.max(...winds) : null;
      const w = hoursWeather(rows, around(h), station, 1);
      return { ...w, storm: stormLevel(top, null), why: top != null ? `風速 ${formatNumber(top, 1)} m/s` : undefined, ...(w.text ? {} : missingWx(rows, around(h))) };
    };
    return {
      main: WX_TICKS.map((h) => tick(hours?.rows ?? [], h)),
      other: other ? WX_TICKS.map((h) => tick(otherHours?.rows ?? [], h)) : null,
    };
  }, [hours, otherHours, other, date, today]); // eslint-disable-line react-hooks/exhaustive-deps
  // 風速のときだけ、1時間ごとの風向（2026-11-22 渡辺さん）：天気の行の下に、風の吹いていく向きの矢印。静穏は丸。
  const windDirs = useMemo(() => {
    if (metricId !== "wind") return null;
    const of = (rows: WeatherRow[] | undefined) => Array.from({ length: 24 }, (_, i) => {
      const r = rows?.find((x) => x.n === i + 1);
      return r ? windOf(r) : null;
    });
    return { main: of(hours?.rows), other: other ? of(otherHours?.rows) : null };
  }, [metricId, hours, otherHours, other]);
  // β (#118): the person's own levels for the day, beside everyone's.
  const comfort = useDayComfortState(store, station, metricId === "feel" ? date : null, hours?.rows, "hour-bands");
  const [bandsPick, setBandsPick] = useState<Bands>(readBands);
  const pickBands = (b: Bands) => {
    setBandsPick(b);
    try {
      localStorage.setItem(BANDS_KEY, b);
    } catch {
      /* not kept: fine */
    }
  };
  // 従来版's boundaries of the day: the settings' moved by the season (#111).
  const dayFeel = feelOn(store, station, date, settings);
  const personal: Thresholds | null = metricId === "feel" && comfort.st && !comfort.hidden ? personalThresholds(comfort.st) : null;
  const bands: Bands = personal && bandsPick === "you" ? "you" : "shared";
  const isToday = date === today;
  const nowHour = jstHour();
  const [hour, setHour] = useState<number | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  // The 10-minute step within the hour (空の色): set from the strip, cleared when the graph picks an hour.
  const [step, setStep] = useState<number | null>(null);
  // 「いま」は最新の観測（src/nowPoint.ts、12/26 渡辺さん）。1 日だけを見ているときは、開いたときの読み取りもその値から。
  // 比べる日があるとき・1 時間の量（降水・日照）・肌感は、今までどおり正時どうし。
  const now = nowOf({ latest: store?.getLatest(station), date, today, item: metricId, points: main });
  const canNow = !other && now?.v != null;
  const atNow = hour == null && canNow;
  const shownHour = hour ?? (atNow ? Math.max(1, now!.hour) : initialHour(main, isToday, nowHour));
  useEffect(() => {
    setHour(null);
    setStep(null);
  }, [date]);
  const skyStep = (list: (SkyColour[] | null)[] | null) => list?.[shownHour - 1]?.[step ?? 3] ?? null;

  const at = (points: HourPoint[]) => (atNow && points === main ? now!.v : (points[shownHour - 1]?.v ?? null));
  const valueOrWhy = (v: number | null, p: HourPoint | undefined, hv: typeof hours, d: string) => {
    if (v != null) return formatDetail(v, metric) + lentMark(p);
    const why = hourValueWhy({ rows: hv?.state === "ready" ? hv.rows : [], hour: shownHour, id: metricId, date: d, today, station, dayState: store?.getDay(station, d).state ?? "empty", hoursState: hv?.state });
    return why ? <NoValue why={why} /> : formatDetail(null, metric);
  };
  // 中央値は、その時刻に値のあった日の数が期間より少ないときだけ「（5日）」と添える（記録は HourPoint の n）。
  const daysNote = fewDaysNote(metricId, [avgMain, avgOther].map((s) => s?.[shownHour - 1]?.n), avgWindow);
  // 予報の日の札の最高と線の最高（V02）：別の量なので、出どころつきで並べるだけ（差は言わない）。
  const maxOf = (d: string | null | undefined, hv: typeof hours | null | undefined) => (metricId === "temp" && d && hv?.state === "ready" ? dayMaxPair(store?.getDay(station, d).row, hv.rows) : null);
  const [mxA, mxB] = [maxOf(date, hours), maxOf(other, otherHours)];
  // 片側だけ札が気象庁の予報のとき、もう片側は空白（値が無いのではなく、並べる物が無い。行の高さは保つ）。
  const mx = (p: typeof mxA, k: "tag" | "line") => (p ? formatNumber(p[k], 1) : "\u00a0");
  /** 読んでいる時刻（「いま」は 14:20 なら 14.33）と、正時の値を「いま」の横に置くときに添える時刻。 */
  const readAt = atNow ? now!.t : shownHour;
  const hourMark = atNow && now!.t !== shownHour ? `（${shownHour}時）` : "";
  const jmaCell = jmaDiffCell({ observed: at(main), forecastHour: !atNow && !!main[shownHour - 1]?.forecast, jmaSame: jmaAt(readAt), jmaNear: jmaNear(readAt), unit: metric.unit });
  // Same month and day a year apart would read "11/10" twice: the comparison day keeps its year.
  const mainLabel = dateLabel(date, { weekday: false });
  // Another year as 'YY (as in the summary line), so the title fits beside the column heads.
  const otherLabel = other ? shortDay(other, date) : "";
  const tone = HOUR_TONE[metricId];
  const color = DATA[tone];

  return (
    <div className="hour-compare" style={{ ["--plot-left" as string]: `${plotLeft}px` }}>
      {/* The hour's values above the graph, in the card every graph uses. 何の値かを1行で（12/1 渡辺さん：見出しが無く分かりにくい）。 */}
      <p className="chart-key-note hc-readout-cap">グラフの時刻の値（なぞると変わる）</p>
      <GraphReadout
        single={!other}
        live={scrubbing}
        unit={metric.unit === "h" || metric.unit === "肌感" ? "" : metric.unit}
        title={atNow ? now!.at : `${shownHour}時`}
        dates={{ a: mainLabel, b: other ? otherLabel : undefined }}
        rows={[
          {
            key: "main",
            label: metric.label,
            color,
            // 観測の時間で予報から借りた値（日射）は「＊」：測った値ではない（下の注記、12/4 潜在バグ監査 B）。
            // 値が無い時刻は「—」でなく無いわけの印（状態の見せ方 S9、正本 whyMissing、12/12）。
            a: valueOrWhy(at(main), atNow ? undefined : main[shownHour - 1], hours, date),
            b: other ? valueOrWhy(at(second), second[shownHour - 1], otherHours ?? undefined, other) : "—",
            diff: signedDiffText(pairDiff(!!other, metricId, metric.unit, at(main), at(second))),
          },
          // 気象庁の予報（3時間ごと。間の時刻はいちばん近い時刻の値を時刻つき、DS-05）と、観測との差（同じ時刻の値があって観測のある時刻だけ。
          // 時刻の違う値どうしは比べない。予報の時間どうしも比べない）。
          ...(jma?.slot
            ? [
                { key: "jma", label: "気象庁の予報", color, a: jmaNear(readAt), b: "—", diff: "" },
                {
                  key: "jmaDiff",
                  label: "予報との差",
                  number: jmaCell.kind === "diff",
                  a:
                    jmaCell.kind === "diff" ? (
                      signedDiffText(jmaCell.diff)
                    ) : jmaCell.kind === "why" ? (
                      // 予報は近い時刻の値（時刻が違う）：差は出さず、ⓘ で理由を（DS-05）。
                      <span className="ro-why">
                        —
                        <InfoButton open={diffWhyOpen} onToggle={() => setDiffWhyOpen(!diffWhyOpen)} what="予報との差を出さない理由" />
                      </span>
                    ) : (
                      "—"
                    ),
                  b: "—",
                  diff: "",
                },
              ]
            : []),
          ...(mxA || mxB
            ? [
                { key: "tagMax", label: "最高・気象庁", color: "var(--ink-secondary)", a: mx(mxA, "tag"), b: other ? mx(mxB, "tag") : "\u00a0", diff: "" },
                { key: "lineMax", label: "線の山・毎正時", color: "var(--ink-secondary)", a: mx(mxA, "line"), b: other ? mx(mxB, "line") : "\u00a0", diff: "" },
              ]
            : []),
          // The same hour over each day's own weeks before it, and how far the day is from that.
          ...(avgMain || avgOther
            ? [
                {
                  key: "avg",
                  // 中央値のときは、その時刻の値があった日の数も（そろっていないときだけ、例「5日」）。
                  label: `${other ? `手前${WINDOW_LABEL[avgWindow]}の` : WINDOW_LABEL[avgWindow]}${avgWord}${hourMark}${daysNote}`,
                  // Read as numbers: in the secondary ink (the reference line's own colour is drawn faint, #241).
                  color: "var(--ink-secondary)",
                  a: avgMain ? formatDetail(at(avgMain), metric) : "—",
                  b: avgOther ? formatDetail(at(avgOther), metric) : "—",
                  diff: avgMain && avgOther ? diffOf(at(avgMain), at(avgOther)) : "",
                },
                // 「いま」の値と正時の平均は時刻が違うので、差の欄は出さない（DS-05）。なぞって正時を選べば出る。
                ...(hourMark ? [] : [{
                  key: "dev",
                  label: other ? `手前${WINDOW_LABEL[avgWindow]}との差` : `${WINDOW_LABEL[avgWindow]}${avgWord}との差`,
                  a: (avgMain && diffOf(at(main), at(avgMain))) || "—",
                  b: (avgOther && diffOf(at(second), at(avgOther))) || "—",
                  // 視程で 20（以上）がからむと、ずれの差は分からない。
                  diff: avgMain && avgOther ? signedDiffText(devPairDiff(metricId, metric.unit, at(main), at(avgMain), at(second), at(avgOther))) : "",
                }]),
              ]
            : []),
          // The weather of the shown hour (#: 時間帯の天気), both days. Faint = estimated.
          {
            key: "wx",
            label: `天気${hourMark}`,
            // 理由の印は下の天気の行と同じ決め方（12/2：上が「欠測」・下が「まだ」と食い違った）。
            a: <HourWeather w={hourWx(hours?.rows ?? [], shownHour)} night={isNightAt(shownHour - 0.5, sunMain)} />,
            b: other ? <HourWeather w={hourWx(otherHours?.rows ?? [], shownHour)} night={!!sunOther && isNightAt(shownHour - 0.5, sunOther)} /> : "—",
          },
          // 日照の言葉（明るさ・外に出たとき・空）は、読み取りの枠ではなく「明るさと空」の帯の下に（2026-11-18、LightWords）。
          ...(metricId === "feel" && personal
            ? [
                // The level of the shown hour: everyone's, and the person's (β).
                {
                  key: "level",
                  text: true,
                  label: "あなたの段",
                  unit: "",
                  // The person's levels are of the shown day (対象) only.
                  a: at(main) == null ? "—" : `${levelName(levelOf(at(main)!, { ...settings, thresholds: personal }), settings.scale)}（従来版 ${levelName(levelOf(at(main)!, dayFeel), settings.scale)}）`,
                  b: "—",
                },
              ]
            : []),
          ...(metricId === "rain" && chance.some((p) => p.v != null)
            ? [{ key: "chance", label: "降水確率", color: DATA.rain, unit: "%", a: at(chance) == null ? "—" : String(Math.round(at(chance)!)) }]
            : []),
        ]}
        footer={lentMark(main[shownHour - 1]) || (other && lentMark(second[shownHour - 1])) ? <small className="muted">{lentNote(metric)}</small> : undefined}
      />
      {diffWhyOpen && jma?.slot && (
        <p className="info-more">
          予報との差は、同じ時刻の気象庁の予報と観測があるときだけ出します。気象庁の予報は3時間ごと（0・3・6…時）なので、間の時刻は近い時刻の予報を時刻つきで見せていますが、時刻の違う値どうしは比べず、差は算出していません。
        </p>
      )}

      <div className="hour-chart-wrap">
      <HourChart
        metricId={metricId}
        main={main}
        second={other ? second : null}
        air={air}
        avgMain={avgMain}
        avgOther={avgOther}
        jma={jma?.points}
        axisExtra={axisExtra}
        dim={dim}
        ranges={levelRanges(bands === "you" && personal ? personal : dayFeel.thresholds, settings.scale)}
        guides={bands === "you" ? dayFeel.thresholds : undefined}
        sun={sunMain}
        day={day}
        now={now}
        atNow={atNow}
        canNow={canNow}
        hour={shownHour}
        onHour={(h) => {
          setHour(h);
          setStep(null);
        }}
        onScrub={setScrubbing}
        height={height}
        color={color}
        bandWx={bandWx}
        windDirs={windDirs}
        sky={skyStrip}
        otherSun={sunOther}
        onPlotLeft={setPlotLeft}
        bandDates={[date, other ?? null]}
        onSun={() => setSunOpen(true)}
        {...(fall.kind === "result" ? { fallBands: fall.bands } : {})}
      />
      {sunOpen && <SunSheet date={date} station={station} hour={shownHour} sky={skyStrip} alpha={settings.alpha} rows={hours?.rows} weather={moonWeather} onClose={() => setSunOpen(false)} />}
      <HourStatus state={hours?.state} error={hours?.error} onRetry={() => store?.retryDay(station, date)} />
      </div>

      {metricId === "sun" && (
        <LightStrip
          words={
            <LightWords
              rows={[
                { key: "main", day: other ? "対象" : mainLabel, light: lightMain[shownHour - 1], sky: skyStep(skyMain) },
                ...(other ? [{ key: "other", day: "比較", light: lightOther[shownHour - 1], sky: skyStep(skyOther) }] : []),
              ]}
              ratio={other ? brightnessRatio(lightMain[shownHour - 1], lightOther[shownHour - 1]) : ""}
              time={stepTime(shownHour, step ?? 3)}
            />
          }
          hasOther={!!other}
          skyMain={skyMain}
          skyOther={other ? skyOther : null}
          shownHour={shownHour}
          step={step}
          onPick={(h, k) => {
            setHour(h);
            setStep(k);
          }}
          usual={{ main: usualLightOf(store, station, date), other: other ? usualLightOf(store, station, other) : null }} />
      )}

      {metricId === "feel" && comfort.st && (
        <div className="hour-bands">
          {comfort.hidden ? (
            <p className="basis-note">あなた（β）の段は、今日の最初の記録の後に出ます。</p>
          ) : (
            <>
              <Segmented
                label="段の色"
                value={bands}
                onChange={pickBands}
                options={[
                  { id: "shared", label: "従来版の段" },
                  { id: "you", label: "あなたの段（β）" },
                ]}
              />
              {bands === "you" && personal && (
                <p className="basis-note">
                  色はあなたの記録から学んだ段（ちょうどよい＝涼しい〜暖かい {formatNumber(personal[1], 1)}〜{formatNumber(personal[4], 1)}）。点線は従来版の境目（同じく {dayFeel.thresholds[1]}〜{dayFeel.thresholds[4]}、季節で動く）。β は検証中の計算です。
                </p>
              )}
            </>
          )}
        </div>
      )}
      {metricId === "feel" && (
        <p className="level-legend">
          {legendOf(settings.scale).map(({ label, color }) => (
            <span key={label}>
              <i style={{ background: color }} />
              {label}
            </span>
          ))}
        </p>
      )}
      {/* 気象庁の予報の凡例は、線の凡例とは別の行に：線の凡例・平均・ⓘ の1列（2026-11-18）を崩さない。 */}
      {jma?.slot && (
        <p className="line-legend jma-legend">
          <span className="ls-jma-item">
            <svg className="ls-jma" viewBox="-6 -6 12 12" aria-hidden>
              <path d={DIAMOND(4)} style={{ stroke: color }} />
            </svg>
            {jmaLabel(jma.slot, date)}
          </span>
        </p>
      )}
      {/* 凡例と ⓘ は1行に（2026-11-18：ⓘ が1行だけ離れていた）。開いた説明はその下に全幅で。 */}
      <div className={other ? "legend-row" : "legend-row one"}>
      <p className="line-legend">
        {/* A tap on a line's name sets it aside (grey) or brings it back (design engine: dimmed lines keep their form). */}
        <LegendLine on={!dim.main} onToggle={() => toggleDim("main")} look={lineLook("target", color, { dimmed: dim.main })} label={other ? `対象 ${mainLabel}` : mainLabel} />
        {other && <LegendLine on={!dim.other} onToggle={() => toggleDim("other")} look={lineLook("compare", color, { dimmed: dim.other })} label={`比較 ${otherLabel}`} />}
        {avgMain && (
          <LegendLine on={!dim.avgMain} onToggle={() => toggleDim("avgMain")} look={lineLook("target", color, { kind: "reference", dimmed: dim.avgMain })} label={other ? "対象の手前" : "手前"} />
        )}
        {avgOther && (
          <LegendLine on={!dim.avgOther} onToggle={() => toggleDim("avgOther")} look={lineLook("compare", color, { kind: "reference", dimmed: dim.avgOther })} label="比較の手前" />
        )}
        <span>
          <i className="ls-forecast" />
          予報
        </span>
        <button className="avg-window" onClick={stepWindow} aria-label={`${avgWord}の期間（今は手前${WINDOW_LABEL[avgWindow]}）。押すと切り替え`}>
          {avgWord} <b>{WINDOW_LABEL[avgWindow]}</b>
          <span className="steps" aria-hidden>
            {AVERAGE_WINDOWS.map((w) => (
              <i key={w} className={w === avgWindow ? "on" : undefined} />
            ))}
          </span>
        </button>
        {metricId === "feel" && (
          <span>
            <LineSample look={lineLook("target", "", { kind: "reference" })} />
            気温
          </span>
        )}
      </p>
      <InfoNote more={<>{jma?.slot ? <>◇ は気象庁の府県天気予報の3時間ごとの気温（高知、整数）です。いま重ねているのは気象庁 {jma.slot.kind === "VPFD51" ? "府県天気予報" : "週間天気予報"} {md(jma.slot.at.slice(0, 10))} {hourOf(jma.slot.at)}時発表・高知の値（そのまま）で、予報の移り変わりで選んだ回、選んでいなければその日の朝5時の発表を出します（5時の発表がまだ無ければ、その前の発表）。点だけで、間は埋めません。週間天気予報には3時間ごとの気温がありません。</> : null}時刻の下の天気は、その時刻の前後1時間。大きい方が対象{other ? "・小さい方が比較" : ""}。薄いのは日照と降水からの推定です。天気の印が無い時刻は、理由の印を出します：砂時計（まだ）は、気象庁の天気の記録がまだ出ていない時間（昨日・今日。日をまたいだ直後の 24時など）、欠けた形（欠測）は、記録が無い時間です（取り損ねではありません。夜は日照も無いので推定もしません。先の時間は予報が出ていれば予報の天気）。凡例の線の名前を押すと、その線を薄くできます。{metricId === "radiation" ? "補完の網かけは、日射を観測値ではなく予報値で補った時間です。" : null}</>} />
      </div>
      {/* 気温の下がり（WPE M3b）：グラフと凡例の下に小さく（グラフが主役） */}
      <TempFallNote view={fall} date={date} />
    </div>
  );
}

/**
 * The target day's hours while they are not there (rule: 状態の見せ方): over the graph area, which
 * keeps its size so nothing jumps — loading shimmers, a failure says so with 再試行 in the same place.
 */
function HourStatus({ state, error, onRetry }: { state?: string; error?: string; onRetry: () => void }) {
  if (state === "ready") return null;
  if (state === "error")
    return (
      <div className="state-overlay error" role="alert">
        <b>時間ごとのデータを取れませんでした</b>
        {error && <small>{error}</small>}
        <Button size="sm" onClick={onRetry}>
          再試行
        </Button>
      </div>
    );
  if (state === "outside")
    return (
      <div className="state-overlay">
        <small>この日の時間ごとのデータはありません</small>
      </div>
    );
  return (
    <div className="state-overlay loading" aria-live="polite">
      <span className="state-spinner" aria-hidden />
      <small>時間ごとのデータを取得中…</small>
    </div>
  );
}
const WINDOW_KEY = "weather-note:hour-average";
function readWindow(): AverageWindow {
  try {
    const w = Number(localStorage.getItem(WINDOW_KEY));
    return (AVERAGE_WINDOWS as readonly number[]).includes(w) ? (w as AverageWindow) : 7;
  } catch {
    return 7;
  }
}
