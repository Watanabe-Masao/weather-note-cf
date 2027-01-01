// The comparison table: a target strip and a comparison strip, each with its date header.
// Linked: both strips render the same run of target days (the comparison cell is that day's partner)
// and scroll as one. Independent: each strip has its own run of days.

import { comparable, whyMissing, type WhyInput } from "../../shared/availability";
import type { NoValueWhy, WeatherRow } from "../../shared/types";
import { Incomparable, NoValue, NoValueLegend } from "./NoValue";
import { Conf, confidenceOfRow, InfoButton } from "./kit";
import { summaryAttr, useDaySummaryPress } from "./daySummaryPress";
import { boardNote, dayScope, isSoFarItem } from "../dayDiff";
import { SaidText } from "./SaidText";
import { boardDiffCell, cellNeedsWhy, cellShowsValue, columnState, comparePastOf, seriesField, seriesInsufficient, withInsufficientMark } from "../compareBoardRead";
import { type ReactNode, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { addDays, daysBetween } from "../../shared/dates";
import { dayTone, weekdayOf } from "../../shared/holidays";
import { diffHead, sideDayLabel } from "../dayRef";
import { dayRole, diffDays, matchDate, needsRewindow, stripWindow } from "../compare";
import type { WeatherStore } from "../data/store";
import { restTempFor } from "./restTemp";
import { type ChartSeries, tableSeries } from "../chartMetrics";
import { SOURCE_TAGS, sourceKindOf } from "../../shared/claims/source";
import { kindLabel, KindWord } from "./kindLabel";
import { BOARD_SOURCE, dayText, isJmaConfidence, OM_BIAS_NOTE, omValue, sourceKindWord, sourceTitle } from "../sourceTag";
import { NO_VALUE } from "../../shared/numbers";
import { signedDiffText } from "./DiffText";
import { formatValue, type Metric, metricById } from "../metrics";
import { type Lineup, rolledDate, type Slot, stepLine } from "../lineup";
import { RollCell, useRoll } from "./Roll";
import type { ViewState } from "../state";
import type { CalendarSide } from "./CalendarModal";
import { DateNav } from "./DateNav";
import { JmaForecastLink, OpenMeteoCredit } from "./SourceCredit";
import { FeelBar, FeelContext } from "./FeelBar";
import { Strip, StripSync } from "./Strip";
import { DayWeatherIcon, WeatherIcon } from "./WeatherIcon";
import { TyphoonTag } from "./TyphoonTag";
import { markFirstView, noteCompareStartup } from "../startupTiming";

interface Props {
  /** A drum is moving (finger down or settling): switches that change the days wait for it. */
  onMoving?: (moving: boolean) => void;
  /** Open the calendar for one side (the app shows one calendar for every place). */
  onOpenCalendar: (side: CalendarSide) => void;
  /** 表に集中 (the table fills the screen). */
  wide?: boolean;
  store: WeatherStore | null;
  view: ViewState;
  today: string;
  last: string;
  bounds: { min: string; max: string };
  compareDate: string | null;
  /** 比較日が無い・まだ無いときの理由（対象日は動かさず、比較側に出す、2026-11-24）。 */
  compareGap?: string | null;
  metric: Metric;
  /** 1日モード (#247): the target's week only; the comparison table is left out. */
  single?: boolean;
  /**
   * 1日モードのまとめの表（2026-12-06 渡辺さん）：天気・出どころの札・最高・最低・降水の行（`SUMMARY_ROWS`）。
   * 12/1 は日付と天気の絵の帯だけだった。
   */
  summaryTable?: boolean;
  moveTarget: (date: string) => void;
  moveCompare: (date: string) => void;
  onToggleSun: () => void;
  /** Tap on a column: open that day's detail, paired with the day on the other side. */
  onOpenDay: (date: string, other: string | null, side: "target" | "compare") => void;
  /** Tap on a feel bar: open the feel map. */
  onOpenFeel: () => void;
  /** Right end of the target header (focus button). */
  targetExtra?: ReactNode;
  /** Right end of the comparison header (linking and the compare rule: how the comparison day is chosen). */
  compareExtra?: ReactNode;
  /** 比べ方の選び方（11/29、見本 案 2）：下の表の上の 1 行「比べ方 [前年の同じ日付 ▾]」。 */
  compareHow?: ReactNode;
  /** 並べる（src/lineup.ts）：下の表を、選んだ比べ方の並びで出す。null は今までの毎日の並び。 */
  lineup?: Lineup | null;
  /** 並べるの、真ん中の日を選ぶ。 */
  onLook?: (date: string) => void;
}

const EDGE_DAYS = 3;

/** A run of days around `center` that only moves when the centre gets close to its edge. */
function useWindow(center: string, min: string, max: string) {
  const [win, setWin] = useState(() => stripWindow(center, min, max));
  useEffect(() => {
    if (center < win.start || center > win.end || needsRewindow(center, win, min, max) || win.end > max || win.start < min)
      setWin(stripWindow(center, min, max));
  }, [center, min, max, win]);
  // At either end of the range, show three faded days so the edge reads as an edge, not as blank space.
  return useMemo(() => {
    const start = win.start === min ? addDays(min, -EDGE_DAYS) : win.start;
    const end = win.end === max ? addDays(max, EDGE_DAYS) : win.end;
    return daysBetween(start, end);
  }, [win, min, max]);
}

/**
 * A number for the grid (#151): right-aligned in its column (every row of a column has the same
 * decimals, so the points line up); "—" (no value) sits in the middle of the column instead.
 */
// 列の状態・値を出すか・無いわけ・差の欄は src/compareBoardRead.ts（段1 比べ、12/11 に移した）。
export { seriesField } from "../compareBoardRead";

/** 表の値の行1つ：系列と、その単位（桁は単位で決まる、formatValue）・時別から出すか。 */
interface BoardRow {
  s: ChartSeries;
  unit: string;
  hourly: boolean;
}
/** 項目の表の行（比較の表・1日の気温などの表）。部品を描く試験からも使う（12/13 段2、受け口 N23）。 */
export const rowsOf = (metric: Metric, past = false): BoardRow[] =>
  tableSeries(metric, past).map((s) => ({ s, unit: s.unit ?? metric.unit, hourly: !!metric.needsHours }));
/**
 * 1日のまとめの表の行（2026-12-06 渡辺さん）：気温の表の最高・最低と、降水の表の降水量。系列は各項目の表と同じ物
 * （値・桁・点線の印が同じになる）。降水は単位が気温と違うので、名前の下に mm（降雪の cm と同じ書き方）。
 */
const SUMMARY_ROWS: BoardRow[] = (() => {
  const temp = metricById("temp");
  const rain = metricById("rain");
  return [
    ...rowsOf(temp).filter((r) => r.s.key === "max" || r.s.key === "min"),
    ...rowsOf(rain)
      .filter((r) => r.s.key === "rain")
      .map((r) => ({ ...r, s: { ...r.s, tableLabel: "降水", unit: rain.unit } })),
  ];
})();

function GridNum({ text }: { text: string }) {
  if (!text || text === "—") return <span className="grid-none">{text}</span>;
  // 資料不足の「]」（DS-10、12/12）：数の幅に入れず、欄の右の余白に小さく置く（360 幅の表に集中でも隣と重ならない）。
  if (text.endsWith("]")) return <>{text.slice(0, -1)}<span className="ins-mark" aria-label="資料不足">]</span></>;
  return <>{text}</>;
}

