// The 24 hours of one day next to its partner day, for one hourly item.
// Shared by the day detail and the sheet's 時間帯 tab, so both look and behave the same.

import type { FallBand } from "./tempFall";
import { TempFallNote, useTempFall } from "./TempFallNote";
import { type CSSProperties, type ReactNode, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useDrawnWidth } from "./useDrawnWidth";
import { addDays, jstHour } from "../../shared/dates";
import { altitudeCurve, type DayEdges, dayEdges, dayParts, type PartWindow } from "../../shared/dayParts";
import { BRIGHTNESS_LEVELS, brightnessLevel, brightnessRatio, dayLights, luxText, stepOutFeel, usualText } from "../../shared/brightness";
import { usualLightOf } from "../light";
import { daySky, luminanceText, SKY_STEPS, type SkyColour, stepTime } from "../../shared/sky";
import { hoursWeather, type ShownWeather } from "../../shared/dayWeather";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../data/store";
import { Button, ForecastHatch, GraphReadout, GuideLines, InfoButton, InfoNote, LineSample } from "./kit";
import { summaryAttr, useDaySummaryPress } from "./daySummaryPress";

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
import { StormMark, WeatherIcon, wxMarkClass } from "./WeatherIcon";
import { stormLevel, type StormLevel } from "../../shared/storm";
import { windOf } from "../../shared/windDirection";
import { isNightAt, shownSunHours } from "../data/sun";
import {
  axisRange,
  type DetailMetricId,
  detailMetric,
  formatDetail,
  hatchRuns,
  type HourPoint,
  hourSeries,
  initialHour,
  lentMark,
  lentNote,
} from "../dayDetail";
import { signedDiffText } from "./DiffText";
import { averageWord, dayMaxPair, devPairDiff, fewDaysNote, hourDiff, hourValueWhy, jmaDiffCell, jmaSameHour, pairDiff } from "../hourCompareRead";
import { barLook, barPath, type DataColor, DATA, LIGHT_LEVELS, LINE, type LineLook, lineLook, onSkyVars } from "../design/tokens";
import { NoValue } from "./NoValue";
import type { NoValueWhy } from "../../shared/availability";
import { wxMissing, wxMissingDetail } from "./wxMissing";
import { type AverageWindow, AVERAGE_WINDOWS, byHourFor, daysBefore, nextWindow, WINDOW_LABEL } from "../hourAverage";
import { Priority } from "../data/plan";
import { axisWidth, dateLabel, niceTicks, shortDay, tickLabel } from "../design/format";
import { FeelContext, legendOf, levelName, levelRanges } from "./FeelBar";
import { levelOf, type Thresholds } from "../../shared/feel";
import { Segmented } from "./kit";
import { SunSheet } from "./lazyScreens";
import { hourOf, md, type Slot, type TempPoint } from "../../shared/forecastHistoryModel";
import { jmaNearText, useJmaTemps } from "./jmaTemps";
import { personalThresholds, useDayComfortState } from "../beta/useDayComfort";
import { feelOn } from "../feelSeason";
import { formatNumber } from "../../shared/numbers";

/** The colour of an hourly item: the same for both days (they differ by solid / dashed). */
export const HOUR_TONE: Record<DetailMetricId, DataColor> = {
  temp: "temp",
  feel: "feel",
  rain: "rain",
  snow: "snow",
  probability: "rain",
  humidity: "humidity",
  visibility: "visibility",
  wind: "wind",
  radiation: "radiation",
  sun: "sun",
  pressure: "pressure",
};

