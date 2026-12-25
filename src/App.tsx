// Weather Note: compare a target day with a comparison day, around a 7-day centre-fixed strip.

import { Brand } from "./ui/Brand";
import { HeadLine } from "./koyomi/HeadLine";
import { TodayPage } from "./ui/TodayPage";
import { CalendarModal, ConditionSheet, DaySummaryCard, FeelSheet, InlineWaiting, MonthReview, preloadSheets, ReportSheet, Settings, TyphoonSheet, useBoardParts, YearReview } from "./ui/lazyScreens";
import { ItemBar } from "./ui/ItemBar";
import { AfterAnswer } from "./beta/AfterAnswer";
import { useSeasonDays } from "./feelSeason";
import type { WeatherStore } from "./data/store";
import { type CalendarSide } from "./ui/CalendarModal";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, Suspense } from "react";
import { addDays, FIRST_DAY } from "../shared/dates";
import {
  COMPARE_MODES,
  dayRole,
  type CompareMode,
  diffDays,
  matchDate,
} from "./compare";
import { partnerNoun } from "./dayDiff";
import { useWeatherStore } from "./data";
import { metricById } from "./metrics";
import { useFeelSettings } from "./feelSettings";
import { BetaContext, useBetaSettings } from "./beta/settings";
import { useAutoSync } from "./beta/useSync";
import { useAccount } from "./account/account";
import { useViewState } from "./state";
import { FeelContext } from "./ui/FeelBar";
import {
  ChevronIcon,
  ItemIcon,
  ExpandIcon,
  GearIcon,
  LinkIcon,
  ShrinkIcon,
} from "./ui/icons";
import { StatusBar } from "./ui/StatusBar";
import { Button, CheckGlyph, IconButton, Segmented } from "./ui/kit";
import stationList from "../shared/stations.json";
import { type Detent, GraphSheet, MIN_HEIGHT, sheetHeights } from "./ui/GraphSheet";
import { CompareSummary } from "./ui/CompareSummary";
import { TyphoonCard } from "./ui/TyphoonCard";
import { useActiveTyphoons } from "./data/typhoonNow";
import { TyphoonDaysContext, useTyphoonDays } from "./data/typhoonDays";
import { type Conditions, PARTS } from "../shared/conditions";
import { DaySummaryContext, type DaySummaryAsk } from "./ui/daySummaryPress";
import { noteCompareStartup, startupView } from "./startupTiming";
// 日ごとの部品（boardParts）の CSS。あとから読むと当たる順が変わるので、CSS だけは前と同じ順で最初に読む。
import "./ui/forecastHistory/forecastHistory.css";
import "./ui/narrow/narrow.css";

const PREFETCH_IDLE_MS = 1_000;
const PREFETCH_RADIUS = 14;
const BY_CONDITIONS = "__conditions";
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

/**
 * The 24-hour graph's height in the sheet: its height minus the tabs, the day line, readout and
 * legend, at most 300 — taller made the readout and the strips under it (明るさと空) scroll out of
 * reach (渡辺さん, 2026-11-13: "縦軸サイズが若干大きすぎる").
 */
const hourHeight = (sheet: number) =>
  Math.round(Math.min(300, Math.max(170, sheet - 330)));

/** The graph fills the sheet: its height minus the tabs, notes and legend. */
function chartHeight(
  sheet: number,
  m: {
    forecastOnly?: boolean;
    emptyNote?: string;
    spread?: string;
    under?: unknown[];
  },
) {
  const chrome =
    136 +
    (m.forecastOnly || m.emptyNote ? 22 : 0) +
    (m.spread ? 54 : 0) +
    (m.under ? 22 : 0);
  // With the spread rows the plot needs more room; the sheet scrolls if it is short.
  return Math.round(
    Math.min(480, Math.max(m.spread ? 220 : 150, sheet - chrome)),
  );
}