/**
 * 比べる表の 1 つの欄の「値が無いわけ」（12/13 に部品の中から出した：段1 の完了審査 T-05・U-01、J1 案 1。移すだけ）。正本 whyMissing に、
 * 項目（seriesField）・日の状態・時間ごとの記録の状態・行（時間ごとの項目は時間の行、日の項目は日の行）を渡す。値を出せる欄は null。
 */
export function cellWhy(x: {
  key: string;
  forecastOnly: boolean | undefined;
  hourly: boolean | undefined;
  date: string;
  state: WhyInput["state"];
  row: WeatherRow | null | undefined;
  hours: { state: WhyInput["state"]; rows: WeatherRow[] } | undefined;
  station: string;
  text: string;
}): NoValueWhy | null {
  return cellNeedsWhy(x.state, x.text, x.key, x.forecastOnly, x.row?.type)
    ? whyMissing({
        field: seriesField(x.key),
        date: x.date,
        state: x.state,
        hoursState: x.hours?.state,
        rows: x.hourly ? (x.hours?.rows ?? []) : [x.row],
        forecast: x.row?.type === "forecast",
        hourly: x.hourly,
        station: x.station,
      })
    : null;
}

/** 表の 1 列（1 日分）。部品を描く試験から描く（12/13 段2、受け口 N23。export を足しただけ）。 */
export function Column({
  store,
  station,
  date,
  metric,
  faded = false,
  onOpen,
  onOpenFeel,
  against,
  summaryOther,
  today,
  rows,
  feelRow,
  year,
}: {
  /** 並べる：年をまたぐ並びで、曜日の前に添える年。 */
  year?: number;
  /** 値の行（項目の表の行か、1日のまとめの行）。 */
  rows: BoardRow[];
  /** 肌感の行を出すか（気温の表だけ。1日のまとめの表には出さない）。 */
  feelRow: boolean;
  store: WeatherStore | null;
  station: string;
  /** Today (JST): its column's weekday is marked, and its 肌感 band rings the band now. */
  today: string;
  date: string | null;
  metric: Metric;
  faded?: boolean;
  onOpen?: () => void;
  onOpenFeel?: () => void;
  /** The target day this comparison column is read against: adds the 差 rows. */
  against?: string | null;
  /** The day this column's summary is read against (#176). */
  summaryOther?: string | null;
}) {
  const feel = useContext(FeelContext);
  // A long press on the day's weather picture: the day's summary beside its partner (#176).
  const press = useDaySummaryPress();
  if (!date)
    return (
      <div className="cell-stack empty-partner">
        <span className="cell-date">—{year && <small>’{shortYear(year)}</small>}</span>
        <span className="cell-note">{year ? "日なし" : "該当日なし"}</span>
      </div>
    );
  const day = store?.getDay(station, date);
  const tone = dayTone(date);
  const state = columnState(faded, day?.state);
  return (
    <div
      className={`cell-stack state-${state}${faded ? " state-outside" : ""}${onOpen && !faded ? " tappable" : ""}`}
      onClick={faded ? undefined : onOpen}
    >
      <span className={`cell-date tone-${tone}${date === today ? " is-today" : ""}`}>
        {+date.slice(5, 7)}/{+date.slice(8)}
        {/* Today: the weekday filled, as a calendar marks today (the column keeps its width). */}
        <small>{year && <>’{shortYear(year)} </>}{weekdayOf(date)}</small>
        {date === today && <span className="sr-only">今日</span>}
      </span>
      <span className="cell-icon" {...(state === "ready" ? { ...press, ...summaryAttr(date, summaryOther) } : {})}>
        {state === "ready" ? <DayWeatherIcon row={day?.row} station={station} /> : state === "empty" ? <span className="skeleton icon" /> : null}
        {state === "ready" && <TyphoonTag date={date} />}
      </span>
      <span className={state === "error" ? "cell-kind failed" : "cell-kind"}>
        {state === "outside" ? "範囲外" : state === "error" ? "取得失敗" : <KindWord tag={kindLabel(store, station, date)} />}
        {state === "ready" && confidenceOfRow(day?.row) && <Conf value={confidenceOfRow(day?.row)!} jma={isJmaConfidence(day?.row)} />}
      </span>
      {rows.map(({ s, unit, hourly }) => {
        const raw =
          cellShowsValue(state, s.forecastOnly, day?.row?.type)
            ? formatValue(s.value(day?.row, hourly ? (store?.getHours(station, date).rows ?? null) : null, feel, station), unit)
            : "";
        // 桁は項目ごとに 1 つ、出どころで変えない（src/sourceTag.ts dayText、11/29）。
        // 資料不足（「]」）の値は、気象庁の表と同じ「]」を添えて出す（DS-10、12/12 渡辺さん）。
        const text = withInsufficientMark(dayText(day?.row, s.key, raw), seriesInsufficient(day?.row, s.key));
        // 値が無いときの理由（2026-11-25）：対象外・欠測・統計値なし・判定できない・取得失敗 をアイコンで（意味は ⓘ。12/4：空欄は「まだ」でなく「判定できない」、/// は「統計値なし」）。
        const hv = hourly ? store?.getHours(station, date) : undefined;
        const why = cellWhy({ key: s.key, forecastOnly: s.forecastOnly, hourly, date, state, row: day?.row, hours: hv, station, text });
        return (
        <span key={s.key} className={`cell-value tone-${s.tone}${s.minor ? " minor" : ""}${sizeClass(text)}${state === "ready" && omValue(day?.row, s.key) && !s.observedValue?.(day?.row, hv?.rows ?? null) ? " om" : ""}`}>
          {why ? (
            <NoValue why={why} stat />
          ) : state === "ready" ? (
            <GridNum text={text} />
          ) : state === "error" ? (
            <NoValue why="failed" />
          ) : state === "empty" ? (
            <span className="skeleton" />
          ) : null}
        </span>
        );
      })}
      {against !== undefined &&
        diffSeries(metric).map((s) => {
          const unit = s.unit ?? metric.unit;
          const hoursOf = (d: string) => (metric.needsHours ? (store?.getHours(station, d).rows ?? null) : null);
          const a = against ? s.value(store?.getDay(station, against).row, hoursOf(against), feel, station) : null;
          const b = s.value(day?.row, hoursOf(date), feel, station);
          // 観測の方法が違う日どうしは「比べられない」（boardDiffCell）。比べられるかは availability.ts の comparable。
          // どちらかが資料不足なら差は出さない（DS-10、12/12）。
          const ins = !!against && (seriesInsufficient(store?.getDay(station, against).row, s.key) || seriesInsufficient(day?.row, s.key));
          const { diff, ruler, apart } = boardDiffCell(a, b, unit, () => comparable(seriesField(s.key), against!, date), ins);
          return (
            <span key={"diff-" + s.key} className={`cell-value cell-diff${sizeClass(ruler)}`}>
              {apart ? <Incomparable /> : (signedDiffText(diff) ?? <GridNum text={NO_VALUE} />)}
            </span>
          );
        })}
      {feelRow && (
        <span
          className={onOpenFeel && state !== "outside" ? "cell-feel tappable-feel" : "cell-feel"}
          onClick={
            onOpenFeel && state !== "outside"
              ? (e) => {
                  // The bar is the feel map in miniature: it opens the map, not the day.
                  e.stopPropagation();
                  onOpenFeel();
                }
              : undefined
          }
        >
          {state === "outside" ? null : <FeelBar store={store} station={station} date={date} today={today} />}
        </span>
      )}
    </div>
  );
}

