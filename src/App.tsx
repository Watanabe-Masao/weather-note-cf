// Weather Note: compare a target day with a comparison day, around a 7-day centre-fixed strip.

import { AppHead, type AppPage } from "./app/AppHead";
import { DaySheets } from "./app/DaySheets";
import { ModeSelect } from "./app/ModeSelect";
import { dropReportQuery, useReport, useTyphoonAsked } from "./app/notices";
import { type SheetFace, SheetHead } from "./app/SheetHead";
import { chartHeight, hourHeight, useSheetLayout } from "./app/useSheetLayout";
import type { LinePaneState } from "./ui/chart/LinePane";
import { useStoreNeeds } from "./app/useStoreNeeds";
import { HeadLine } from "./koyomi/HeadLine";
import { TodayPage } from "./ui/TodayPage";
import { DaySummaryCard, InlineWaiting, preloadSheets, ReportSheet, Settings, TyphoonSheet, useBoardParts } from "./ui/lazyScreens";
import { ItemBar } from "./ui/ItemBar";
import { AfterAnswer } from "./beta/AfterAnswer";
import { useSeasonDays } from "./feelSeason";
import type { WeatherStore } from "./data/store";
import { type CalendarSide } from "./ui/CalendarModal";
import { useEffect, useMemo, useState, Suspense } from "react";
import { addDays } from "../shared/dates";
import { dayRole, diffDays, matchDate } from "./compare";
import { canDrop, lineAtOf, lineDate, stepLine } from "./lineup";
import { partnerNoun } from "./dayDiff";
import { useWeatherStore } from "./data";
import { metricHead } from "./metricNames";
import { useFeelSettings } from "./feelSettings";
import { BetaContext, useBetaSettings } from "./beta/settings";
import { useAutoSync } from "./beta/useSync";
import { useAccount } from "./account/account";
import { useViewState } from "./state";
import { FeelContext } from "./ui/FeelBar";
import { ExpandIcon, LinkIcon, ShrinkIcon } from "./ui/icons";
import { StatusBar } from "./ui/StatusBar";
import { Button, Glyph, IconButton, Segmented } from "./ui/kit";
import stationList from "../shared/stations.json";
import { type Detent, GraphSheet } from "./ui/GraphSheet";
import { CompareSummary } from "./ui/CompareSummary";
import { TyphoonCard } from "./ui/TyphoonCard";
import { useActiveTyphoons } from "./data/typhoonNow";
import { TyphoonDaysContext, useTyphoonDays } from "./data/typhoonDays";
import { type Conditions, PARTS } from "../shared/conditions";
import { DaySummaryContext, type DaySummaryAsk } from "./ui/daySummaryPress";
import { startupView } from "./startupTiming";
// 日ごとの部品（boardParts）の CSS。あとから読むと当たる順が変わるので、CSS だけは前と同じ順で最初に読む。
import "./ui/forecastHistory/forecastHistory.css";
import "./ui/narrow/narrow.css";

const PAGE_KEY = "weather-note:page"; // 「今日」のページか表の画面か（同じタブの間だけ覚える。開き直すと「今日」から）
/** 前の台風の日と比べる: the typhoon days of five years, all year round (typhoons keep to their season, so a month either side is often empty), any temperature or rain. */
const TYPHOON_PRESET: Partial<Conditions> = {
  typhoon: "only",
  max: { mode: "any", lo: 10, hi: 20 },
  min: { mode: "any", lo: 10, hi: 20 },
  rain: { mode: "any", parts: PARTS.map((p) => p.id), strength: 0 },
  years: 5,
  span: "all",
};