export const shortDate = (d: string) => dateLabel(d, { year: true, weekday: false });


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
  const shownHour = hour ?? initialHour(main, isToday, nowHour);
  useEffect(() => {
    setHour(null);
    setStep(null);
  }, [date]);
  const skyStep = (list: (SkyColour[] | null)[] | null) => list?.[shownHour - 1]?.[step ?? 3] ?? null;

  const at = (points: HourPoint[]) => points[shownHour - 1]?.v ?? null;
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
  const jmaCell = jmaDiffCell({ observed: at(main), forecastHour: !!main[shownHour - 1]?.forecast, jmaSame: jmaAt(shownHour), jmaNear: jmaNear(shownHour), unit: metric.unit });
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
        title={`${shownHour}時`}
        dates={{ a: mainLabel, b: other ? otherLabel : undefined }}
        rows={[
          {
            key: "main",
            label: metric.label,
            color,
            // 観測の時間で予報から借りた値（日射）は「＊」：測った値ではない（下の注記、12/4 潜在バグ監査 B）。
            // 値が無い時刻は「—」でなく無いわけの印（状態の見せ方 S9、正本 whyMissing、12/12）。
            a: valueOrWhy(at(main), main[shownHour - 1], hours, date),
            b: other ? valueOrWhy(at(second), second[shownHour - 1], otherHours ?? undefined, other) : "—",
            diff: signedDiffText(pairDiff(!!other, metricId, metric.unit, at(main), at(second))),
          },
          // 気象庁の予報（3時間ごと。間の時刻はいちばん近い時刻の値を時刻つき、DS-05）と、観測との差（同じ時刻の値があって観測のある時刻だけ。
          // 時刻の違う値どうしは比べない。予報の時間どうしも比べない）。
          ...(jma?.slot
            ? [
                { key: "jma", label: "気象庁の予報", color, a: jmaNear(shownHour), b: "—", diff: "" },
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
                  label: `${other ? `手前${WINDOW_LABEL[avgWindow]}の` : WINDOW_LABEL[avgWindow]}${avgWord}${daysNote}`,
                  // Read as numbers: in the secondary ink (the reference line's own colour is drawn faint, #241).
                  color: "var(--ink-secondary)",
                  a: avgMain ? formatDetail(at(avgMain), metric) : "—",
                  b: avgOther ? formatDetail(at(avgOther), metric) : "—",
                  diff: avgMain && avgOther ? diffOf(at(avgMain), at(avgOther)) : "",
                },
                {
                  key: "dev",
                  label: other ? `手前${WINDOW_LABEL[avgWindow]}との差` : `${WINDOW_LABEL[avgWindow]}${avgWord}との差`,
                  a: (avgMain && diffOf(at(main), at(avgMain))) || "—",
                  b: (avgOther && diffOf(at(second), at(avgOther))) || "—",
                  // 視程で 20（以上）がからむと、ずれの差は分からない。
                  diff: avgMain && avgOther ? signedDiffText(devPairDiff(metricId, metric.unit, at(main), at(avgMain), at(second), at(avgOther))) : "",
                },
              ]
            : []),
          // The weather of the shown hour (#: 時間帯の天気), both days. Faint = estimated.
          {
            key: "wx",
            label: "天気",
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
        nowHour={isToday ? nowHour : null}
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

const PAD = { right: 10, top: 18, bottom: 26 };
/** The sun's height has its own strip under the plot (degrees, not the item's unit; #151). */
const SUN_H = 22;

/** One tick's weather, and its 強風／暴風 by the strongest hourly (mean) wind around it (#175). missing：天気が無いときの理由（値が無いときの印、shared/availability.ts）。 */
type BandWx = ShownWeather & { storm?: StormLevel | null; why?: string; missing?: NoValueWhy; detail?: string };

/** The hours of the x axis's labels, under which the weather is shown. */
const WX_TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24];

/** One hour's weather in the readout card: icon and words; faint when estimated. */
function HourWeather({ w, night = false }: { w: BandWx; night?: boolean }) {
  if (!w.text) return <NoValue why={w.missing ?? "absent"} detail={w.detail} />;
  return (
    // Icon only: the value columns are narrow (the words are in the title and the label).
    <span className={`ro-wx${wxMarkClass(w)}`} title={w.estimated ? `${w.text}（日照と降水からの推定）` : w.text} aria-label={w.estimated ? `${w.text}（推定）` : w.text}>
      <WeatherIcon wx={w.wx} size={20} night={night} />
    </span>
  );
}

/** One band's weather: the day's icon, and the partner day's smaller beside it. Estimates are faint. */
function BandWeatherIcons({ main, other, night, otherNight, dates }: { main: BandWx; other: BandWx | null; night: boolean; otherNight: boolean; dates: [string, string | null] }) {
  // Each picture opens its own day's summary on a long press (#176): the comparison day's beside the target.
  const icon = (w: BandWx, size: number, cls: string, night: boolean, day: string | null, against: string | null) =>
    w.text ? (
      <span className={`${cls}${wxMarkClass(w)}${w.storm ? " wx-with-storm" : ""}`} title={w.estimated ? `${w.text}（推定：日照と降水から）` : w.text} {...summaryAttr(day, against)}>
        <WeatherIcon wx={w.wx} size={size} night={night} />
        {w.storm && <StormMark level={w.storm} why={w.why} />}
      </span>
    ) : (
      <span className={`${cls} none`}>
        <NoValue why={w.missing ?? "absent"} detail={w.detail} />
      </span>
    );
  return (
    <>
      {icon(main, 18, "band-wx-main", night, dates[0], dates[1])}
      {other ? icon(other, 13, "band-wx-other", otherNight, dates[1], dates[0]) : null}
    </>
  );
}

/** One hour of sky as a cell: the 10-minute colours left to right, the zenith above the horizon. */
const skyFill = (steps: SkyColour[]) => ({
  top: `linear-gradient(90deg, ${steps.map((s) => s.zenith).join(", ")})`,
  bottom: `linear-gradient(90deg, ${steps.map((s) => s.horizon).join(", ")})`,
});
/** The level line under an hour: each 10 minutes in its felt level's colour (hard steps). */
const levelFill = (steps: SkyColour[]) =>
  `linear-gradient(90deg, ${steps
    .map((s, k) => {
      const c = LIGHT_LEVELS[Math.min(5, Math.floor(s.index))];
      return `${c} ${((k / steps.length) * 100).toFixed(2)}% ${(((k + 1) / steps.length) * 100).toFixed(2)}%`;
    })
    .join(", ")})`;

/** Width of the 拡大 card (px). */
const ZOOM_W = 264;

/**
 * 明るさと空 under the 日差し graph (one strip, 2026-11-13): each hour as the sky's colour (schematic,
 * shared/sky.ts) in six 10-minute steps — how light it is follows the felt brightness — over a thin
 * line in the six levels' colours, so the levels stay readable. The cells sit under the graph's hours
 * (same side margins as the plot). The strip can be traced with a finger: a card above it enlarges
 * the hour, 10 minutes at a time. Nothing here is text to select: no loupe or copy menu.
 */
/**
 * 選んでいる時刻の、明るさ・外に出たとき・空を言葉で（日ごとに1行、2026-11-18）。帯の色の説明なので帯の下に置く。
 * 行の数は日の数で決まり、時刻を動かしても高さは変わらない（言葉は1行に収め、入らなければ折り返さず省く）。
 */
function LightWords({ rows, ratio, time }: { rows: { key: string; day: string; light: number | null | undefined; sky: SkyColour | null }[]; ratio: string; time: string }) {
  return (
    <div className="light-words" aria-live="polite">
      <small className="light-words-head">
        {time}　明るさ・外に出たとき・空{ratio ? `（明るさは比較の${ratio}）` : ""}
      </small>
      {rows.map((r) => (
        <p key={r.key} className="light-words-row">
          <b>{r.day}</b>
          <span>{r.light == null ? "—" : brightnessLevel(r.light).label}</span>
          <span>{stepOutFeel(r.light) ?? "—"}</span>
          <SkyWord s={r.sky} />
        </p>
      ))}
    </div>
  );
}

function LightStrip({
  words,
  hasOther,
  skyMain,
  skyOther,
  shownHour,
  step,
  onPick,
  usual,
}: {
  hasOther: boolean;
  skyMain: (SkyColour[] | null)[];
  skyOther: (SkyColour[] | null)[] | null;
  shownHour: number;
  step: number | null;
  onPick: (hour: number, step: number) => void;
  usual: { main: number | null; other: number | null };
  words: ReactNode;
}) {
  // The enlarged hour: while tracing ("trace"), or left open by a tap ("tap", closed with ×).
  const [zoom, setZoom] = useState<null | "trace" | "tap">(null);
  const [at, setAt] = useState(0); // the finger's place across the cells, 0–1
  const area = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; moved: boolean } | null>(null);
  const pick = (clientX: number) => {
    const box = area.current?.getBoundingClientRect();
    if (!box || box.width <= 0) return;
    const f = Math.min(0.9999, Math.max(0, (clientX - box.left) / box.width));
    const t = Math.floor(f * 24 * SKY_STEPS);
    setAt(f);
    onPick(Math.floor(t / SKY_STEPS) + 1, t % SKY_STEPS);
  };
  const end = () => {
    const p = press.current;
    press.current = null;
    setZoom(p && !p.moved ? "tap" : null);
  };
  const shownStep = step ?? 3;
  const hourSky = skyMain[shownHour - 1];
  const width = area.current?.getBoundingClientRect().width ?? 0;
  const left = Math.max(0, Math.min(width - ZOOM_W, at * width - ZOOM_W / 2));
  const otherSky = hasOther ? skyOther?.[shownHour - 1] : null;
  // The target's hour, and the comparison day's same hour under it, so the two read side by side.
  const zoomDays = hourSky?.[shownStep]
    ? [{ label: "対象", steps: hourSky }, ...(otherSky?.[shownStep] ? [{ label: "比較", steps: otherSky }] : [])]
    : [];

  const row = (label: string, skies: (SkyColour[] | null)[]) => (
    <div className="light-row">
      <span className="light-row-label">{label}</span>
      <div className="light-cells sky" role="img" aria-label={`${label}の明るさと空の色（1時間ごと）`}>
        {Array.from({ length: 24 }, (_, i) => {
          const s = skies[i];
          const fill = s ? skyFill(s) : null;
          return (
            <i key={i} className={`${i + 1 === shownHour ? "on" : ""}${s ? "" : " none"}`}>
              {fill && s && (
                <>
                  <b style={{ background: fill.top }} />
                  <b style={{ background: fill.bottom }} />
                  <u style={{ background: levelFill(s) }} />
                </>
              )}
            </i>
          );
        })}
      </div>
    </div>
  );
  return (
    <div className="light-strip">
      <span className="light-title">
        明るさと空
        {usual.main != null || usual.other != null ? (
          <small>
            {/* 太陽が 3°以上の時間（日照のありうる時間、shared/brightness.ts）。8つの区分の「昼前・昼過ぎ」と別物なので「昼」と呼ばない（2026-11-30）。 */}
            {" "}日差しのある時間は {usualText(usual.main)}{hasOther ? `・比較は ${usualText(usual.other)}` : ""}
          </small>
        ) : null}
      </span>
      <div className="light-rows">
        <div
          ref={area}
          className="light-trace on"
          onPointerDown={(e) => {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* capture is a nicety */
            }
            press.current = { x: e.clientX, moved: false };
            setZoom("trace");
            pick(e.clientX);
          }}
          onPointerMove={(e) => {
            const p = press.current;
            if (!p) return;
            if (Math.abs(e.clientX - p.x) > 4) p.moved = true;
            pick(e.clientX);
          }}
          onPointerUp={end}
          onPointerCancel={() => {
            press.current = null;
            setZoom(null);
          }}
          onContextMenu={(e) => e.preventDefault()}
        />
        {row("対象", skyMain)}
        {hasOther && skyOther && row("比較", skyOther)}
        {zoom && zoomDays.length > 0 && (
          <div className="sky-zoom" role="group" aria-label={`${stepTime(shownHour, 0)}〜${shownHour}:00の明るさと空（拡大）`} style={{ left: `calc(${left}px + var(--plot-left))` }}>
            <div className="sky-zoom-head">
              <b>
                {stepTime(shownHour, 0)}〜{shownHour}:00
              </b>
              <small>雲は1時間の値</small>
            </div>
            {zoomDays.map(({ label, steps }, d) => {
              const cur = steps[shownStep];
              return (
                <div key={label} className="sky-zoom-day">
                  <div className="sky-zoom-steps" role="img" aria-label={`${label}の10分ごとの空`}>
                    {steps.map((s, k) => (
                      <span key={k} className={k === shownStep ? "on" : undefined}>
                        <i style={{ background: `linear-gradient(180deg, ${s.zenith}, ${s.horizon})` }} />
                        <u style={{ background: LIGHT_LEVELS[Math.min(5, Math.floor(s.index))] }} />
                        {d === zoomDays.length - 1 && <small>{stepTime(shownHour, k)}</small>}
                      </span>
                    ))}
                  </div>
                  <div className="sky-zoom-now">
                    <b>
                      {zoomDays.length > 1 && <em>{label}</em>}
                      {stepTime(shownHour, shownStep)}　{cur.word}
                    </b>
                    <small>
                      太陽 {cur.altitude > 0 ? "+" : ""}
                      {Math.round(cur.altitude)}°
                    </small>
                  </div>
                  <div className="sky-zoom-light">
                    地上 {brightnessLevel(cur.index).label}（{luxText(cur.lux)}）・空 {luminanceText(cur.skyLuminance)}
                  </div>
                </div>
              );
            })}
            {zoom === "tap" && (
              <button className="sky-zoom-close" onClick={() => setZoom(null)} aria-label="拡大を閉じる">
                ×
              </button>
            )}
          </div>
        )}
      </div>
      {words}
      <p className="light-legend">
        {BRIGHTNESS_LEVELS.map((l, i) => (
          <span key={l.id}>
            <i style={{ background: LIGHT_LEVELS[i] }} />
            {l.label}
          </span>
        ))}
      </p>
      <InfoNote
        className="light-note"
        more={
          <>
            太陽の高さ（10分ごと）と、その時間の日照・降水から描いたもので、写真や実測ではありません。色の明るさは空の見かけの明るさで、夜は周りの様子（設定）に応じた街の明かりで明るく見えます。下の細い線は地上の明るさの段。「いつも」は手前7日の同じ時間。「外に出たとき」は、室内（約500lx）に慣れた目で外に出た直後の感じ方です。
          </>
        }
      >
        空の色は模式です。なぞると10分ごとに拡大。
      </InfoNote>
    </div>
  );
}