const shortYear = (y: number) => String(y).slice(2);

/** The rows a 差 line is shown for: the item's main values. */
const diffSeries = (metric: Metric) => tableSeries(metric, true).filter((s) => !s.minor);

function Labels({
  metric,
  rows,
  feelRow,
  sun,
  onToggleSun,
  diffs = false,
}: {
  metric: Metric;
  rows: BoardRow[];
  feelRow: boolean;
  sun: boolean;
  onToggleSun: () => void;
  diffs?: boolean;
}) {
  return (
    <div className="labels">
      <span className="label-date">日付</span>
      <span className="label-icon">天気</span>
      {/* The table's unit, once, at the head of the value rows (#151). A row whose unit differs
          (降雪 cm, 明るい 時間, まとめの降水 mm) names its own under its label. */}
      <span className="label-kind label-unit">{metric.unit}</span>
      {rows.map(({ s }) => (
        <span key={s.key} className={`label-value${s.minor ? " minor" : ""}`}>
          {s.tableLabel ?? s.label}
          {s.unit && s.unit !== metric.unit && <small className="unit">{s.unit}</small>}
        </span>
      ))}
      {/* 最高差・最低差; an item with one 差 row says just 差 (降水量差 would not fit 52px). */}
      {diffs &&
        diffSeries(metric).map((s, _i, all) => (
          <span key={"diff-" + s.key} className="label-value label-diff">
            {diffHead(all.length > 1 ? (s.tableLabel ?? s.label) : null)}
          </span>
        ))}
      {feelRow && (
        // 肌感 and the sky it is read under: ☀ 日なた / ☁ 日かげ, one line like every other row.
        <button
          className={sun ? "label-feel sun" : "label-feel shade"}
          onClick={onToggleSun}
          aria-pressed={sun}
          aria-label={sun ? "肌感：日なた（タップで日かげ）" : "肌感：日かげ（タップで日なた）"}
        >
          <span className="feel-word">肌感</span>
          {/* The table's own sky pictures, not ☀☁ characters: a drawn icon centres on the word
              the same in every font. */}
          <WeatherIcon wx={sun ? "sunny" : "cloudy"} size={12} />
        </button>
      )}
    </div>
  );
}

