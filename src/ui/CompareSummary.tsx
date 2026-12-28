// The two days side by side, laid out like the table: the target day (upper table) on the left,
// the comparison day (lower table) on the right; item and difference in the middle.
//
// Compact: one line per item (value · "item diff" · value), the chosen item highlighted.
// 2026-11-24 渡辺さん（1日画面と同じ考え方）：並べるのは帯で選んだ仲間の項目だけ。ほかの項目は「ほかの項目も見る」で開く。
//   気温：最高・最低・平均／空・光：日射・日照・日の出／雨・風：降水・風速・主な風向／大気：湿度・視程（最小）・気圧最高・気圧最低
//   肌感 β の行は気温の仲間だけ。
// Minimised: a single line for the chosen item (max and min for temperature) — by ▴/▾ (remembered
// on this device), and on its own once the summary's dates have scrolled out of the sheet: the line
// then docks under the sheet's head (outside the scrolling area, covering nothing); tapping it
// scrolls back up.

import { dayRelOf } from "../../shared/claims/dayRef";
import type { SourceTag } from "../../shared/claims/source";
import { sourceTag } from "../sourceTag";
import { Fragment, type ReactNode, useContext, useEffect, useLayoutEffect, useRef, useState, Suspense } from "react";
import type { CalendarSide } from "./CalendarModal";
import type { TempHead } from "../../shared/claims/dayTile";
import type { ComfortMiss } from "../../shared/claims/fetched";
import { comfortMissSaid, missingSaid } from "../fetchedSaid";
import { claimMissingOf, dayClaimOf } from "../data/dayClaimOf";
import { formatNumber } from "../../shared/numbers";
import { createPortal } from "react-dom";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { dailyRadiation, extremeNote, hourlyExtreme } from "../chartMetrics";
import type { WeatherStore } from "../data/store";
import { restTempFor } from "./restTemp";
import { shownClock, shownSun } from "../data/sun";
import { dayFigure } from "../sourceTag";
import { digitsOf, lineLabel, lineValues, num, UNIT, yearMark } from "../design/format";
import { dayScope, restNote } from "../dayDiff";
import { comfortPlaceSaid, minutesDiffOf, shownDiffOf, spanDiffSaid } from "../shownDiff";
import { headNoteSaid, headPairOf, headPairSaid, mainWindRow, rowHeadOf, tempHeadSaid } from "./day/tileWords";
import { summaryCells } from "./chartDiff";
import type { Said } from "../../shared/said";
import { arrowDiffText, joined, signedDiffText } from "./DiffText";
import { SaidText } from "./SaidText";
import { seriesInsufficient } from "../compareBoardRead";
import type { DataColor } from "../design/tokens";
import { Badge, Button, CheckGlyph, confidenceOfRow, DayLabel, Glyph, SwipeHint } from "./kit";
import type { MetricId } from "../metrics";
import { useSwipeDays } from "./useSwipeDays";
import { TyphoonTag } from "./TyphoonTag";
import { DayWeatherIcon } from "./WeatherIcon";
import { dayWeatherOf } from "../../shared/dayWeather";
import { breakBeforeTurns, dayWeatherWords } from "../../shared/weatherWords";
import { useAirDays } from "../data/air";
import { ITEM_GROUPS } from "./ItemBar";
import { windSummary } from "../../shared/windDirection";
import { chosenRows, extremeNoteParts, otherYear } from "../compareSummaryRead";
import { BetaContext } from "../beta/settings";
import { baselineStateOf, driversOfDay, useBaselineHistory } from "../beta/useBaseline";
import type { BaselineState } from "../beta/adaptation";
import { beyondComfort, comfortRange, centreUnknown, ensembleState, LEARNING_LABELS, type LearningView, type State } from "../beta/comfort";
import type { BetaSettings } from "../beta/settings";
import { daytimeFeel, type FeelSettings } from "../../shared/feel";
import { BasisSheet, ReportSheet } from "./lazyScreens";
import { useCentreVisible } from "../beta/useReports";
import { FeelContext } from "./FeelBar";
import "./compareOverview.css";
import type { GlanceTiles } from "./DayGlance";
import type { Item as GlanceItem } from "./DayBars";
import { CENTRE_NOTE, centreUnknownText } from "../beta/learningText";
import { BASIS, ROW_NAME } from "../partText";