/** The sky's word with a small swatch (zenith over horizon). */
function SkyWord({ s }: { s: SkyColour | null }) {
  if (!s) return <>—</>;
  return (
    <span className="sky-word">
      <i style={{ background: `linear-gradient(180deg, ${s.zenith}, ${s.horizon})` }} aria-hidden="true" />
      {s.word}
    </span>
  );
}

type LineId = "main" | "other" | "avgMain" | "avgOther";
const WINDOW_KEY = "weather-note:hour-average";
function readWindow(): AverageWindow {
  try {
    const w = Number(localStorage.getItem(WINDOW_KEY));
    return (AVERAGE_WINDOWS as readonly number[]).includes(w) ? (w as AverageWindow) : 7;
  } catch {
    return 7;
  }
}

/** A line's name in the legend, in its own line form; a tap sets it aside (grey) or brings it back. */
function LegendLine({ look, label, on, onToggle }: { look: LineLook; label: string; on: boolean; onToggle: () => void }) {
  return (
    <button className={on ? "legend-line" : "legend-line off"} onClick={onToggle} aria-pressed={on} aria-label={`${label}（${on ? "表示中・押すと薄く" : "薄く表示中・押すと戻す"}）`}>
      <LineSample look={look} />
      {label}
    </button>
  );
}