/** 札の説明（ⓘ で開く）：札ごとに、どこの値か。 */
function SourceLegend({ station }: { station: string }) {
  return (
    <div className="source-legend">
      <dl>
        {SOURCE_TAGS.map((t) => (
          <div key={t}>
            <dt>
              <span className={`badge ${sourceKindOf(t)}`}>{sourceKindWord(sourceKindOf(t))}</span>
            </dt>
            <dd>
              {sourceTitle(t)}
            </dd>
          </div>
        ))}
        <div>
          <dt>
            <span className="om">点線</span>
          </dt>
          <dd>府県・週間の日に、その値だけ Open-Meteo（気象庁の予報に無い値：平均・雨の量 など）</dd>
        </div>
      </dl>
      <p className="no-value-head">値が無いときの印</p>
      <NoValueLegend shown={["outside", "absent", "unobserved", "undetermined", "failed"]} incomparable stat />
      <p>
        {BOARD_SOURCE.filled}<OpenMeteoCredit />{BOARD_SOURCE.jma}<JmaForecastLink />{BOARD_SOURCE.range}{OM_BIAS_NOTE[station] && <>{BOARD_SOURCE.bias}<SaidText said={OM_BIAS_NOTE[station]} />。</>}{BOARD_SOURCE.open}
      </p>
    </div>
  );
}