interface Props {
  store: WeatherStore | null;
  station: string;
  target: string;
  other: string | null;
  today: string;
  /** The item chosen in the chips: its row is highlighted. */
  metric?: MetricId;
  /** Swipe sideways: move the selected day by ±1. */
  onStep?: (days: number) => void;
  /** Tap a date to pick it from the calendar. */
  pick?: (side: CalendarSide) => void;
  /** 押して選べる側（既定は両方）。今日のページは比較の側だけ（今日は動かさない）。 */
  pickSides?: readonly CalendarSide[];
  /** 比較の「まとめ」（12/10 渡辺さん a、見本）：仲間ごとに見出しを付けて、全部の項目を並べる。 */
  all?: boolean;
  /**
   * まとめの面（12/18 渡辺さん 案 A「概要｜表 で 1日と同じ形」）：概要は 1日の概要と同じ札（気温・降水・日照・風・湿度・気圧・空気）で、
   * 札の数は対象日、下に小さく比較日と差（数は表と同じ cells）。表は今までの表。渡さないときは表。
   */
  face?: "overview" | "table";
  /** 概要の日付の下に置く物（今日の答え）。 */
  top?: ReactNode;
  /**
   * 概要の札の部品。「比べる」の画面が渡す（後から読む部品なので、ここから直に読まない。src/ui/boardParts.ts）。
   * 渡さなければ札を出さない（「今日」のページ：札は top の配置が持つ。帯だけ使う、12/19）。
   */
  tiles?: typeof GlanceTiles;
  /** 概要の札の下に置く物（前後の日との言葉）。 */
  bottom?: ReactNode;
  /**
   * 1 行に畳めるか（既定は畳める）。「今日」のページは畳まない：畳むと top と bottom ごと消え、しかも畳んだ覚え書きは「比べる」と共通なので、
   * 比べるのまとめを畳むと、次に開いた「今日」が日付の行だけになっていた（12/28 外部レビュー T02。今日の答えは押さずに見える、段3）。
   */
  foldable?: boolean;
}

const COLLAPSED = "weather-note:summary-collapsed";

function kindOf(store: WeatherStore | null, station: string, date: string): SourceTag | null {
  const day = store?.getDay(station, date);
  if (day?.state !== "ready" || !day.row) return null;
  return sourceTag(day.row, day.kind) || null;
}

// 日の呼び方・日の出の差・主な風向・極値の添え書き・上限つきの差・並べる行は src/compareSummaryRead.ts（段1 比べ、12/11 に移した）。

interface Row {
  key: string;
  /** The chip this row belongs to. */
  metric: MetricId;
  /** Not on the one-line summary (平均：the line keeps 最高／最低). */
  minor?: boolean;
  /** 行の名前。今日ここまで・見込みを言い分ける行（最高・最低・降水）は、見出しの状態。 */
  label: string | TempHead;
  unit: string;
  tone?: string;
  digits: number;
  a: number | null;
  b: number | null;
}

const rowLabel = (r: Row): ReactNode => (typeof r.label === "string" ? r.label : <SaidText said={tempHeadSaid(r.label)} />);
/** 1 行に畳んだまとめの、選んだ項目の名前（1 つか 2 つ）。 */
const lineName = (rows: readonly Row[]): ReactNode => {
  const [p, q] = rows.map((r) => r.label);
  if (p && q && typeof p !== "string" && typeof q !== "string") return <SaidText said={headPairSaid(headPairOf(p, q))} />;
  return rows.length === 1 ? rowLabel(rows[0]) : lineLabel(rows.map((r) => r.label).filter((l) => typeof l === "string"));
};

function useCollapsed(): [boolean, (v: boolean) => void] {
  const [v, set] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSED) === "1";
    } catch {
      return false;
    }
  });
  return [
    v,
    (next) => {
      set(next);
      try {
        localStorage.setItem(COLLAPSED, next ? "1" : "0");
      } catch {
        // Not remembering is harmless.
      }
    },
  ];
}