/** `theme`: only so a change of theme draws everything again (src/main.tsx). */
/** 通知から開いたときの ?report=1&n=… を URL から消す（記録が開けた・閉じた・ログインへ回したとき）。 */
function dropReportQuery() {
  if (new URLSearchParams(location.search).get("report") === "1") history.replaceState(null, "", location.pathname);
}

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
  } = useViewState();
  // 「今日」のページ（12/18 渡辺さん）：開くといつもここから（入り口）。同じタブで読み込み直したときは、選んでいた方のまま。
  const [onToday, setOnToday] = useState(() => { try { return sessionStorage.getItem(PAGE_KEY) !== "board"; } catch { return true; } });
  // 「比べる」「日ごと」の部品（あとから読む塊）。読めるまでは null。
  const { parts, failed: partsFailed } = useBoardParts(!onToday);
  const goPage = (today: boolean) => { setOnToday(today); try { sessionStorage.setItem(PAGE_KEY, today ? "today" : "board"); } catch { /* 覚えられないときはそのまま */ } };
  // 起動の時間：開いたときの画面（最初の1回だけ効く。src/startupTiming.ts）。
  startupView(onToday ? "today" : view.single ? "day" : "compare");
  const today = store?.today ?? startToday;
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
  // 記録: from the header at any time, or from a notification (?report=1&n=<when it was due>).
  const [reportFrom, setReportFrom] = useState<{ notifiedAt?: number } | null>(null);
  const [reportSaved, setReportSaved] = useState(false);
  const account = useAccount();
  const metric = metricById(view.metric);
  const feel = useFeelSettings(view.station, view.sun);
  const feelSettings = feel.settings;
  const beta = useBetaSettings();
  useAutoSync(); // who is logged in, and the reports kept in step with the server
  // Opened from a notification: as a URL (the app was closed) or as a message (it was open).
  const [asked, setAsked] = useState<{ notifiedAt?: number } | null>(() => {
    const q = new URLSearchParams(location.search);
    if (q.get("report") !== "1") return null;
    const n = Number(q.get("n"));
    // 通知の時刻つきの URL は、記録の画面が開けたとき・閉じたときに消す（下の effect）。読み込みに失敗して
    // 再読み込みしても、通知の時刻つきの記録に戻れるように（外部の確かめ 12/10）。
    return { notifiedAt: Number.isFinite(n) && n > 0 ? n : undefined };
  });
  useEffect(() => {
    const onMessage = (e: MessageEvent<{ type?: string; n?: number }>) => e.data?.type === "report" && setAsked({ notifiedAt: e.data.n || undefined });
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, []);
  // Waits until the login is known: logged in, the record opens; logged out, the settings (to log in).
  useEffect(() => {
    if (!asked || account.status !== "ready") return;
    if (account.me) setReportFrom(asked);
    else {
      setSettings(true);
      dropReportQuery();
    }
    setAsked(null);
  }, [asked, account.status, account.me]);
  // 記録の画面が読めたら、通知の URL を消す（a reload does not open it again）。読めなかったら残す。
  useEffect(() => {
    if (!reportFrom) return;
    return ReportSheet.whenReady(dropReportQuery);
  }, [reportFrom]);
  useEffect(() => {
    if (!reportSaved) return;
    const t = setTimeout(() => setReportSaved(false), 2500);
    return () => clearTimeout(t);
  }, [reportSaved]);
  // The sheet shows the chosen item two ways: seven days (日別) or the 24 hours of the day (時間帯);
  // 日照 also a third, how the light moves from day to day (移り変わり, LightTrend).
  const [face, setFace] = useState<"chart" | "hours" | "trend">("chart");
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
  // 台風の目安 (#220): opened from its notification (?typhoon=<number>, or a message while open).
  const [typhoonAsked, setTyphoonAsked] = useState<number | null>(() => {
    const n = Number(new URLSearchParams(location.search).get("typhoon"));
    if (!n) return null;
    history.replaceState(null, "", location.pathname);
    return n;
  });
  useEffect(() => {
    const onMessage = (e: MessageEvent<{ type?: string; number?: number }>) => e.data?.type === "typhoon" && e.data.number && setTyphoonAsked(e.data.number);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, []);
  // 台風の日 for the table's 台 mark: past days from the best track, today and ahead from JMA's word now.
  const typhoonOn = useTyphoonDays(view.station, today, typhoons);

  // How the comparison day is chosen: in the comparison header, and in the sheet head (which covers it when raised).
  const modeSelect = (
    <select
      className="chip sm mode"
      value={view.mode}
      disabled={moving}
      onChange={(e) => {
        // 条件から選ぶ is a way of choosing the day, not a rule: it opens the sheet and the menu stays as it was.
        if (e.target.value === BY_CONDITIONS) setConditions(true);
        else setMode(e.target.value as CompareMode);
      }}
      aria-label="比較のしかた"
    >
      {COMPARE_MODES.map((m) => (
        <option key={m.mode} value={m.mode}>
          {m.label}
        </option>
      ))}
      <option value={BY_CONDITIONS}>条件から選ぶ…</option>
    </select>
  );

  /** A column tap: that day becomes the selected day and the sheet shows the two days side by side, hour by hour. */
  const openDay = (
    date: string,
    other: string | null,
    side: "target" | "compare",
  ) => {
    if (view.single) return moveTarget(date); // 1日: the day is told below the week, no sheet
    if (side === "target") moveTarget(date);
    else if (view.linked && other) moveTarget(other);
    else moveCompare(date);
    setFace("hours");
    setFull(false);
    // A tap asks to see the day: open high enough for the summary and the graph together.
    setDetent("max");
  };

  // Tell the store what is on screen (both sides, so neither stays empty).
  useEffect(() => {
    store?.setView(
      view.station,
      [view.target, compareDate].filter((d): d is string => !!d),
      direction,
    );
  }, [store, view.station, view.target, compareDate, direction]);

  // Once the screen is still, fetch the other comparison rules' days quietly.
  useEffect(() => {
    if (!store) return;
    const t = setTimeout(() => {
      const days = new Set<string>();
      for (const { mode } of COMPARE_MODES) {
        if (mode === "custom" || mode === view.mode) continue;
        for (let n = -PREFETCH_RADIUS; n <= PREFETCH_RADIUS; n++) {
          const d = matchDate(addDays(view.target, n), mode);
          if (d) days.add(d);
        }
      }
      store.prefetch(view.station, [...days]);
      // 比較で開いた起動の記録に、先読みを始めた時刻と日の数を足す（1日で開いた回は何もしない、rv-9）。
      noteCompareStartup("prefetch", days.size);
    }, PREFETCH_IDLE_MS);
    return () => clearTimeout(t);
  }, [store, view.station, view.target, view.mode]);

  const partner = useMemo(
    () => (d: string) =>
      view.linked
        ? matchDate(d, view.mode, view.offset)
        : addDays(view.compare, diffDays(view.target, d)),
    [view.linked, view.mode, view.offset, view.compare, view.target],
  );

  // The feel row wants hourly data for the visible days, after the daily values (low priority).
  useEffect(() => {
    if (!store) return;
    // Temperature: for the feel row. Radiation: the day's total is added up from the hours.
    if (view.metric !== "temp" && !metric.needsHours)
      return store.wantHours(view.station, [], 2, "table");
    // The visible week plus the daily graph's buffer (it is drawn beyond the edges for swiping).
    const days = Array.from({ length: 15 }, (_, i) =>
      addDays(view.target, i - 7),
    );
    const partners = days.map(partner).filter((d): d is string => !!d);
    store.wantHours(view.station, [...days, ...partners], 2, "table");
  }, [store, view.station, view.target, view.metric, metric, partner]);

  const sheetDetent = full ? "min" : detent;

  // The 時間帯 face wants the two days' hours, first, while it can be seen.
  useEffect(() => {
    if (!store) return;
    // 1日モード: the day told below the week wants its hours first, always.
    // 比較の「まとめ」も、気圧・視程・風向などを時間ごとの値から作るので、開いている間は 2 日の時間を先に読む
    // （外部の確かめ 12/10：別の画面で時間を読んだかに左右されていた）。
    const open = view.single || ((face === "hours" || compareSummary) && sheetDetent !== "min");
    const days = [view.target, compareDate].filter((d): d is string => !!d);
    store.wantHours(view.station, open ? days : [], 0, "sheet");
  }, [store, face, sheetDetent, view.station, view.target, compareDate, view.single, compareSummary]);

  // The item bar at the bottom (its height lifts the graph sheet).
  const metricsRef = useRef<HTMLElement>(null);

  // Measure the space under the comparison table: that is the sheet's middle height.
  const boardRef = useRef<HTMLDivElement>(null);
  const [spaceBelow, setSpaceBelow] = useState(320);
  useLayoutEffect(() => {
    const el = boardRef.current;
    if (!el) return; // 「今日」のページ・部品を読んでいる間（表が無い）
    const measure = () =>
      setSpaceBelow(window.innerHeight - (el.offsetTop + el.offsetHeight) - 8);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [full, onToday, parts]);
  // The item bar is fixed at the bottom; the sheet stands on it and may rise to the top of the screen.
  const [barH, setBarH] = useState(0);
  const [safeTop, setSafeTop] = useState(0);
  useLayoutEffect(() => {
    const el = metricsRef.current;
    if (!el) return;
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;top:0;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
    const measure = () => {
      // From the bar's top to the bottom of the screen (a floating bar has a gap under it).
      setBarH(Math.round(window.innerHeight - el.getBoundingClientRect().top));
      setSafeTop(Math.round(probe.getBoundingClientRect().height));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      probe.remove();
      window.removeEventListener("resize", measure);
    };
  }, [onToday]);
  useLayoutEffect(() => {
    document.documentElement.style.setProperty("--itembar-h", `${barH}px`);
    // いちばん低いシートの高さ：比較日のまとめの下に、この分の空きを取る（最後の行までシートの上に送れるように）。
    document.documentElement.style.setProperty("--sheet-min", `${MIN_HEIGHT}px`);
  }, [barH]);
  const heights = sheetHeights(spaceBelow - barH, window.innerHeight - barH, safeTop + 8);
  // Overlay sheets open to the same height as the graph sheet at its highest (rule: 重なり順と高さ).
  useLayoutEffect(() => {
    document.documentElement.style.setProperty(
      "--sheet-max",
      `${heights.max}px`,
    );
  }, [heights.max]);

  return (
    <DaySummaryContext.Provider value={setSummary}>
    {/* 台風の日 for every picture of a day: the table, the calendars, the summaries (#220). */}
    <TyphoonDaysContext.Provider value={typhoonOn}>
    <div
      className={full ? "app full wide" : "app"}
      data-page={onToday ? "today" : view.single ? "single" : "compare"}
      style={{ paddingBottom: onToday ? 24 : (view.single ? 24 : heights[sheetDetent] + 12) + barH }}
    >
      {!full && (
        <header className="app-head">
          <Brand store={store} />
          <div className="app-head-actions">
            {/* 比較｜1日 (#247): whether the comparison day is shown; the rest of the screen stays. */}
            <Segmented
              label="見かた"
              value={onToday ? "today" : view.single ? "single" : "compare"}
              options={[
                { id: "today", label: "今日" },
                // 名前は中身のとおり（12/18 初見の予行：「1日」で何日分もの表が出て迷った。渡辺さん「今日・比べる・日ごと」）。
                { id: "compare", label: "比べる" },
                { id: "single", label: "日ごと" },
              ]}
              onChange={(v) => {
                goPage(v === "today");
                if (v === "today") return;
                if (v === "single") setDaySummary(true);
                setSingle(v === "single");
              }}
            />
            {account.me && (
              <Button size="sm" className="head-report" onClick={() => setReportFrom({})} aria-label={reportSaved ? "記録しました。もう一度記録する" : "今の観察を記録する"}>
                {/* 記録したあとも字は「記録」のまま、✓ だけ足す（12/25 渡辺さん：「記録しました」に広がると題字が縮んだ） */}
                {reportSaved && <CheckGlyph />}
                記録
              </Button>
            )}
            <IconButton label="設定" onClick={() => setSettings(true)}>
              <GearIcon />
            </IconButton>
          </div>
        </header>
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
              metric={inSummary ? metricById("temp") : metric}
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
                      view.linked
                        ? "chip sm link-toggle on"
                        : "chip sm link-toggle"
                    }
                    onClick={() => setLinked(!view.linked)}
                    disabled={moving}
                    aria-pressed={view.linked}
                    title={
                      view.linked
                        ? "連動中：比較日は対象日に付いて動きます（タップで個別）"
                        : "個別：比較日は別に動きます（タップで連動）"
                    }
                  >
                    <LinkIcon linked={view.linked} />
                    {view.linked ? "連動" : "個別"}
                  </button>
                </>
              }
              compareHow={modeSelect}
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
              // The item bar stays visible under the sheet, so the sheet only says what it shows.
              <div className="sheet-head">
                {compareSummary ? (
                  <>
                    <span className="sheet-head-title"><ItemIcon id="summary" /><span className="sheet-head-text">まとめ</span></span>
                    <span className="sheet-head-end">{modeSelect}</span>
                  </>
                ) : shownFace === "trend" ? (
                  <>
                    <button className="back-btn" onClick={() => setFace("chart")} aria-label="日別に戻る">
                      <ChevronIcon />
                      日別
                    </button>
                    <span className="sheet-head-title"><ItemIcon id="light" /><span className="sheet-head-text">明るさの移り変わり</span></span>
                    <span className="sheet-head-end">{modeSelect}</span>
                  </>
                ) : shownFace === "hours" ? (
                  <>
                    <button
                      className="back-btn"
                      onClick={() => setFace("chart")}
                      aria-label="日別に戻る"
                    >
                      <ChevronIcon />
                      日別
                    </button>
                    <span className="sheet-head-title"><ItemIcon id={view.metric} long={(metric.title ?? metric.label).length > 4} /><span className="sheet-head-text">{`${metric.title ?? metric.label}の時間帯`}</span></span>
                    <span className="sheet-head-end">{modeSelect}</span>
                  </>
                ) : (
                  <>
                    {/* 日照 has a button here too, so its title is the chip's own word (日照), which fits at 360. */}
                    <span className="sheet-head-title"><ItemIcon id={view.metric} /><span className="sheet-head-text">{`${view.metric === "light" ? metric.label : (metric.title ?? metric.label)}の日別`}</span></span>
                    {view.metric === "light" ? (
                      <Button size="sm" className="trend-btn" onClick={() => setFace("trend")}>
                        移り変わり
                      </Button>
                    ) : (
                      <span className="sheet-head-hint">日をタップで時間帯</span>
                    )}
                    <span className="sheet-head-end">{modeSelect}</span>
                  </>
                )}
              </div>
            }
          >
            {compareSummary ? (
              <>
                {/* まとめの 2 つの面（12/18 渡辺さん 案 A）：概要＝1日の概要と同じ札、表＝今までの表。 */}
                <div className="cs-face">
                  <Segmented label="まとめの面" value={summaryFace} onChange={setSummaryFace} options={[{ id: "overview", label: "概要" }, { id: "table", label: "表" }]} />
                </div>
                <CompareSummary store={store} station={view.station} target={view.target} other={compareDate} today={today} all face={summaryFace}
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
                onPickDay={(d) => openDay(d, partner(d), "target")}
                onShiftDays={(n) => moveTarget(addDays(view.target, n))}
              />
            ) : shownFace === "chart" && view.metric === "visibility" ? (
              // 空気（11/25）：PM2.5・黄砂・視程の日別を3段で（AirCompare.tsx）。
              <parts.AirCompareDays store={store} station={view.station} target={view.target} partner={partner} today={today} onPickDay={(d) => openDay(d, partner(d), "target")} />
            ) : shownFace === "chart" ? (
              <parts.Chart
                store={store}
                station={view.station}
                target={view.target}
                partner={partner}
                metric={metric}
                height={chartHeight(heights[sheetDetent], metric)}
                onPickDay={(d) => openDay(d, partner(d), "target")}
                onShiftDays={(n) => moveTarget(addDays(view.target, n))}
                onToggleSun={() => set("sun", !view.sun)}
                roleOf={(d) => dayRole(d, today)}
                nounOf={(d) => (view.linked ? partnerNoun(view.mode, d, today) : null)}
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

      {feelMap && (
        <BetaContext.Provider value={beta}>
          <FeelContext.Provider value={feelSettings}>
            <FeelSheet
              store={store}
              station={view.station}
              target={view.target}
              partner={partner}
              onStep={(n) => moveTarget(addDays(view.target, n))}
              onClose={() => setFeelMap(false)}
            />
          </FeelContext.Provider>
        </BetaContext.Provider>
      )}

      {calendar && (
        <CalendarModal
          side={calendar}
          target={view.target}
          compare={compareDate}
          single={view.single}
          mode={view.mode}
          min={calendar === "target" ? bounds.min : FIRST_DAY}
          max={calendar === "target" ? bounds.max : last}
          store={store}
          station={view.station}
          today={today}
          partnerOf={partner}
          onTarget={moveTarget}
          onCompare={pickCompare}
          onPreset={setMode}
          onClose={() => setCalendar(null)}
          onMonthReview={(m) => {
            setCalendar(null);
            setMonthReview(m);
          }}
          onYearReview={(y) => {
            setCalendar(null);
            setYearReview(y);
          }}
        />
      )}

      {yearReview && (
        <FeelContext.Provider value={feelSettings}>
          <YearReview store={store} station={view.station} year={yearReview} today={today} onClose={() => setYearReview(null)} onMonth={setMonthReview} />
        </FeelContext.Provider>
      )}

      {monthReview && (
        <FeelContext.Provider value={feelSettings}>
          <MonthReview store={store} station={view.station} month={monthReview} today={today} onClose={() => setMonthReview(null)} />
        </FeelContext.Provider>
      )}

      {conditions && (
        <ConditionSheet
          store={store}
          station={view.station}
          target={view.target}
          compareDate={compareDate}
          onPick={pickCompare}
          preset={conditionsPreset}
          onClose={() => {
            setConditions(false);
            setConditionsPreset(undefined);
          }}
        />
      )}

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