/** A value of five characters or more (−10.7, 1016) steps down one size so it keeps to its column. */
// Five characters or more (−10.7), or four digits (1023 hPa: at full size it ran into the next day's).
const longValue = (text: string) => text.replace(/[^\d.−+\-]/g, "").length >= 5 || text.replace(/\D/g, "").length >= 4;
/** Six characters or more (1016.4 hPa, 12/12 で気圧を 0.1 hPa に)：もう一段下げる。 */
const longerValue = (text: string) => text.replace(/[^\d.−+\-]/g, "").length >= 6;
const sizeClass = (text: string) => (longerValue(text) ? " long longer" : longValue(text) ? " long" : "");

export function CompareBoard({
  onMoving,
  onOpenCalendar,
  wide = false,
  store,
  view,
  today,
  last,
  bounds,
  compareDate,
  compareGap = null,
  metric,
  single = false,
  summaryTable = false,
  moveTarget,
  moveCompare,
  onToggleSun,
  onOpenDay,
  onOpenFeel,
  targetExtra,
  compareExtra,
  compareHow,
  lineup = null,
  onLook,
}: Props) {
  // 並べるの間は、上と下で列の意味が違う（毎日と、毎年など）ので、一緒には滑らせない。
  const together = view.linked && !lineup;
  const sync = useMemo(() => (together ? new StripSync() : null), [together]);
  const bound = lineup ? view.line.linked : view.linked;
  // 札（確定・暫定・速報・府県・週間・補完）の説明：ふだんは隠し、ⓘ で表の下に開く（2026-11-23）。
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const targetDays = useWindow(view.target, bounds.min, bounds.max);
  const compareDays = useWindow(view.linked ? view.target : view.compare, view.linked ? bounds.min : "1977-01-01", view.linked ? bounds.max : last);
  const gestures = useRef(0);
  const hold = (active: boolean) => {
    gestures.current = Math.max(0, gestures.current + (active ? 1 : -1));
    store?.hold(gestures.current > 0);
    onMoving?.(gestures.current > 0);
  };

  // 表に集中 shows nine days (the numbers a size smaller).
  const columns = wide ? 9 : 7;
  // The comparison table drops forecast-only rows (降水確率) — unless its day is a forecast day
  // (翌週, or a カスタム interval into the future).
  const comparePast = comparePastOf(compareDate, today);
  const partner = (d: string) => (view.linked ? matchDate(d, view.mode, view.offset) : d);
  // 対象の表の行：1日のまとめは天気・札・最高・最低・降水（12/6）、ほかは項目の表の行（肌感は気温の表だけ）。
  const targetRows = summaryTable ? SUMMARY_ROWS : rowsOf(metric);
  const targetFeel = !summaryTable && metric.id === "temp";
  const compareRows = rowsOf(metric, comparePast);
  const station = view.station;
  // 今日ここまでの観測（12/15 21:16 決定 ①、#1102 の食い違い）：見出しは列ごとに分けられないので、表の下に 1 回だけ範囲を言う。
  // 差は今日ここまでの値との差。比べる日（compareDate）に対して向きがまだ決まらないときは、このあと変わりうることも添える。
  const soFarNote = (() => {
    const at = (d: string | null | undefined) => (d ? store?.getDay(station, d).row : null);
    const v = (r: WeatherRow | null | undefined, k: string) => (typeof r?.[k] === "number" && Number.isFinite(r[k]) ? (r[k] as number) : null);
    const rest = restTempFor(store, station, view.target, today);
    return boardNote(
      diffSeries(metric)
        .map((x) => x.key)
        .filter(isSoFarItem)
        .map((item) => ({ item, scope: dayScope(at(view.target), station, item, { a: v(at(view.target), item), b: v(at(compareDate), item), digits: 1, day: view.target, today, rest }) })),
    );
  })();
  // 起動の時間：比較の画面で、見ている日と比べる日の数字が両方そろったとき（src/startupTiming.ts、1日は DayDetail）。
  const targetReady = store?.getDay(station, view.target).state === "ready";
  const compareReady = !compareDate || store?.getDay(station, compareDate).state === "ready";
  const firstShown = !single && targetReady && compareReady;
  useEffect(() => {
    if (firstShown) markFirstView("compare");
  }, [firstShown]);
  // ③ 比較の先読みの見直し（rv-9）：見ている日と比べる日の数字が、それぞれいつ出たか。
  useEffect(() => {
    if (!single && targetReady) noteCompareStartup("target");
  }, [single, targetReady]);
  useEffect(() => {
    if (!single && compareDate && compareReady) noteCompareStartup("compare");
  }, [single, compareDate, compareReady]);

  // One band through both centre columns: the selected day and its comparison day read as one pair.
  const boardRef = useRef<HTMLElement>(null);
  const topWrap = useRef<HTMLDivElement>(null);
  const lowWrap = useRef<HTMLDivElement>(null);
  // 並べるの連動：上を滑らせている間、下の列も中身が一緒に滑る。「日付を選ぶ」は決まった日なので滑らない。
  const roll = useRoll(topWrap, lowWrap, targetDays, view.target, columns, !!lineup && view.line.linked && view.line.mode !== "custom");
  const columnsRef = useRef(columns);
  columnsRef.current = columns;
  const [band, setBand] = useState<{ left: number; width: number; top: number; height: number; split: number; lowTop: number } | null>(null);
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const measure = () => {
      const a = topWrap.current?.getBoundingClientRect();
      // 1日: no lower table, the frame is the upper one's alone.
      const b = lowWrap.current?.getBoundingClientRect() ?? a;
      const o = board.getBoundingClientRect();
      if (!a || !b) return;
      const width = a.width / columnsRef.current;
      setBand({
        left: a.left - o.left + width * ((columnsRef.current - 1) / 2),
        width,
        top: a.top - o.top + 2,
        height: b.bottom - a.top - 4,
        // Where the upper table ends and the lower one starts (for the separate frames in 個別).
        split: a.bottom - a.top - 4,
        lowTop: b.top - a.top,
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(board);
    return () => ro.disconnect();
  }, [columns, single]);
  const chip = view.target === today ? null : view.target > today ? "back" : "forward";
  const lineSlots = useMemo(() => new Map(lineup?.slots.map((x) => [x.id, x]) ?? []), [lineup]);
  const lineIds = useMemo(() => [...lineSlots.keys()], [lineSlots]);
  const compareNav = lineup ? (
        <DateNav
          label={sideDayLabel("other", compareDate?.slice(0, 4) ?? "")}
          date={compareDate}
          yearOf={today}
          canBack={!!stepLine(lineup, -1)}
          canForward={!!stepLine(lineup, 1)}
          onStep={(n) => { const d = stepLine(lineup, n); if (d) onLook?.(d); }}
          onOpenCalendar={() => onOpenCalendar("compare")}
          extra={compareExtra}
        />
  ) : (
        <DateNav
          label={sideDayLabel("other", compareDate?.slice(0, 4) ?? "")}
          date={compareDate}
          yearOf={today}
          canBack={view.linked ? view.target > bounds.min : view.compare > "1977-01-01"}
          canForward={view.linked ? view.target < bounds.max : view.compare < last}
          onStep={(n) => (view.linked ? moveTarget(addDays(view.target, n)) : moveCompare(addDays(view.compare, n)))}
          onOpenCalendar={() => onOpenCalendar("compare")}
          extra={compareExtra}
        />
  );

  const years = !!lineup && new Set(lineup.slots.map((x) => x.year)).size > 1;
  const lineAt = lineup ? lineup.slots.findIndex((x) => x.date === (lineup.look ?? lineup.base)) : 0;
  const lineColumn = (slot: Slot) => {
    const i = lineup!.slots.indexOf(slot);
    // 前後の日を描くのは、見えている列だけ。
    return (
      <RollCell
        roll={Math.abs(i - lineAt) <= (columns + 1) / 2 ? roll : null}
        render={(n) => {
          const date = rolledDate(lineup!, view.line, i, n);
          const target = addDays(view.target, n);
          // 見ている日そのものの列は、自分との差（0）でなく「—」。
          const other = date === target ? null : target;
          return (
            <Column
              store={store}
              station={station}
              today={today}
              date={date}
              year={years ? (date ? +date.slice(0, 4) : slot.year) : undefined}
              metric={metric}
              rows={compareRows}
              feelRow={metric.id === "temp"}
              faded={!!date && date > last}
              onOpenFeel={onOpenFeel}
              against={other}
              onOpen={date ? () => onOpenDay(date, view.target, "compare") : undefined}
              summaryOther={other}
            />
          );
        }}
      />
    );
  };

  return (
    // Each table's centre column is framed (the frames do not cross the comparison header).
    <section ref={boardRef} className="board linked-band">
      {/* A frame round each table's centre column. 連動 or not is told by the 連動 button (and the
          frames' line: solid when the days move together, dashed when apart); nothing joins the two
          frames, so nothing runs through the comparison header's controls (#151). */}
      {band && (
        <>
          <div className={bound ? "center-band" : "center-band apart"} style={{ left: band.left, width: band.width, top: band.top, height: band.split }} aria-hidden />
          {!single && (
            <div
              className={bound ? "center-band" : "center-band apart"}
              style={{ left: band.left, width: band.width, top: band.top + band.lowTop, height: band.height - band.lowTop }}
              aria-hidden
            />
          )}
        </>
      )}
      <div className="side side-target">
        <DateNav
          label={sideDayLabel("target", view.target.slice(0, 4))}
          date={view.target}
          role={dayRole(view.target, today)}
          yearOf={today}
          canBack={view.target > bounds.min}
          canForward={view.target < bounds.max}
          onStep={(n) => moveTarget(addDays(view.target, n))}
          onOpenCalendar={() => onOpenCalendar("target")}
          todayChip={chip}
          onToday={() => moveTarget(today)}
          extra={
            <>
              <InfoButton open={sourcesOpen} onToggle={() => setSourcesOpen(!sourcesOpen)} what="値の出どころの説明" />
              {targetExtra}
            </>
          }
        />
        <div className="side-body" data-rows={summaryTable ? "summary" : metric.id}>
          <Labels metric={metric} rows={targetRows} feelRow={targetFeel} sun={view.sun} onToggleSun={onToggleSun} />
          <div className="strip-wrap" ref={topWrap}>
            <Strip
              id="target"
              columns={columns}
              dates={targetDays}
              center={view.target}
              selectable={(d) => d >= bounds.min && d <= bounds.max}
              sync={sync}
              onSettle={moveTarget}
              onGesture={hold}
              renderColumn={(d) => (
                <Column
                  store={store}
                  station={station}
                  today={today}
                  date={d}
                  metric={metric}
                  rows={targetRows}
                  feelRow={targetFeel}
                  faded={d < bounds.min || d > bounds.max}
                  onOpenFeel={onOpenFeel}
                  onOpen={() => onOpenDay(d, view.linked ? matchDate(d, view.mode, view.offset) : addDays(view.compare, diffDays(view.target, d)), "target")}
                  summaryOther={single ? null : view.linked ? matchDate(d, view.mode, view.offset) : addDays(view.compare, diffDays(view.target, d))}
                />
              )}
            />
          </div>
        </div>
        {sourcesOpen && <SourceLegend station={station} />}
      </div>

      {!single && (
      <div className="side side-compare">
        {compareHow && (
          <div className="compare-how">
            <span className="compare-how-label">比べ方</span>
            {compareHow}
          </div>
        )}
        {compareNav}
        {compareGap && (
          <p className="compare-gap" role="status">
            {compareGap}
          </p>
        )}
        <div className={lineup ? "side-body lineup" : "side-body"}>
          <Labels metric={metric} rows={compareRows} feelRow={metric.id === "temp"} sun={view.sun} onToggleSun={onToggleSun} diffs />
          <div className="strip-wrap" ref={lowWrap}>
            {lineup ? (
              <Strip
                // 比べ方が替わったら作り直して、真ん中の日に置く。
                key={`line-${view.line.mode}`}
                id="lineup"
                columns={columns}
                dates={lineIds}
                center={compareDate ?? lineup.base}
                selectable={(id) => !!lineSlots.get(id)?.date}
                onSettle={(d) => onLook?.(d)}
                onGesture={hold}
                renderColumn={(id) => lineColumn(lineSlots.get(id)!)}
              />
            ) : (
            /* 連動 and 個別 lay this strip out differently (the target's days vs its own): switching
                builds it anew, standing on the comparison day at once — no glide through other days. */
            <Strip
              key={view.linked ? "linked" : "own"}
              id="compare"
              columns={columns}
              dates={compareDays}
              center={view.linked ? view.target : view.compare}
              selectable={(d) => (view.linked ? d >= bounds.min && d <= bounds.max : d >= "1977-01-01" && d <= last)}
              sync={sync}
              onSettle={view.linked ? moveTarget : moveCompare}
              onGesture={hold}
              renderColumn={(d) => (
                <Column
                  store={store}
                  station={station}
                  today={today}
                  date={partner(d)}
                  metric={metric}
                  rows={compareRows}
                  feelRow={metric.id === "temp"}
                  onOpenFeel={onOpenFeel}
                  against={view.linked ? d : addDays(view.target, diffDays(view.compare, d))}
                  faded={view.linked ? d < bounds.min || d > bounds.max : d < "1977-01-01" || d > last}
                  onOpen={() => {
                    const shown = partner(d);
                    if (shown) onOpenDay(shown, view.linked ? d : addDays(view.target, diffDays(view.compare, d)), "compare");
                  }}
                  summaryOther={view.linked ? d : addDays(view.target, diffDays(view.compare, d))}
                />
              )}
            />
            )}
          </div>
        </div>
        {soFarNote && <p className="compare-gap board-sofar"><SaidText said={soFarNote} /></p>}
        {/* 比較日のまとめ（README 7.5）は 12/18 に外した（渡辺さん「これも不要です」：比較日の天気の 1 文・比べる条件・週で見ると）。 */}
      </div>
      )}

    </section>
  );
}