export function CompareSummary({ store, station, target, other, today, metric, onStep, pick, pickSides = ["target", "compare"], all = false, face = "table", top, bottom, tiles, foldable = true }: Props) {
  const swipe = useSwipeDays(onStep);
  /** A date that opens its calendar when tapped (a button only when picking is offered). */
  const dateButton = (side: "target" | "compare", children: ReactNode) =>
    pick && pickSides.includes(side) ? (
      <button
        className="cs-date-btn"
        onClick={(e) => {
          e.stopPropagation();
          pick(side);
        }}
        aria-label={side === "target" ? "対象日を選ぶ" : "比較日を選ぶ（区間をカスタムに）"}
      >
        {children}
      </button>
    ) : (
      children
    );
  const swipeDock = useSwipeDays(onStep);
  // The day a sideways pull goes to, shown in the space it opens.
  const hint = (pull: number) => <SwipeHint pull={pull} prev={addDays(target, -1)} next={addDays(target, 1)} />;
  const [folded, setCollapsed] = useCollapsed();
  const collapsed = foldable && folded;
  const full = useRef<HTMLElement>(null);
  const heads = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);
  // The pinned line docks in the sheet's slot under its head (outside the scrolling area).
  const [dock, setDock] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    setDock((full.current?.closest(".sheet")?.querySelector(".sheet-dock") as HTMLElement | null) ?? null);
  }, [collapsed]);
  // Pinned as soon as the summary's head line (the two dates) has scrolled out of the top — the
  // rows below may still show, but without their dates they no longer say which day is which.
  useEffect(() => {
    const el = heads.current;
    const root = el?.closest(".sheet-body") as HTMLElement | null;
    if (!el || !root) return setPinned(false);
    const io = new IntersectionObserver(
      ([e]) => setPinned(!e.isIntersecting && e.boundingClientRect.bottom <= (e.rootBounds?.top ?? 0) + 1),
      { root, threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [collapsed]);
  const rowOf = (d: string | null): WeatherRow | null => (d ? (store?.getDay(station, d).row ?? null) : null);
  const hoursOf = (d: string | null) => (d ? (store?.getHours(station, d).rows ?? null) : null);
  const a = rowOf(target);
  const b = rowOf(other);
  // 日の出・日の入りは計算の値（src/data/sun.ts shownSun、2026-11-19）。
  const sunA = shownSun(target, station);
  const sunB = other ? shownSun(other, station) : null;
  const years = otherYear(target, other);
  // β: each day against its own recent past (最近の基準), in the air, in the sun and in the shade.
  const beta = useContext(BetaContext);
  const feelSettings = useContext(FeelContext);
  useBaselineHistory(store, station, beta.enabled ? [target, other] : [], "summary-baseline");
  const stA = baselineStateOf(store, station, target, beta.alpha);
  const stB = baselineStateOf(store, station, other, beta.alpha);
  const centreVisible = useCentreVisible();
  const depA = comfortOfDay(store, station, target, a, hoursOf(target), stA, beta, feelSettings);
  const depB = comfortOfDay(store, station, other, b, hoursOf(other), stB, beta, feelSettings);
  const [reporting, setReporting] = useState(false);
  // ほかの仲間の項目（ふだん畳む、2026-11-24）。
  const [more, setMore] = useState(false);
  // 空気（11/25）：PM2.5 の平均・黄砂の最大（CAMS）・介良局の実測の平均。空気の仲間のとき・ほかの項目を開いたときだけ読む。
  // 比較の「まとめ」（all）は全部の項目を並べるので、はじめから読む（外部の確かめ 12/10：先に「空気」を開かないと「—」のままだった）。
  const airDays = useAirDays(station, [target, other], all || metric === "visibility" || more);
  const airOf = (d: string | null) => (d ? (airDays.get(d) ?? null) : null);
  const [basis, setBasis] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 3000);
    return () => clearTimeout(t);
  }, [saved]);

  // One line per value. 桁は表と同じ 1 つの表（format.ts の digitsOf、量の定義の桁。12/12 渡辺さん）：
  // 前は全部の行を小数 1 桁にしていて、同じ 2 日の湿度・気圧の差が表（±0）とまとめ（+0.8）で違って出た。
  const r = (key: string, metric: MetricId, label: Row["label"], unit: string, a: number | null, b: number | null, tone?: DataColor): Row => ({
    key,
    metric,
    label,
    unit,
    tone,
    digits: digitsOf(unit),
    a,
    b,
  });
  // 今日ここまでの観測（12/15 21:16 決定 ①、#1102 の食い違い）：行の見出しで範囲を言い、向きがまだ決まらないときは行の下に 1 行添える（比較のグラフと同じ決まり、src/dayDiff.ts）。
  // 見出しは「ここまでの最高」（ひと目の札と同じ。左の列が今日の列なので「今日」は重ねない。真ん中の列が狭く、長い見出しは差に重なった：12/16 の見本）。
  // 今日の予報の値は「最高の見込み」（同じく札と同じ）。
  const lead = (key: "max" | "min" | "rain") => {
    const scope = dayScope(a, station, key, { a: num(a?.[key]), b: num(b?.[key]), digits: digitsOf(key === "rain" ? UNIT.rain : UNIT.temp), day: target, today, rest: restTempFor(store, station, target, today) });
    // 今日の予報の値は「最高の見込み」（ひと目の札の見出しと同じ言葉、shared/words/dayTile.ts。12/17 渡辺さん「おすすめで」：同じ値に同じ言葉）。
    // ほかの日はまるごと予報か実績なので、見出しはそのまま（札と同じ）。
    return { note: restNote(scope), head: rowHeadOf(key, scope.target, target === today) };
  };
  const rows: Row[] = [
    r("max", "temp", lead("max").head, UNIT.temp, num(a?.max), num(b?.max), "hot"),
    r("min", "temp", lead("min").head, UNIT.temp, num(a?.min), num(b?.min), "cold"),
    // 平均は表の「平均」と同じ値（日の行の temp、chartMetrics の気温の平均）。
    { ...r("temp", "temp", ROW_NAME.mean, UNIT.temp, num(a?.temp), num(b?.temp), "mean"), minor: true },
    r("rain", "rain", lead("rain").head, UNIT.rain, num(a?.rain), num(b?.rain), "rain"),
    r("radiation", "radiation", ROW_NAME.radiation, UNIT.radiation, dailyRadiation(a, hoursOf(target), null, station), dailyRadiation(b, hoursOf(other), null, station), "radiation"),
    r("sun", "light", ROW_NAME.sun, UNIT.hours, num(a?.sun), num(b?.sun), "sun"),
    r("humidity", "humidity", ROW_NAME.humidity, UNIT.percent, num(a?.humidity), num(b?.humidity), "humidity"),
    r("wind", "wind", ROW_NAME.wind, UNIT.wind, num(a?.wind), num(b?.wind), "wind"),
    // 空気（11/25）：日の平均・最大（CAMS）と実測の平均。整数で（PM2.5・黄砂は µg/m³ の整数で読む）。
    r("pmMean", "visibility", ROW_NAME.pmMean, "µg/m³", airOf(target)?.pmMean ?? null, airOf(other)?.pmMean ?? null, "pm25"),
    r("dustMax", "visibility", ROW_NAME.dustMax, "µg/m³", airOf(target)?.dustMax ?? null, airOf(other)?.dustMax ?? null, "dust"),
    r("measuredPm", "visibility", ROW_NAME.measuredPm, "µg/m³", airOf(target)?.measuredMean ?? null, airOf(other)?.measuredMean ?? null),
    // 視程は表と同じ最小（chartMetrics の視程、1時間の値のいちばん小さいもの）。上限（20 km以上）は値と差で保つ（summaryCells、R8-04）。
    r("visibilityMin", "visibility", ROW_NAME.visibilityMin, "km", hourlyExtreme(hoursOf(target), "visibility", "min"), hourlyExtreme(hoursOf(other), "visibility", "min"), "visibility"),
    r("pMax", "pressure", ROW_NAME.pressureMax, UNIT.pressure, hourlyExtreme(hoursOf(target), "pressure", "max"), hourlyExtreme(hoursOf(other), "pressure", "max"), "pressureHigh"),
    r("pMin", "pressure", ROW_NAME.pressureMin, UNIT.pressure, hourlyExtreme(hoursOf(target), "pressure", "min"), hourlyExtreme(hoursOf(other), "pressure", "min"), "pressureLow"),
  ];

  // 日の値と差の書き方は表と同じ（桁は項目ごとに 1 つ、src/sourceTag.ts dayFigure、2026-11-24・11/29）。上限のある行（視程最小）は「20以上」「不明」
  // 「+7.9以上」で、日のグラフの表と同じ判定（src/ui/chartDiff.ts summaryCells、R8-04）。広げた表示・畳んだ1行・固定表示で同じ。
  // 観測の方法が違う日どうし（視程の目視と自動）は、両日の値を残して差だけ「比べられない」（12/4 19:51 渡辺さん）。
  // 資料不足（「]」）は値に札、差は出さない（DS-10、12/12 渡辺さん）。
  const cells = (row: Row) => summaryCells(row.key, row.a, row.b, row.digits, (v, side) => dayFigure(side === "a" ? a : b, row.key, v, row.digits), { dates: [target, other], insufficient: { a: seriesInsufficient(a, row.key), b: seriesInsufficient(b, row.key) } });
  const value = (v: number | null, text: string) =>
    v == null ? (
      <span className="cs-none">—</span>
    ) : (
      // The number alone, in a box of one width (#151 grid): right-aligned, so the decimal points
      // stand in one line down each side.
      <span className="cs-num">
        {text}
      </span>
    );

  const head = (d: string | null, r: WeatherRow | null, side: "a" | "b") => {
    if (!d) return <span className="cs-none">{BASIS.noDay}</span>;
    const rel = dayRelOf(d, today);
    const kind = kindOf(store, station, d);
    const words = dayWeatherWords(dayWeatherOf(r, station));
    return (
      // Always two lines, whatever the day: the date (and 今日, the sky) above, the data's state under
      // it. Each side leans toward the middle, as its numbers below do, so a long and a short day
      // sit the same way instead of wrapping differently.
      <span className={`cs-head cs-${side}`}>
        <span className="cs-head-line">
          {rel && <Badge kind={rel} />}
          <span className="cs-date">{dateButton(side === "a" ? "target" : "compare", <DayLabel date={d} year={years && d === other} />)}</span>
          <DayWeatherIcon row={r} station={station} />
          {d && <TyphoonTag date={d} inline />}
        </span>
        {/* 札の横に天気の言葉（雨のち曇り、推定は（推定）。12/6 渡辺さん）。絵と同じ元（dayWeatherOf）。無い日は何も出さない。 */}
        <span className="cs-head-state">
          {kind && <Badge kind={kind} confidence={confidenceOfRow(r)} />}
          {words && <span className="cs-head-words wx-words">{breakBeforeTurns(words)}</span>}
        </span>
      </span>
    );
  };

  const toggle = foldable && (
    <button
      className="cs-toggle"
      onClick={() => setCollapsed(!collapsed)}
      aria-expanded={!collapsed}
      aria-label={collapsed ? "比較を広げる" : "比較を畳む"}
    >
      <Glyph name={collapsed ? "down" : "up"} size="12px" />
    </button>
  );

  // 帯で選んだ仲間（src/ui/ItemBar.tsx）の項目だけを並べ、ほかは「ほかの項目も見る」で（2026-11-24）。
  const group = ITEM_GROUPS.find((g) => g.items.includes(metric ?? "temp")) ?? ITEM_GROUPS[0];
  const inGroup = rows.filter((r) => group.items.includes(r.metric));
  const others = rows.filter((r) => !group.items.includes(r.metric));
  // 主な風向（16方位の最頻、1日画面と同じ windSummary）：雨・風の仲間の行。
  const dir = (d: string | null) => {
    const h = hoursOf(d);
    const w = h?.length ? windSummary(h) : null;
    return mainWindRow(w);
  };
  const textRow = (key: string, label: string, ta: ReactNode, tb: ReactNode, diff: Said | null) => (
    <div key={key} className={`cs-row cs-sun${ta == null && (!other || tb == null) ? " empty" : ""}`}>
      <span className="cs-val cs-a">{ta ?? "—"}</span>
      <span className="cs-mid cs-grid">
        <span className="cs-label">{label}</span>
        <span className="cs-diff">{diff && <SaidText said={diff} />}</span>
      </span>
      <span className="cs-val cs-b">{other ? (tb ?? "—") : "—"}</span>
    </div>
  );
  const sunRow = textRow("sun-times", ROW_NAME.sunTimes, `${shownClock(sunA.rise)}–${shownClock(sunA.set)}`, sunB ? `${shownClock(sunB.rise)}–${shownClock(sunB.set)}` : null, minutesDiffOf(sunA.rise, sunB?.rise ?? null));
  const dirText = (d: string | null) => {
    const said = dir(d);
    return said && <SaidText said={said} />;
  };
  const dirRow = textRow("wind-dir", ROW_NAME.windDir, dirText(target), dirText(other), null);
  // 時間から出す日の最高・最低（気圧・視程）の添え書き（12/4 16:30 渡辺さん、chartMetrics の extremeNote）：その項目の最後の行の下に、
  // 20〜23 時間の観測から出した側は「観測できた範囲」、今日で観測がそろう前は理由を 1 行。
  const NOTE_AFTER: Record<string, string> = { pMin: "pressure", visibilityMin: "visibility" };
  const obsNote = (r: Row) => {
    const so = r.key === "max" || r.key === "min" || r.key === "rain" ? lead(r.key) : null;
    if (so?.note)
      return (
        <p className="compare-gap cs-sofar" style={{ gridColumn: "1 / -1" }}>
          <SaidText said={headNoteSaid(so.head, so.note)} />
        </p>
      );
    const key = NOTE_AFTER[r.key];
    if (!key) return null;
    const na = extremeNote(hoursOf(target), key, target, today);
    const nb = other ? extremeNote(hoursOf(other), key, other, today) : null;
    const { partial, waiting } = extremeNoteParts(na, nb);
    return (
      <>
        {partial && (
          <div className="cs-row cs-sun cs-partial">
            <span className="cs-val cs-a">{partial.a}</span>
            <span className="cs-mid" />
            <span className="cs-val cs-b">{partial.b}</span>
          </div>
        )}
        {waiting.map((t) => (
          <p key={t} className="compare-gap cs-waiting" style={{ gridColumn: "1 / -1" }}>
            {t}
          </p>
        ))}
      </>
    );
  };
  const numRow = (r: Row) => (
    <Fragment key={r.key}>
    {/* 両方とも値が無い行は、行を残したまま名前を薄く（日を替えても行の位置が動かない。12/10 渡辺さん A）。 */}
    <div className={`cs-row${r.metric === metric ? " chosen" : ""}${r.a == null && r.b == null ? " empty" : ""}`}>
      <span className={`cs-val cs-a${r.tone ? ` tone-${r.tone}` : ""}`}>{value(r.a, cells(r).a)}</span>
      {/* The unit once, after the name (as in the readouts); the difference right-aligned in its column. */}
      <span className="cs-mid cs-grid">
        <span className="cs-label">
          {rowLabel(r)}
          <small className="unit">{r.unit}</small>
        </span>
        {/* 上限つきの差（「−18.3以下」）：「以上」「以下」は小さく同じ行に（12/10 渡辺さん A） */}
        <span className="cs-diff">{signedDiffText(cells(r).diff, "cs-bound")}</span>
      </span>
      <span className={`cs-val cs-b${r.tone ? ` tone-${r.tone}` : ""}`}>{value(r.b, cells(r).b)}</span>
    </div>
    {obsNote(r)}
    </Fragment>
  );
  const extra = (id: string) => (id === "sky" ? [sunRow] : id === "rainwind" ? [dirRow] : []);
  const otherGroups = ITEM_GROUPS.filter((g) => g !== group);

  // The line for the chosen item: its row(s) only, in one unit and two at most (format.ts lineValues).
  const lineRows = lineValues(chosenRows(rows, metric));
  const short = (side: "a" | "b", r: Row) => cells(r)[side];
  const line = (pinned: boolean) => (
    <section
      className={pinned ? "compare-summary collapsed pinned" : "compare-summary collapsed"}
      aria-label="対象日と比較日（1行）"
      onClick={pinned ? () => full.current?.closest(".sheet-body")?.scrollTo({ top: 0, behavior: "smooth" }) : undefined}
    >
      {/* Which side is which, said in words: 対象 on the left, 比較 on the right (as in the table).
          One row across the card, each side at its own end; another year reads as 'YY. */}
      <span className="cs-line-dates">
        <span className="cs-line-date">
          <small className="cs-side">対象</small>
          {dayRelOf(target, today) && <Badge kind={dayRelOf(target, today)!} />}
          {dateButton("target", <DayLabel date={target} />)}
          <DayWeatherIcon row={a} station={station} />
          <TyphoonTag date={target} inline />
        </span>
        <span className="cs-line-date">
          <small className="cs-side">比較</small>
          {other &&
            dateButton(
              "compare",
              <span className="day-label">
                {years && <small className="cs-year">{yearMark(other)}/</small>}
                <DayLabel date={other} />
              </span>,
            )}
          <DayWeatherIcon row={b} station={station} />
          {other && <TyphoonTag date={other} inline />}
        </span>
      </span>
      <span className="cs-line cs-a">
        {lineRows.map((r, i) => (
          <span key={r.key} className={r.tone ? `tone-${r.tone}` : undefined}>
            {i > 0 && <span className="cs-slash">/</span>}
            {short("a", r)}
          </span>
        ))}
        <small>{lineRows[0].unit}</small>
      </span>
      <span className="cs-mid cs-line-mid">
        <span className="cs-label">{lineName(lineRows)}</span>
        <span className="cs-diff">{joined(lineRows.map((r) => signedDiffText(cells(r).diff) ?? "—"), " / ")}</span>
      </span>
      <span className="cs-line cs-b">
        {lineRows.map((r, i) => (
          <span key={r.key} className={r.tone ? `tone-${r.tone}` : undefined}>
            {i > 0 && <span className="cs-slash">/</span>}
            {short("b", r)}
          </span>
        ))}
        <small>{lineRows[0].unit}</small>
      </span>
      {!pinned && toggle}
    </section>
  );

  if (collapsed)
    return (
      <>
      <div className="swipe-frame sticky-line">
        {hint(swipe.pull)}
        <div ref={swipe.ref} className="cs-wrap swipeable" style={swipe.style}>
          {line(false)}
        </div>
      </div>
      </>
    );

  return (
    <>
      {/* Pinned: the line docks under the sheet's head, outside the scrolling area, so it never covers
          anything. Outside a sheet (no dock), a zero-height sticky holder beside the summary overlays it. */}
      {dock ? (
        pinned &&
        createPortal(
          <div className="swipe-frame cs-dock">
            {hint(swipeDock.pull)}
            <div ref={swipeDock.ref} className="swipeable" style={swipeDock.style}>
              {line(true)}
            </div>
          </div>,
          dock,
        )
      ) : (
        <div className="cs-pin" aria-hidden={!pinned}>
          {pinned && line(true)}
        </div>
      )}
    <div className="swipe-frame">
    {hint(swipe.pull)}
    <div ref={swipe.ref} className="cs-wrap swipeable" style={swipe.style}>
    <section ref={full} className="compare-summary compact" aria-label="対象日と比較日">
      <div ref={heads} className="cs-heads">
        {head(target, a, "a")}
        <span className="cs-vs">比較</span>
        {head(other, b, "b")}
        {toggle}
      </div>

      {all && face === "overview" && (
        <div className="cs-ov-wrap">
          {top}
          {tiles && <Overview Tiles={tiles} store={store} row={a} station={station} date={target} today={today} rows={rows} cells={cells} hasOther={other != null} answered={top != null} />}
          {bottom}
        </div>
      )}
      {all && face === "table" &&
        ITEM_GROUPS.map((g) => [
          <p key={`h-${g.id}`} className="cs-group-head">{g.label}</p>,
          ...rows.filter((r) => g.items.includes(r.metric)).map(numRow),
          ...extra(g.id),
        ])}
      {!all && inGroup.map(numRow)}
      {!all && extra(group.id)}
      {!all && <Button size="sm" className="cs-more" aria-expanded={more} onClick={() => setMore(!more)}>
        <Glyph name={more ? "up" : "down"} size="12px" />
        {more ? "ほかの項目を閉じる" : "ほかの項目も見る"}
      </Button>}
      {!all && more &&
        otherGroups.map((g) => [...others.filter((r) => g.items.includes(r.metric)).map(numRow), ...extra(g.id)])}

      {face === "table" && beta.enabled && group.id === "temp" && <BetaRows a={depA} b={depB} loadingA={stA.state === "loading"} loadingB={stB.state === "loading"} onReport={target === today ? () => setReporting(true) : undefined} onBasis={() => setBasis(true)} saved={saved} learning={beta.learning} hidden={{ a: !centreVisible(target), b: other != null && !centreVisible(other) }} />}
    </section>
    </div>
    </div>
    {basis && <Suspense fallback={null}><BasisSheet store={store} station={station} target={target} other={other} onClose={() => setBasis(false)} /></Suspense>}
    {reporting && <ReportSheet store={store} station={station} today={today} onClose={() => setReporting(false)} onSaved={() => setSaved(true)} />}
    </>
  );
}