/** 菱形（中心 0,0、半径 r）。 */
const DIAMOND = (r: number) => `M0 ${-r}L${r} 0L0 ${r}L${-r} 0Z`;

/**
 * 凡例の名前：どの発表の値か（出典）。凡例は1行に収めるので短く：対象日の発表なら時刻だけ（気象庁 5時）、前の日なら
 * 「前日17時」、それより前は日付も。くわしい説明は ⓘ。
 */
function jmaLabel(s: Slot, day: string): string {
  const d = s.at.slice(0, 10);
  const h = `${hourOf(s.at)}時`;
  const when = d === day ? h : d === addDays(day, -1) ? `前日${h}` : `${md(d)} ${h}`;
  return s.kind === "VPFD51" ? `気象庁 ${when}` : `気象庁 週間${when}（気温なし）`;
}

function HourChart({
  metricId,
  main,
  second,
  air,
  avgMain,
  avgOther,
  jma,
  axisExtra,
  dim,
  ranges,
  sun,
  day,
  nowHour,
  hour,
  onHour,
  onScrub,
  height,
  color,
  bandWx,
  windDirs,
  guides,
  onSun,
  sky,
  otherSun,
  bandDates = ["", null],
  onPlotLeft,
  fallBands,
}: {
  /** 気温の下がりの区間（WPE M3b、1日の気温だけ）：グラフの上の端に細い印。該当は青の塗り、判定できないは点線の枠（2 段）。 */
  fallBands?: readonly FallBand[];
  /** The comparison day's sunrise and sunset (hours), for its own night pictures. */
  otherSun?: { rise: number; set: number } | null;
  /** Where the plot begins (the axis column's width), for the parts drawn under it. */
  onPlotLeft?: (left: number) => void;
  /** The two days of the weather row, for its long press (#176: that day's summary). */
  bandDates?: [string, string | null];
  /** Tapping the sun's strip opens 太陽 (the twilights and the times). */
  onSun?: () => void;
  /** The sky's colour every 10 minutes (shared/sky.ts), the strip's ground: night, twilight, day. */
  sky?: (SkyColour[] | null)[];
  bandWx?: { main: BandWx[]; other: BandWx[] | null };
  /** 風向の行（風速のときだけ）：時間 1〜24 の向き（°、北 0、吹いてくる向き）・静穏・分からない。 */
  windDirs?: { main: (number | "calm" | null)[]; other: (number | "calm" | null)[] | null } | null;
  /** Other boundaries drawn as dashed lines over the feel ranges (everyone's, when the ranges are the person's). */
  guides?: readonly number[];
  metricId: DetailMetricId;
  main: HourPoint[];
  second: HourPoint[] | null;
  air: HourPoint[] | null;
  /** Each day's own weeks before it (手前の平均), hour by hour. */
  avgMain?: HourPoint[] | null;
  /** 気象庁の予報：府県天気予報の3時間ごとの気温（点で、線にしない）。 */
  jma?: TempPoint[];
  /** Values the axis must hold besides the lines shown (every span's averages, so switching the span keeps the axis). */
  axisExtra?: number[];
  avgOther?: HourPoint[] | null;
  /** Lines the person has set aside: drawn grey, under the others. */
  dim?: Record<LineId, boolean>;
  /** Coloured 肌感 ranges behind the feel graph (the chosen scale). */
  ranges: { from: number; to: number; color: string }[];
  /** 日の出・日の入り（時、計算の値。src/data/sun.ts shownSunHours）。 */
  sun: { rise: number; set: number };
  /** The five parts (by the sun's altitude), the day's edges, and the altitude through the day. */
  day: { parts: PartWindow[]; edges: DayEdges; curve: { min: number; deg: number }[] };
  nowHour: number | null;
  hour: number;
  onHour: (h: number) => void;
  /** True while the finger is on the graph (the card above reads live). */
  onScrub?: (on: boolean) => void;
  height: number;
  /** The item's data colour (both days). */
  color: string;
}) {
  const wxPress = useDaySummaryPress();
  const H = height;
  const ref = useRef<HTMLDivElement>(null);
  const w = useDrawnWidth(ref, [], 320);

  const metric = detailMetric(metricId);
  const values = [main, second ?? [], air ?? [], avgMain ?? [], avgOther ?? []].flatMap((s) => s.map((p) => p.v)).filter((v): v is number => v != null).concat(axisExtra ?? [], (jma ?? []).map((p) => p.v));
  // Round ticks (10 / 15 / 20): the padded data range widened to whole steps.
  const range = axisRange(values, metric);
  const { lo, hi, ticks } = niceTicks(range.lo, range.hi, 5);
  // The axis column is as wide as its longest label (1020 hPa needs more than 25 ℃), so nothing is cut.
  // …and wide enough to name the weather rows (対象 / 比較) clear of the 0時 icon.
  const left = Math.max(axisWidth(ticks.map(tickLabel)), bandWx ? 40 : 0);
  const plotW = w - left - PAD.right;
  // The parts under the graph (明るさと空, the loading cover) line up with its plot: they read
  // the left edge from here (#151: the axis column widened for 対象／比較 and they fell out of step).
  useLayoutEffect(() => onPlotLeft?.(left), [left, onPlotLeft]);
  const step = plotW / 24;
  // Hour n is the value at n o'clock: x runs from 0 to 24 o'clock.
  const xOf = (h: number) => left + (h / 24) * plotW;
  const yOf = (v: number) => PAD.top + ((hi - Math.min(hi, Math.max(lo, v))) * (H - PAD.top - PAD.bottom)) / (hi - lo);
  const { rise, set } = sun;
  const plotTop = PAD.top;
  const plotBottom = H - PAD.bottom;
  // The sun's height in its own strip under the plot, the day's highest point at the strip's top.
  const stripTop = plotBottom + 2;
  const stripBottom = plotBottom + SUN_H - 2;
  const peak = Math.max(1, day.edges.noonAltitude);
  const sunY = (deg: number) => stripBottom - (Math.max(0, deg) / peak) * (stripBottom - stripTop - 2);
  const above = day.curve.filter((p, i, a) => p.deg > 0 || (a[i - 1]?.deg ?? -1) > 0 || (a[i + 1]?.deg ?? -1) > 0);
  // The sun's path as an open line (no base): the 南中 label sits under its peak, clear of it.
  const sunPath = above.length ? above.map((p, i) => `${i ? "L" : "M"}${xOf(p.min / 60)},${sunY(p.deg)}`).join(" ") : null;
  const clip = (m: number) => Math.min(24, Math.max(0, m / 60));

  const pickAt = (clientX: number) => {
    const box = ref.current!.getBoundingClientRect();
    const x = ((clientX - box.left - left) / plotW) * 24;
    // A bar covers the hour before its time (19–20 o'clock is the 20時 bar).
    const h = metric.chart === "bar" ? Math.ceil(x) : Math.round(x);
    onHour(Math.min(24, Math.max(1, h)));
  };
  const scrub = useRef(false);

  // Lines and bars follow the design engine's rule (tokens.ts: lineLook / barLook).
  // One path per unbroken run (a missing hour breaks it): round joins, and a dash runs on through the hours.
  const line = (points: HourPoint[], look: LineLook) => {
    const runs: HourPoint[][] = [];
    let run: HourPoint[] = [];
    for (const p of points) {
      if (p.v == null) {
        if (run.length > 1) runs.push(run);
        run = [];
      } else run.push(p);
    }
    if (run.length > 1) runs.push(run);
    return runs.map((r) => (
      <path
        key={`${look.stroke}-${look.strokeDasharray ?? "solid"}-${r[0].hour}`}
        d={r.map((p, i) => `${i ? "L" : "M"}${xOf(p.hour)},${yOf(p.v!)}`).join("")}
        fill="none"
        stroke={look.stroke}
        strokeWidth={look.strokeWidth}
        strokeDasharray={look.strokeDasharray}
        strokeLinecap={look.strokeDasharray ? "butt" : "round"}
        strokeLinejoin="round"
        opacity={look.opacity}
      />
    ));
  };

  const bars = (points: HourPoint[], color: string, other: boolean, dimmed = false) =>
    points.map((p) =>
      p.v == null || p.v <= 0 ? null : (
        <path
          key={`${color}-${other}-${p.hour}`}
          d={barPath(xOf(p.hour) - step + (other ? step * 0.5 : step * 0.08), yOf(p.v), step * 0.42, Math.max(0, yOf(0) - yOf(p.v)))}
          {...barLook(other ? "compare" : "target", color, dimmed)}
        />
      ),
    );
  // An average over bars: a short line across its own day's bar, in that day's line form.
  const averageTicks = (points: HourPoint[], other: boolean, dimmed: boolean) => {
    const look = lineLook(other ? "compare" : "target", color, { kind: "reference", dimmed });
    return points.map((p) =>
      p.v == null || p.v <= 0.005 ? null : (
        <line
          key={`avg-${other}-${p.hour}`}
          x1={xOf(p.hour) - step + (other ? step * 0.46 : step * 0.04)}
          x2={xOf(p.hour) - step + (other ? step * 0.96 : step * 0.54)}
          y1={yOf(p.v)}
          y2={yOf(p.v)}
          stroke={look.stroke}
          strokeWidth={look.strokeWidth + 0.4}
          strokeDasharray={look.strokeDasharray ? "3 2" : undefined}
          opacity={look.opacity}
        />
      ),
    );
  };
  const d = dim ?? { main: false, other: false, avgMain: false, avgOther: false };
  // The strip's sky as gradient stops (the middle of each 10 minutes), computed with the sky, not per move.
  const skyId = `sky${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const skyStops = useMemo(() => {
    // An hour without data is left clear (transparent at its edges), not bridged by its neighbours'
    // colours: each hour also pins its first and last colour to its own edges.
    const clear = { zenith: "transparent", horizon: "transparent" };
    const stops = (sky ?? []).flatMap((steps, i) =>
      steps
        ? [{ at: i / 24, c: steps[0] }, ...steps.map((c, k) => ({ at: (i + (k + 0.5) / 6) / 24, c })), { at: (i + 1) / 24, c: steps[steps.length - 1] }]
        : [{ at: i / 24, c: clear }, { at: (i + 1) / 24, c: clear }],
    );
    return stops.some((st) => st.c !== clear) ? stops : null;
  }, [sky]);
  // Where the touched value's tag sits on the axis (line graphs), so the tick under it can give way.
  // (As GuideLines places it: kept a half tag above the plot's foot.)
  const tagY = metric.chart !== "bar" && main[hour - 1]?.v != null ? Math.min(yOf(main[hour - 1].v!), H - PAD.bottom - 7.5) : null;
  // Lines set aside go under the others, so the ones still in colour read on top.
  const under = (k: LineId) => (d[k] ? 0 : 1);

  return (
    <div
      ref={ref}
      className="chart day-chart"
      onPointerDown={(e) => {
        scrub.current = true;
        onScrub?.(true);
        pickAt(e.clientX);
      }}
      onPointerMove={(e) => scrub.current && pickAt(e.clientX)}
      onPointerUp={() => {
        scrub.current = false;
        onScrub?.(false);
      }}
      onPointerLeave={() => {
        scrub.current = false;
        onScrub?.(false);
      }}
      onPointerCancel={() => {
        scrub.current = false;
        onScrub?.(false);
      }}
    >
      {/* 幅を測る前（0）でも、長方形の幅は負にしない（コンソールのエラー、2026-11-24） */}
      <svg width={w} height={H + SUN_H} role="img" aria-label={`${metric.label}の時間ごとのグラフ`}>
        {/* Feel levels behind the lines. */}
        {metricId === "feel" &&
          ranges.map(({ from, to, color }, i) => {
            if (to <= lo || from >= hi) return null;
            const top = yOf(Math.min(hi, to));
            const bottom = yOf(Math.max(lo, from));
            return <rect key={i} x={left} width={Math.max(0, plotW)} y={top} height={Math.max(0, bottom - top)} fill={color} opacity={0.14} />;
          })}
        {metricId === "feel" &&
          guides?.map((v, i) =>
            v > lo && v < hi ? <line key={`g${i}`} x1={left} x2={left + plotW} y1={yOf(v)} y2={yOf(v)} className="chart-guide-shared" /> : null,
          )}
        <defs>
          <ForecastHatch id="fc-hours" />
        </defs>
        {/* 気温の下がり（WPE M3b）：面は塗らず、グラフの上の端に細い区間の印（該当＝塗り、判定できない＝点線の枠。2 段なので重なっても両方見える） */}
        {fallBands?.map((b) => (
          <rect
            key={`${b.kind}-${b.from}`}
            data-fall={b.kind}
            x={xOf(b.from)}
            width={Math.max(0, xOf(b.to) - xOf(b.from))}
            y={PAD.top + (b.kind === "fall" ? 0 : 6)}
            height={4}
            className={b.kind === "fall" ? "chart-fall" : "chart-fall-unknown"}
          />
        ))}
        {/* Forecast hours (of either day): hatched, 予報 over the first of them. 観測の時間で値を予報から借りた時間（日射）も
            同じ網（値が予報から来た印）で、名前は「補完」（12/4 潜在バグ監査 B。dayDetail.ts hourHatch）。 */}
        {hatchRuns(main, second).map(({ hour: h, kind, first }) => (
          <g key={`fc-${h}`} data-hatch={kind}>
            <rect x={xOf(h - 1)} width={Math.max(0, xOf(h) - xOf(h - 1))} y={PAD.top} height={H - PAD.top - PAD.bottom} fill="url(#fc-hours)" className="chart-forecast" />
            {first && (
              <text x={xOf(h - 1) + 4} y={PAD.top + 12} className="chart-forecast-label">
                {kind === "lent" ? "補完" : "予報"}
              </text>
            )}
          </g>
        ))}
        {/* Night and twilight are read from the 太陽 strip's sky under the plot, not shaded here (#151:
            the face of a graph carries the forecast hatching only). */}
        {/* The 太陽 strip: the sky's colour every 10 minutes (as in 明るさと空), the sun's height over it. */}
        {skyStops && (
          <>
            {/* Two gradients (overhead above, low over the land below), one stop per 10 minutes. */}
            <defs>
              {(["zenith", "horizon"] as const).map((k) => (
                <linearGradient key={k} id={`${skyId}-${k}`} gradientUnits="userSpaceOnUse" x1={xOf(0)} x2={xOf(24)} y1={0} y2={0}>
                  {skyStops.map((st, j) => (
                    <stop key={`${st.at}-${j}`} offset={st.at} stopColor={st.c[k]} />
                  ))}
                </linearGradient>
              ))}
            </defs>
            <rect x={xOf(0)} width={Math.max(0, xOf(24) - xOf(0))} y={stripTop} height={(stripBottom - stripTop) / 2} fill={`url(#${skyId}-zenith)`} />
            <rect x={xOf(0)} width={Math.max(0, xOf(24) - xOf(0))} y={(stripTop + stripBottom) / 2} height={(stripBottom - stripTop) / 2} fill={`url(#${skyId}-horizon)`} />
          </>
        )}
        {/* Over the sky, the sun's line (the primary ink) rides on a dark edge (#173: on a clear noon sky white alone
            stood only 1.5–2.8 : 1 from it; with the edge it reads on every sky). */}
        {/* 空の色の上は、テーマによらず暗い地に合わせた色（#241、11/20）。 */}
        <g style={skyStops ? (onSkyVars() as CSSProperties) : undefined}>
          {sunPath && skyStops && <path d={sunPath} className="day-sun-casing" />}
          {sunPath && <path d={sunPath} className={skyStops ? "day-sun over-sky" : "day-sun"} />}
        </g>
        {/* The five parts of the day (by the sun's height), named along the top. */}
        {day.parts.map((p) => {
          const from = clip(p.from);
          const to = clip(p.to);
          if (to - from < 0.2) return null;
          return (
            <g key={p.id}>
              <line x1={xOf(from)} x2={xOf(from)} y1={plotTop} y2={plotBottom} className="day-band-edge" />
              {/* 夜のはじめ（3時間、2026-11-30 の名前）は帯より名前が長いので、帯の始まりから右へ書く（右は名前の無い時間）。 */}
              <text
                x={p.id === "night" ? xOf(from) + 2 : xOf((from + to) / 2)}
                y={plotTop - 6}
                textAnchor={p.id === "night" ? "start" : "middle"}
                className="day-band-label"
              >
                {p.label}
              </text>
            </g>
          );
        })}
        {day.parts.at(-1)!.to < 1440 && <line x1={xOf(day.parts.at(-1)!.to / 60)} x2={xOf(day.parts.at(-1)!.to / 60)} y1={plotTop} y2={plotBottom} className="day-band-edge" />}

        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={w - PAD.right} y1={yOf(t)} y2={yOf(t)} className="chart-grid" />
            {/* A tick the value tag would sit on gives way to it (16.0 over 15). */}
            {!(tagY != null && Math.abs(yOf(t) - tagY) < 13) && (
              <text x={left - 6} y={yOf(t) + 4} className="chart-tick" textAnchor="end">
                {tickLabel(t)}
              </text>
            )}
          </g>
        ))}
        {/* The unit once, above the axis. */}
        <text x={2} y={PAD.top - 6} className="chart-unit">
          {metric.unit === "h" ? "時間" : metric.unit}
        </text>

        {nowHour != null && (
          <g>
            <line x1={xOf(nowHour)} x2={xOf(nowHour)} y1={PAD.top} y2={H - PAD.bottom} className="day-now" />
            <text x={xOf(nowHour) + 3} y={H - PAD.bottom - 4} className="day-now-label">
              今
            </text>
          </g>
        )}
        {metric.chart === "bar" ? (
          <rect x={xOf(hour - 1)} width={Math.max(0, step)} y={PAD.top} height={H - PAD.top - PAD.bottom} className="day-cursor-bar" />
        ) : (
          <GuideLines
            x={xOf(hour)}
            top={PAD.top}
            bottom={H - PAD.bottom}
            left={left}
            points={main[hour - 1]?.v != null ? [{ y: yOf(main[hour - 1].v!), color, label: formatDetail(main[hour - 1].v, metric) }] : []}
          />
        )}

        {metric.chart === "bar" ? (
          <>
            {second && bars(second, color, true, d.other)}
            {bars(main, color, false, d.main)}
            {avgOther && averageTicks(avgOther, true, d.avgOther)}
            {avgMain && averageTicks(avgMain, false, d.avgMain)}
          </>
        ) : (
          <>
            {air && line(air, lineLook("target", color, { kind: "reference" }))}
            {(
              [
                ["avgOther", avgOther, lineLook("compare", color, { kind: "reference", dimmed: d.avgOther })],
                ["avgMain", avgMain, lineLook("target", color, { kind: "reference", dimmed: d.avgMain })],
                ["other", second, lineLook("compare", color, { dimmed: d.other })],
                ["main", main, lineLook("target", color, { dimmed: d.main })],
              ] as [LineId, HourPoint[] | null | undefined, LineLook][]
            )
              .filter(([, pts]) => pts)
              .sort(([a], [b]) => under(a) - under(b))
              .map(([k, pts, look]) => (
                <g key={k}>{line(pts!, look)}</g>
              ))}
            {/* 気象庁の予報：白抜きの菱形と値（線の色、形で「予報の点」と分かる）。 */}
            {(jma ?? []).map((p) => (
              <g key={`jma${p.hour}`} className="chart-jma">
                <path d={DIAMOND(4.5)} transform={`translate(${xOf(p.hour)} ${yOf(p.v)})`} style={{ stroke: color }} />
                <text x={Math.min(xOf(p.hour), xOf(24) - 6)} y={yOf(p.v) - 8} textAnchor="middle" style={{ fill: color }} className="chart-jma-label">
                  {p.v}
                </text>
              </g>
            ))}
            {[main, ...(second ? [second] : [])].map((s, k) => {
              const p = s[hour - 1];
              const c = (k ? d.other : d.main) ? LINE.dimmed : color;
              return p?.v == null ? null : (
                <circle key={k} cx={xOf(p.hour)} cy={yOf(p.v)} r={3.6} fill={k ? "var(--surface-base)" : c} stroke={c} opacity={k ? 0.8 : 1} />
              );
            })}
          </>
        )}

        {/* The strip's name in the axis column (with › : it opens 太陽), and the highest point beside the peak. */}
        <text x={left - 12} y={stripBottom - 3} textAnchor="end" className="day-sun-name">
          太陽
        </text>
        <path d={`M${left - 9} ${stripBottom - 11}l3.5 3.5-3.5 3.5`} className="day-sun-chevron" />
        {/* The highest point, under the peak (the line is open, so nothing runs through it). */}
        {/* 帯の上の文字も空の上なので、空の帯があるときはテーマによらず暗い地に合わせた色（#241、11/20）。 */}
        <g style={skyStops ? (onSkyVars() as CSSProperties) : undefined}>
        <text x={xOf(day.edges.noon / 60)} y={stripBottom - 2} textAnchor="middle" className="day-sun-label">
          南中 {Math.round(day.edges.noonAltitude)}°
        </text>
        {/* Said on the strip itself (#173): its sky is drawn from the day's weather, not seen. At the
            right end, over the night, clear of 南中 under the peak. */}
        <text x={xOf(24) - 4} y={stripBottom - 2} textAnchor="end" className="day-sun-label day-sun-model">
          空は模式
        </text>
        </g>
        {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => (
          <text key={h} x={xOf(h)} y={H + SUN_H - 8} textAnchor="middle" className="chart-x">
            {h}
          </text>
        ))}
      </svg>
      {/* The 太陽 strip opens the sheet: a real button laid over it (VoiceOver and keys reach it).
          32 high from the plot's foot down, over the strip and the hours' row, never the plot. */}
      {onSun && (
        <button
          type="button"
          className="day-sun-button"
          style={{ top: plotBottom }}
          aria-label="太陽：日の出・日の入りと薄明の時刻を開く（帯の色はその日の空の模式）"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onSun}
        />
      )}
      {bandWx && (
        <div className="band-wx" {...wxPress} aria-label="時刻ごとの天気（その前後1時間。上が対象日、下が比較日。下に点のあるものは日照と降水からの推定、点線は予報）">
          {/* Each row named in the axis column: 対象 above, 比較 below. */}
          <span className="band-wx-name main" style={{ width: left - 13 }}>対象</span>
          {bandWx.other && <span className="band-wx-name other" style={{ width: left - 13 }}>比較</span>}
          {WX_TICKS.map((h, i) => (
            <span key={h} className="band-wx-cell" style={{ left: xOf(h) }}>
              <BandWeatherIcons
                main={bandWx.main[i]}
                other={bandWx.other?.[i] ?? null}
                night={isNightAt(h, { rise, set })}
                otherNight={!!otherSun && isNightAt(h, otherSun)}
                dates={bandDates}
              />
            </span>
          ))}
        </div>
      )}
      {windDirs && (
        <div className={windDirs.other ? "band-wind two" : "band-wind"} role="img" aria-label="1時間ごとの風向（矢印は風の吹いていく向き、丸は静穏。上が対象日、下が比較日）">
          <span className="band-wx-name main" style={{ width: left - 13 }}>風向</span>
          {(windDirs.other ? [windDirs.main, windDirs.other] : [windDirs.main]).map((dirs, row) =>
            dirs.map((d, i) =>
              d == null ? null : (
                <span key={`${row}-${i}`} className={row ? "band-wind-cell other" : "band-wind-cell"} style={{ left: xOf(i + 1) }}>
                  {d === "calm" ? (
                    <svg viewBox="-5 -5 10 10" aria-hidden>
                      <circle r={2.5} />
                    </svg>
                  ) : (
                    <svg viewBox="-5 -5 10 10" aria-hidden style={{ transform: `rotate(${d + 180}deg)` }}>
                      <path d="M0 4 L0 -3.2 M-2.4 -0.8 L0 -3.6 L2.4 -0.8" />
                    </svg>
                  )}
                </span>
              ),
            ),
          )}
        </div>
      )}
    </div>
  );
}