/** `theme`: only so a change of theme draws everything again (src/main.tsx). */
export function App(_: { theme?: string } = {}) {
  const store = useWeatherStore();
  const [calendar, setCalendar] = useState<CalendarSide | null>(null);
  // 月の振り返り: opened from the calendar's month name; the calendar closes behind it.
  const [monthReview, setMonthReview] = useState<string | null>(null);
  const [yearReview, setYearReview] = useState<string | null>(null);
  // その日の要約 (#176): a long press on a day's weather picture.
  const [summary, setSummary] = useState<DaySummaryAsk | null>(null);
  const {
    view,
    today: startToday,
    last,
    bounds,
    compareDate,
    gap,
    direction,
    moveTarget,
    moveCompare,
    setLinked,
    setMode,
    pickCompare,
    pickTodayCompare,
    setSingle,
    set,
    lineup,
    setLineup,
    setLineLinked,
    dropLine,
  } = useViewState();
  // 「今日」のページ（12/18 渡辺さん）：開くといつもここから（入り口）。同じタブで読み込み直したときは、選んでいた方のまま。
  const [onToday, setOnToday] = useState(() => { try { return sessionStorage.getItem(PAGE_KEY) !== "board"; } catch { return true; } });
  // 「比べる」「日ごと」の部品（あとから読む塊）。読めるまでは null。
  const { parts, failed: partsFailed } = useBoardParts(!onToday);
  const goPage = (today: boolean) => { setOnToday(today); try { sessionStorage.setItem(PAGE_KEY, today ? "today" : "board"); } catch { /* 覚えられないときはそのまま */ } };
  // 起動の時間：開いたときの画面（最初の1回だけ効く。src/startupTiming.ts）。
  startupView(onToday ? "today" : view.single ? "day" : "compare");
  const today = store?.today ?? startToday;
  const page: AppPage = onToday ? "today" : view.single ? "single" : lineup ? "lineup" : "compare";
  const [detent, setDetent] = useState<Detent>("mid");
  const [full, setFull] = useState(false);
  // 1日の「まとめ」（帯の先頭、2026-11-24 渡辺さん）：1日を開いたときはいつもまとめから。覚えない。
  // 1日の帯の「まとめ」と「空気」（どちらも項目の仲間ではない、1日だけの画面）。null は項目の画面。
  const [dayPanel, setDayPanel] = useState<"summary" | null>("summary");
  const daySummary = dayPanel === "summary";
  const setDaySummary = (on: boolean) => setDayPanel(on ? "summary" : null);
  const inSummary = view.single && daySummary;
  // 比較の「まとめ」（12/10 渡辺さん a、見本）：帯の先頭。1日と同じ位置にそろえる。
  const [compareSummary, setCompareSummary] = useState(false);
  // 並べるのまとめの選び（重ねる期間・足した日）。項目へ行って戻っても残す。
  const [linePane, setLinePane] = useState<LinePaneState>();
  // 比較のまとめの面（12/18 渡辺さん 案 A「概要｜表 で 1日と同じ形」）。まとめを開くたびに概要から（1日のまとめと同じ考え）。
  const [summaryFace, setSummaryFace] = useState<"overview" | "table">("overview");
  // 下の帯を押したときのシートの高さ（12/10 渡辺さん）：別のものを開いたときはいちばん高く。
  // 開いているものをもう一度押すと、いちばん低く。もう一度で、またいちばん高く。
  const barOpen = () => {
    setFull(false);
    setDetent("max");
  };
  const barAgain = () => {
    if (!full && detent === "max") setDetent("min");
    else barOpen();
  };
  const [settings, setSettings] = useState(false);
  const placeName = (stationList as { blockNo: string; name: string }[]).find((x) => x.blockNo === view.station)?.name ?? "";
  const account = useAccount();
  const metric = metricHead(view.metric);
  const feel = useFeelSettings(view.station, view.sun);
  const feelSettings = feel.settings;
  const beta = useBetaSettings();
  useAutoSync(); // who is logged in, and the reports kept in step with the server
  const { reportFrom, setReportFrom, reportSaved, setReportSaved } = useReport(account, () => setSettings(true));
  // The sheet shows the chosen item two ways: seven days (日別) or the 24 hours of the day (時間帯);
  // 日照 also a third, how the light moves from day to day (移り変わり, LightTrend).
  const [face, setFace] = useState<SheetFace>("chart");
  const shownFace = face === "trend" && view.metric !== "light" ? "chart" : face;
  // While a drum moves, the switches that change which days are shown wait (rule: 動いている間).
  const [moving, setMoving] = useState(false);
  const [feelMap, setFeelMap] = useState(false);
  // 開いたときだけ使うシートは、最初の画面のあと手が空いたときに読む（R-03）。
  useEffect(() => preloadSheets(), []);
  const [conditions, setConditions] = useState(false);
  // 前の台風の日と比べる (TyphoonCard): 条件から選ぶ opened on the typhoon days, any temperature or rain.
  const [conditionsPreset, setConditionsPreset] = useState<Partial<Conditions> | undefined>(undefined);
  const typhoons = useActiveTyphoons();
  const [typhoonAsked, setTyphoonAsked] = useTyphoonAsked();
  // 台風の日 for the table's 台 mark: past days from the best track, today and ahead from JMA's word now.
  const typhoonOn = useTyphoonDays(view.station, today, typhoons);

  const mode = lineup ? view.line.mode : view.mode;
  // How the comparison day is chosen: in the comparison header, and in the sheet head (which covers it when raised).
  const modeSelect = <ModeSelect mode={mode} disabled={moving} onMode={setMode} onConditions={() => setConditions(true)} />;

  /** A column tap: that day becomes the selected day and the sheet shows the two days side by side, hour by hour. */
  const openDay = (
    date: string,
    other: string | null,
    side: "target" | "compare",
  ) => {
    if (view.single) return moveTarget(date); // 1日: the day is told below the week, no sheet
    if (side === "target") moveTarget(date);
    // 並べるの下の列：その日を真ん中に（対象日は動かさない）。
    else if (lineup) pickCompare(date);
    else if (view.linked && other) moveTarget(other);
    else moveCompare(date);
    setFace("hours");
    setFull(false);
    // A tap asks to see the day: open high enough for the summary and the graph together.
    setDetent("max");
  };
  /** 並べるの図の横の並び。 */
  const line = lineup && { slots: lineup.slots, at: lineAtOf(lineup) };
  const lined = lineup && { lineup, state: view.line, onLine: set };
  /** 空気の日別の図の列を押した：その日の時間帯へ。並べるでは下の表の列と同じで、対象日は動かさない。 */
  const pickAir = (d: string) => (lineup ? openDay(d, view.target, "compare") : openDay(d, boardPartner(d), "target"));

  const partner = useMemo(
    () => (d: string) =>
      view.linked
        ? matchDate(d, view.mode, view.offset)
        : addDays(view.compare, diffDays(view.target, d)),
    [view.linked, view.mode, view.offset, view.compare, view.target],
  );

  // 並べるの間の、比べるの画面の組（グラフ・肌感の地図）：真ん中の日と同じ離れ方。今日のページの組（partner）は変えない。
  const boardPartner = useMemo(
    () =>
      !lineup
        ? partner
        : (d: string) => {
            if (!lineup.look) return null;
            if (d === view.target) return lineup.look;
            return view.line.linked && view.line.mode !== "custom" ? lineDate(d, view.line.mode, lineup.k) : addDays(lineup.look, diffDays(view.target, d));
          },
    [lineup, partner, view.target, view.line.mode, view.line.linked],
  );
  const bound = lineup ? view.line.linked : view.linked;

  const sheetDetent = full ? "min" : detent;

  useStoreNeeds({ store, view, compareDate, direction, metric, partner: boardPartner, face, sheetDetent, compareSummary: compareSummary && !lineup, lineup, wide: full });

  const { metricsRef, boardRef, barH, heights } = useSheetLayout(full, onToday, parts);

  return (
    <DaySummaryContext.Provider value={setSummary}>
    {/* 台風の日 for every picture of a day: the table, the calendars, the summaries (#220). */}
    <TyphoonDaysContext.Provider value={typhoonOn}>
    <div
      className={full ? "app full wide" : "app"}
      data-page={page}
      style={{ paddingBottom: onToday ? 24 : (view.single ? 24 : heights[sheetDetent] + 12) + barH }}
    >
      {!full && (
        <AppHead
          store={store}
          page={page}
          onPage={(v) => {
            goPage(v === "today");
            if (v === "today") return;
            if (v === "single") setDaySummary(true);
            setSingle(v === "single");
            if (v !== "single") setLineup(v === "lineup");
          }}
          report={account.me ? { saved: reportSaved, onOpen: () => setReportFrom({}) } : null}
          onSettings={() => setSettings(true)}
        />
      )}
      {/* どこの天気か（11/29 見本 B、押すと設定）と今日の暦（12/21、押すと暦のカレンダー）：見出しの下に 1 行。 */}
      {!full && (
        <HeadLine placeName={placeName} station={view.station} today={today} onPlace={() => setSettings(true)} />
      )}

      {!full && (
        <TyphoonCard
          station={view.station}
          info={typhoons}
          onCompare={() => {
            setConditionsPreset(TYPHOON_PRESET);
            setConditions(true);
          }}
        />
      )}

      {/* 状態の行（取れなかった日・新しい版の知らせ）は「今日」のページにも出す。 */}
      <StatusBar store={store} station={view.station} days={onToday ? [today, partner(today)] : [view.target, compareDate]} />
      {onToday && <TodayPage store={store} station={view.station} today={today} mode={view.linked ? view.mode : "custom"} partnerOf={partner} onMonth={setMonthReview} onYear={setYearReview} last={last} onPickCompare={(pick) => pickTodayCompare(today, pick)} />}
      {!onToday && !parts && <InlineWaiting failed={partsFailed} />}
      {!onToday && parts && (<>
      <SeasonDays store={store} station={view.station} dates={[view.target, compareDate]} />

      <div ref={boardRef}>
        <BetaContext.Provider value={beta}>
          <FeelContext.Provider value={feelSettings}>
            <parts.CompareBoard
              onMoving={setMoving}
              onOpenCalendar={setCalendar}
              wide={full}
              store={store}
              view={view}
              today={today}
              last={last}
              bounds={bounds}
              compareDate={compareDate}
              compareGap={gap}
              // まとめ・空気では、表は天気・最高・最低（気温の行）。
              metric={parts.metricById(inSummary ? "temp" : view.metric)}
              single={view.single}
              // 1日のまとめでは、天気・出どころ・最高・最低・降水の表（12/6 渡辺さん。12/1 は日付と天気の絵の帯だけだった）。
              summaryTable={view.single && inSummary}
              moveTarget={moveTarget}
              moveCompare={moveCompare}
              onToggleSun={() => set("sun", !view.sun)}
              onOpenDay={openDay}
              onOpenFeel={() => setFeelMap(true)}
              targetExtra={
                <IconButton
                  size="sm"
                  label={full ? "表示を戻す" : "表に集中"}
                  onClick={() => setFull(!full)}
                >
                  {full ? <ShrinkIcon /> : <ExpandIcon />}
                </IconButton>
              }
              compareExtra={
                <>
                  {/* The state is shown, with an icon: linked (chain) or separate (broken chain). */}
                  <button
                    className={
                      bound
                        ? "chip sm link-toggle on"
                        : "chip sm link-toggle"
                    }
                    onClick={() => (lineup ? setLineLinked : setLinked)(!bound)}
                    disabled={moving}
                    aria-pressed={bound}
                    title={
                      bound
                        ? lineup ? "連動中：対象日を動かすと並べ直します（タップで個別）" : "連動中：比較日は対象日に付いて動きます（タップで個別）"
                        : lineup ? "個別：並びはそのままで、対象日だけが動きます（タップで連動）" : "個別：比較日は別に動きます（タップで連動）"
                    }
                  >
                    <LinkIcon linked={bound} />
                    {bound ? "連動" : "個別"}
                  </button>
                </>
              }
              compareHow={
                <>
                  {modeSelect}
                  {lineup && view.line.mode === "custom" && (
                    <span className="lineup-days">
                      <Button size="sm" disabled={moving} onClick={() => setCalendar("compare")}><Glyph name="plus" /> 日を足す</Button>
                      {canDrop(view.line.mode, lineup) && <Button size="sm" disabled={moving} onClick={dropLine}>外す</Button>}
                    </span>
                  )}
                </>
              }
              lineup={lineup}
              onLook={pickCompare}
            />
          </FeelContext.Provider>
        </BetaContext.Provider>
      </div>

      {view.single && (
        <BetaContext.Provider value={beta}>
          <FeelContext.Provider value={feelSettings}>
            <parts.DayDetail
              store={store}
              station={view.station}
              date={view.target}
              today={today}
              metric={view.metric}
              summary={inSummary}
              onPickSummary={() => setDaySummary(true)}
              onPickAirq={() => {
                setDaySummary(false);
                set("metric", "visibility");
              }}
              onPickItem={(id) => {
                setDaySummary(false);
                set("metric", id);
              }}
              onOpenFeel={() => setFeelMap(true)}
              onToggleSun={() => set("sun", !view.sun)}
            />
          </FeelContext.Provider>
        </BetaContext.Provider>
      )}

      {!view.single && (
      <BetaContext.Provider value={beta}>
        <FeelContext.Provider value={feelSettings}>
          <GraphSheet
            title={shownFace === "chart" ? "日別" : shownFace === "trend" ? "移り変わり" : "時間帯"}
            detent={sheetDetent}
            heights={heights}
            onDetent={setDetent}
            tabs={
              <SheetHead summary={compareSummary} face={shownFace} metric={metric} modeSelect={modeSelect} onFace={setFace} lined={!!lineup} />
            }
          >
            {compareSummary && lined ? (
              <parts.LinePane store={store} station={view.station} today={today} last={last} target={view.target} line={lined} state={linePane} onState={setLinePane}
                onPick={(id) => { setCompareSummary(false); setFace("chart"); set("metric", id); }} />
            ) : compareSummary ? (
              <>
                {/* まとめの 2 つの面（12/18 渡辺さん 案 A）：概要＝1日の概要と同じ札、表＝今までの表。 */}
                <div className="cs-face">
                  <Segmented label="まとめの面" value={summaryFace} onChange={setSummaryFace} options={[{ id: "overview", label: "概要" }, { id: "table", label: "表" }]} />
                </div>
                <CompareSummary store={store} station={view.station} target={view.target} other={compareDate} today={today} all face={summaryFace} tiles={parts.GlanceTiles}
                  bottom={<parts.FeelPairCard station={view.station} base={compareDate} target={view.target} today={today} />}
                  onStep={(n) => moveTarget(addDays(view.target, n))} pick={setCalendar} />
              </>
            ) : shownFace === "trend" ? (
              <parts.LightTrend
                store={store}
                station={view.station}
                target={view.target}
                compareDate={compareDate}
                today={today}
                height={hourHeight(heights[sheetDetent])}
                onPickDay={(d) => openDay(d, boardPartner(d), "target")}
                onShiftDays={(n) => moveTarget(addDays(view.target, n))}
              />
            ) : shownFace === "chart" && view.metric === "visibility" ? (
              // 空気（11/25）：PM2.5・黄砂・視程の日別を3段で（AirCompare.tsx）。
              <parts.AirCompareDays store={store} station={view.station} target={view.target} partner={boardPartner} today={today} onPickDay={pickAir} line={line} />
            ) : shownFace === "chart" ? (
              <parts.Chart
                store={store}
                station={view.station}
                target={view.target}
                partner={boardPartner}
                metric={parts.metricById(view.metric)}
                height={chartHeight(heights[sheetDetent], parts.metricById(view.metric))}
                // 並べるでは、押した日を真ん中に置いて対象日との差を出す（時間帯へは、差の欄のボタンから）。
                onPickDay={lineup ? pickCompare : pickAir}
                onOpenHours={pickAir}
                onShiftDays={(n) => { const d = lineup && stepLine(lineup, n); if (!lineup) moveTarget(addDays(view.target, n)); else if (d) pickCompare(d); }}
                line={lined}
                onToggleSun={() => set("sun", !view.sun)}
                roleOf={(d) => dayRole(d, today)}
                nounOf={(d) => (bound && (!lineup || lineup.k === 1) ? partnerNoun(mode, d, today) : null)}
                todayAnswered={null}
              />
            ) : (
              <parts.HourFace
                store={store}
                station={view.station}
                target={view.target}
                compareDate={compareDate}
                metric={view.metric}
                today={today}
                height={hourHeight(heights[sheetDetent])}
                onStep={(n) => moveTarget(addDays(view.target, n))}
                onToggleSun={() => set("sun", !view.sun)}
                pick={setCalendar}
              />
            )}
          </GraphSheet>
        </FeelContext.Provider>
      </BetaContext.Provider>
      )}
      </>)}

      <DaySheets
        open={{ feelMap, calendar, yearReview, monthReview, conditions, conditionsPreset }}
        set={{ setFeelMap, setCalendar, setYearReview, setMonthReview, setConditions, setConditionsPreset }}
        store={store}
        view={view}
        today={today}
        last={last}
        bounds={bounds}
        compareDate={compareDate}
        partner={boardPartner}
        beta={beta}
        feelSettings={feelSettings}
        moveTarget={moveTarget}
        pickCompare={pickCompare}
        setMode={setMode}
      />

      <BetaContext.Provider value={beta}>
        <FeelContext.Provider value={feelSettings}>
          <AfterAnswer />
        </FeelContext.Provider>
      </BetaContext.Provider>

      {reportFrom && (
        <BetaContext.Provider value={beta}>
          <FeelContext.Provider value={feelSettings}>
            <ReportSheet
              store={store}
              station={view.station}
              today={today}
              notifiedAt={reportFrom.notifiedAt}
              onClose={() => {
                dropReportQuery();
                setReportFrom(null);
              }}
              onSaved={() => setReportSaved(true)}
            />
          </FeelContext.Provider>
        </BetaContext.Provider>
      )}

      {settings && (
        <BetaContext.Provider value={beta}>
          <Suspense fallback={null}>
          <Settings
            store={store}
            station={view.station}
            onStation={(id) => set("station", id)}
            feel={feel}
            sun={view.sun}
            onSun={(v) => set("sun", v)}
            onClose={() => setSettings(false)}
          />
          </Suspense>
        </BetaContext.Provider>
      )}

      {!onToday && <ItemBar
        metric={view.metric}
        onPick={(id) => {
          setDaySummary(false);
          if (!view.single) (!compareSummary && id === view.metric ? barAgain : barOpen)();
          setCompareSummary(false);
          set("metric", id as typeof view.metric);
        }}
        barRef={metricsRef}
        summary={view.single ? { on: daySummary, onPick: () => setDaySummary(true) } : { on: compareSummary, onPick: () => { (compareSummary ? barAgain : barOpen)(); if (!compareSummary) setSummaryFace("overview"); setCompareSummary(true); } }}
      />}

      {/* その日の要約 (#176): over whatever it was opened from (the table, the calendar, the hours). */}
      {typhoonAsked && <TyphoonSheet station={view.station} date={today} number={typhoonAsked} info={typhoons} onClose={() => setTyphoonAsked(null)} />}
      {summary && <DaySummaryCard store={store} station={view.station} ask={summary} typhoons={typhoons} onClose={() => setSummary(null)} />}
    </div>
    </TyphoonDaysContext.Provider>
    </DaySummaryContext.Provider>
  );
}

/** Asks the store, quietly, for the 30 days the 従来版 boundaries of the shown days move by (#111). */
function SeasonDays({ store, station, dates }: { store: WeatherStore | null; station: string; dates: (string | null)[] }) {
  useSeasonDays(store, station, dates, "season");
  return null;
}