/**
 * まとめの概要（12/18 渡辺さん 案 A、「デザインはちゃんと揃えてください」）：1日の概要と同じ絵の札（GlanceTiles。輪・棒・風向き・24マスも同じ）で、
 * 札の数は対象日、下に小さく「比較日 ○ ↑ 差」の 1 行。比較日の数と差は表と同じ cells（丸め・資料不足・上限の決まりも表と同じ）。
 * 差の向きは矢印で言い、色は付けない（色は項目の値だけ、design-system 2.1）。札は押さない（下にグラフが無い）。
 */
const VS_KEYS: Partial<Record<GlanceItem, string[]>> = { rain: ["rain"], sun: ["sun"], wind: ["wind"], humidity: ["humidity"], pressure: ["pMin", "pMax"], air: ["pmMean"] };
function Overview({ Tiles, store, row, station, date, today, rows, cells, hasOther, answered }: { Tiles: typeof GlanceTiles; store: WeatherStore | null; row: WeatherRow | null; station: string; date: string; today: string; rows: Row[]; cells: (r: Row) => ReturnType<typeof summaryCells>; hasOther: boolean; answered: boolean }) {
  // 行が無いわけ（S-03）：読み込み中だけを骨組みに。失敗・記録なしは、日ごとの概要（DayGlance）と同じ言葉で言う（12/28 外部レビュー C04）。
  if (!row) {
    const why = claimMissingOf(dayClaimOf(store, station, date, today, "max"), today);
    return why ? <p className="dg-empty dd-hint"><SaidText said={missingSaid(why)} /></p> : <div className="dg-empty skeleton" />;
  }
  // 今日の答えが上にあるとき（「今日」のページ）は、答えと同じ差（気温・降水）の札を出さない（同じ差を 2 か所で言わない）。
  const vs = (it: GlanceItem, k?: string) => {
    const keys = k ? [k] : (VS_KEYS[it] ?? []);
    const rs = keys.map((key) => rows.find((r) => r.key === key)).filter((r): r is Row => r != null);
    if (!hasOther || !rs.length) return null;
    const b = rs.map((r) => (r.b == null ? "—" : cells(r).b)).join("〜");
    return <small className="dg-s cs-ov-vs">{BASIS.other} {b}</small>;
  };
  // 差はこの日の数のすぐ右（12/18 初見の予行：「比較日 3.3 ↓2.8」の ↓ がどちらの下がりか迷った）。
  const diff = (it: GlanceItem, k?: string) => {
    const keys = k ? [k] : (VS_KEYS[it] ?? []);
    const rs = keys.map((key) => rows.find((r) => r.key === key)).filter((r): r is Row => r != null);
    if (!hasOther || !rs.length) return null;
    const d = rs.flatMap((r) => (r.a != null && r.b != null ? (cells(r).diff ?? []) : []));
    return d.length ? <span className="cs-ov-d">{joined(d.map(arrowDiffText), BASIS.dot)}</span> : null;
  };
  return (
    <div className="cs-overview" aria-label="対象日と比較日（概要）">
      <Tiles store={store} row={row} station={station} date={date} today={today} vs={vs} diff={diff} hide={answered ? ["temp", "rain"] : []} />
    </div>
  );
}

/** A day's β values: its 最近の基準, comfort centre and range, and 日なた／日かげ against them. */
interface DayComfort {
  base: number;
  forecastMixed: boolean;
  st: State;
  sun: number | null;
  shade: number | null;
}

function comfortOfDay(
  store: WeatherStore | null,
  station: string,
  date: string | null,
  row: WeatherRow | null,
  hours: WeatherRow[] | null,
  base: BaselineState,
  beta: BetaSettings,
  feel: FeelSettings,
): DayComfort | null {
  if (!date || base.state !== "ready") return null;
  const rows = hours ?? [];
  const sun = daytimeFeel(rows, { ...feel, sun: true }, station);
  const shade = daytimeFeel(rows, { ...feel, sun: false }, station);
  // The day's values are 日中 (昼前・昼過ぎ・夕方, by the sun): the night drivers are off, last night's cold is on.
  const x = driversOfDay(store, station, date, beta.alpha, sun ?? shade ?? 0, num(row?.humidity), { at: date ? Date.parse(`${date}T12:00:00+09:00`) : null });
  if (!x) return null;
  return { base: base.baseline.value, forecastMixed: base.baseline.forecastMixed, st: ensembleState(beta.ens, x), sun, shade };
}

/**
 * β rows: each day's 最近の基準, the comfort centre and range of that day (they move with it), and
 * where the day's 肌感（日なた／日かげ） sit: ℃ from the centre, and "範囲内" or how far past the edge.
 * "読み込み中" while past days are on their way, "履歴不足" when they came but are too few.
 */
const BETA_ROWS_OPEN = "weather-note:summary-beta-open";

/** Whether the β rows of the summary are open (folded by default: the summary stays short). Kept on this device. */
const comfortMiss = (m: ComfortMiss) => <span className="cs-none beta-short"><SaidText said={comfortMissSaid(m)} /></span>;

function useBetaRowsOpen(): [boolean, (open: boolean) => void] {
  const [open, set] = useState(() => {
    try {
      return localStorage.getItem(BETA_ROWS_OPEN) === "1";
    } catch {
      return false;
    }
  });
  return [
    open,
    (next: boolean) => {
      set(next);
      try {
        localStorage.setItem(BETA_ROWS_OPEN, next ? "1" : "0");
      } catch {
        // Not remembering is harmless.
      }
    },
  ];
}

function BetaRows({
  a,
  b,
  loadingA,
  loadingB,
  onReport,
  onBasis,
  saved,
  learning,
  hidden,
}: {
  learning?: LearningView;
  /** Today's centre before the day's first report (a, b: the two columns). */
  hidden?: { a: boolean; b: boolean };
  a: DayComfort | null;
  b: DayComfort | null;
  loadingA?: boolean;
  loadingB?: boolean;
  onReport?: () => void;
  onBasis?: () => void;
  saved?: boolean;
}) {
  // 表示の差（小数1桁）。有限でない数は「—」。
  const signed = (v: number) => shownDiffOf(v, 0, 1);
  const where = (d: DayComfort, e: number | null) => {
    const fromCentre = e == null ? null : signed(e - d.st.mu);
    if (e == null || !fromCentre) return <span className="cs-none">—</span>;
    const out = beyondComfort(d.st, e);
    return (
      <>
        <span className="cs-num">{signedDiffText(fromCentre)}</span>
        <small className={out === 0 ? "beta-in" : "beta-out"}><SaidText said={comfortPlaceSaid(out === 0 ? "inside" : signed(out))} /></small>
      </>
    );
  };
  const rows: { key: string; label: string; show: (d: DayComfort) => ReactNode; value: (d: DayComfort) => number | null }[] = [
    {
      key: "base",
      label: "最近の基準",
      value: (d) => d.base,
      show: (d) => (
        <>
          <span className="cs-num">{formatNumber(d.base, 1)}</span>
          {d.forecastMixed && <small className="beta-fc">{BASIS.withForecast}</small>}
        </>
      ),
    },
    {
      key: "mu",
      label: "中心",
      value: (d) => d.st.mu,
      show: (d) => (
<span className="cs-num">{formatNumber(d.st.mu, 1)}</span>
      ),
    },
    {
      key: "range",
      label: "範囲",
      value: (d) => (d.st.h + d.st.g) * 2,
      show: (d) => (
        <span className="beta-range">
          {formatNumber(comfortRange(d.st)[0], 1)}〜{formatNumber(comfortRange(d.st)[1], 1)}
        </span>
      ),
    },
    { key: "sun", label: "日なた", value: (d) => (d.sun == null ? null : d.sun - d.st.mu), show: (d) => where(d, d.sun) },
    { key: "shade", label: "日かげ", value: (d) => (d.shade == null ? null : d.shade - d.st.mu), show: (d) => where(d, d.shade) },
  ];
  // The person's centre is not known yet (未学習・情報不足): only the 最近の基準 (from the weather)
  // is shown; a centre the reports have not given is not drawn as if it were known.
  const unknown = centreUnknown(learning?.state);
  const cell = (d: DayComfort | null, r: (typeof rows)[number], loading?: boolean, later?: boolean) =>
    later && r.key !== "base" ? comfortMiss("later") : unknown && r.key !== "base" ? comfortMiss("unknownCentre") : d ? r.show(d) : comfortMiss(loading ? "loading" : "shortHistory");
  const [open, setOpen] = useBetaRowsOpen();
  return (
    <div className={open ? "cs-beta" : "cs-beta folded"} role="group" aria-label="肌感の中心とちょうどよい範囲（β版。研究中の推定）">
      <p className="cs-beta-head">
        <button className="cs-beta-fold" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "肌感の中心とちょうどよい範囲を畳む" : "肌感の中心とちょうどよい範囲を広げる"}>
          肌感の中心とちょうどよい範囲 <span className="beta-tag">β</span>
          {learning && <span className={`learn-tag ${learning.state}`}>{LEARNING_LABELS[learning.state]}</span>}
          <span className="cs-beta-chev" aria-hidden="true"><Glyph name={open ? "up" : "down"} size="10px" /></span>
        </button>
        {open && <small>
          {unknown ? centreUnknownText(`${learning?.missing.join("、")}`) : CENTRE_NOTE}
        </small>}
        {(onBasis || onReport) && (
          <span className="cs-beta-actions">
            {onBasis && (
              <Button kind="quiet" size="sm" onClick={onBasis} aria-label="肌感の中心とちょうどよい範囲の計算の根拠を見る">
                根拠
              </Button>
            )}
            {onReport && (
              <Button size="sm" onClick={onReport}>
                {saved ? <><CheckGlyph />記録しました</> : "今の感じ方を記録"}
              </Button>
            )}
          </span>
        )}
      </p>
      {open && rows.map((r) => {
        const x = a ? r.value(a) : null;
        const y = b ? r.value(b) : null;
        const diff = shownDiffOf(x, y, digitsOf("℃"));
        return (
          <div key={r.key} className="cs-row beta">
            <span className="cs-val cs-a">{cell(a, r, loadingA, hidden?.a)}</span>
            {/* 上の行と同じ格子（#151）：名前と単位、差は右の列（名前は見出しが言う「中心」「範囲」に短く、12/10 渡辺さん A）。 */}
            <span className="cs-mid cs-grid">
              <span className="cs-label">
                {r.label}
                <small className="unit">℃</small>
              </span>
              <span className="cs-diff">{r.key === "range" ? diff && <SaidText said={spanDiffSaid(diff)} /> : signedDiffText(diff)}</span>
            </span>
            <span className="cs-val cs-b">{cell(b, r, loadingB, hidden?.b)}</span>
          </div>
        );
      })}
    </div>
  );
}
