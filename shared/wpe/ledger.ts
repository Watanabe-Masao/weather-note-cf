// 意味の台帳（WPE M6 Phase 7 P0c、集計の契約 設計 第3版 4 章、設計審査 M6-P7D-17：既にある登録に無い欄だけ）。
// 既にあるもの（ここに書かない）：使っている所（shared/wpe/map.ts が import から作り docs/wpe-map.md に出す）・用途・限界・根拠（ASSET_META）・
// 品質の条件と時間の意味（演算の定義）・正本と入口（registry.ts・public.ts）。
// ここに書くのは、足りない 3 つだけ：意味の名前 → 演算（と変数・事実の判定の閾値）、移し替え前の場所（calc-sites の識別子）、試験の ID。
// 演算は台帳を読まない（演算の指紋に入れない）。数や閾値の値は、演算のパラメータとして結果の params に残る（ここは呼ぶときの値を持つだけ）。

/** 1 つの意味：画面が「月の平均気温」のように言うもの。入口（public.ts の aggregateOf）は、ここにある意味の名前だけを受ける。 */
import { TH } from "../weatherThresholds";

export interface Meaning {
  id: string;
  label: string;
  /** 演算の名前（id@版）。 */
  op: string;
  /** 材料の変数（登録の id）。 */
  var: string;
  /** 呼ぶときのパラメータ（事実の判定の閾値：雨の日 1 mm など。集計の契約 2-6）。閾値は shared/weatherThresholds.ts を参照し、写さない。 */
  params?: Readonly<Record<string, number>>;
  /** params の閾値の定義（shared/weatherThresholds.ts の id）。agg.count の value・below は定義の値と向き（">=" は below 0、"<" は below 1。照らし 2）。 */
  threshold?: string;
  /**
   * 意味の版（P4a、設計審査 M6-P4-01：解析条件の指紋）。演算・変数・params・閾値の向きと単位は test/wpe/meaning-conditions.json に固定し、
   * 変えたら記録との比べで落ちる。変えるときは rev を上げて記録を書き直す（演算の版とは別。演算のコードが同じでも条件が変われば上げる）。
   */
  rev: number;
  /** 移し替え前の場所（calc-sites の識別子）。 */
  movedFrom: readonly string[];
  /** 確かめる試験の ID。 */
  tests: readonly string[];
}

export const MEANINGS: readonly Meaning[] = [
  { id: "period.tempMean", label: "期間の平均気温（日平均気温の平均）", op: "agg.mean@1", var: "day.temp", rev: 1, movedFrom: ["src/ui/MonthReview.tsx#periodMean:mean"], tests: ["test/wpe/agg.test.ts", "test/data/month-agg.test.ts"] },
  { id: "period.maxMean", label: "期間の最高気温の平均", op: "agg.mean@1", var: "day.max", rev: 1, movedFrom: ["src/ui/MonthReview.tsx#periodMean:mean"], tests: ["test/wpe/agg.test.ts", "test/data/month-agg.test.ts"] },
  { id: "period.minMean", label: "期間の最低気温の平均", op: "agg.mean@1", var: "day.min", rev: 1, movedFrom: ["src/ui/MonthReview.tsx#periodMean:mean"], tests: ["test/wpe/agg.test.ts", "test/data/month-agg.test.ts"] },
  { id: "period.rainTotal", label: "期間の降水量の合計", op: "agg.sum@1", var: "day.rain", rev: 1, movedFrom: ["src/ui/MonthReview.tsx#statsOf:sum"], tests: ["test/wpe/agg.test.ts", "test/data/month-agg.test.ts"] },
  { id: "period.sunTotal", label: "期間の日照時間の合計", op: "agg.sum@1", var: "day.sun", rev: 1, movedFrom: ["src/ui/MonthReview.tsx#statsOf:sum"], tests: ["test/wpe/agg.test.ts", "test/data/month-agg.test.ts"] },
  { id: "period.rainDays", label: "雨の日の数（日降水量 1 mm 以上）", op: "agg.count@2", var: "day.rain", params: { value: TH.rainDay.value, below: 0 }, threshold: "rainDay", rev: 2, movedFrom: [], tests: ["test/wpe/agg.test.ts"] },
  // 割合の札（12/22 渡辺さん「10mm以上」）：数えるのは雨の日と同じ演算、線だけが違う。割合は演算にせず、この数えの答えから言葉の層が言う（shared/words/share.ts）。
  { id: "period.rain10Days", label: "日降水量 10 mm 以上の日の数", op: "agg.count@2", var: "day.rain", params: { value: TH.rain10Day.value, below: 0 }, threshold: "rain10Day", rev: 1, movedFrom: [], tests: ["test/wpe/agg.test.ts", "test/words/share.test.ts"] },
  { id: "period.hot30Days", label: "真夏日の数（最高気温 30℃ 以上）", op: "agg.count@2", var: "day.max", params: { value: TH.midsummerDay.value, below: 0 }, threshold: "midsummerDay", rev: 2, movedFrom: [], tests: ["test/wpe/agg.test.ts"] },
  { id: "period.hot25Days", label: "夏日の数（最高気温 25℃ 以上）", op: "agg.count@2", var: "day.max", params: { value: TH.summerDay.value, below: 0 }, threshold: "summerDay", rev: 2, movedFrom: [], tests: ["test/wpe/agg.test.ts"] },
  // 冬日は「未満」の線（12/20 型×要素の表の 3 番目：前は月の概要が自前で数えていた）。
  { id: "period.winterDays", label: "冬日の数（最低気温 0℃ 未満）", op: "agg.count@2", var: "day.min", params: { value: TH.winterDay.value, below: 1 }, threshold: "winterDay", rev: 1, movedFrom: ["src/ui/MonthReview.tsx#statsOf:frost"], tests: ["test/wpe/agg.test.ts", "test/data/year-counts.test.ts"] },
  // 曜日のページ（P6、12/12）：晴れの日は日照 6 時間以上の日の数。
  { id: "period.sunnyDays", label: "晴れの日の数（日照時間 6 時間以上）", op: "agg.count@2", var: "day.sun", params: { value: TH.sunnyDay.value, below: 0 }, threshold: "sunnyDay", rev: 2, movedFrom: [], tests: ["test/data/week-value.test.ts"] },
  // ウィジェットに要る型の 1 つ目（12/18 渡辺さん）：天気の窓「雨のない日が続いています（最後に雨が降ったのは N 日前）」。画面にはまだつながない。
  // 雨の日が続いた日数（meets 1）などは、使う所ができたときに足す（最初に読む JS の上限のため、今は足さない）。
  { id: "streak.dryDays", label: "1mm以上の雨が無い日が続いた日数", op: "agg.streak@1", var: "day.rain", params: { atLeast: TH.rainDay.value, meets: 0 }, threshold: "rainDay", rev: 1, movedFrom: [], tests: ["test/wpe/streak.test.ts"] },
  { id: "period.lowestMin", label: "期間でいちばん低い最低気温", op: "agg.extreme@2", var: "day.min", params: { lowest: 1 }, rev: 1, movedFrom: [], tests: ["test/wpe/extreme.test.ts"] },
  // 去年のこの時期と比べる札（12/19 渡辺さん「この時期、今日の最高気温は去年のいちばん低い最高気温を下回った」、統合審査の段 A）：
  // 去年の同じ日の前後 15 日の最高気温のいちばん低い値・高い値。主張は shared/claims/lastYearMax.ts。
  { id: "period.lowestMax", label: "期間でいちばん低い最高気温", op: "agg.extreme@2", var: "day.max", params: { lowest: 1 }, rev: 1, movedFrom: [], tests: ["test/last-year-max-claim.test.ts"] },
  { id: "period.highestMax", label: "期間でいちばん高い最高気温", op: "agg.extreme@2", var: "day.max", params: { lowest: 0 }, rev: 1, movedFrom: [], tests: ["test/last-year-max-claim.test.ts"] },
  // 前の日との差（12/20 渡辺さん「今つくる」）：統計の面の「前の日からの変わり幅」。month.ts の下がり幅の順位・standoutsOf はあとの PR で寄せる。
  { id: "delta.max", label: "最高気温の前の日との差", op: "day.delta@1", var: "day.max", rev: 1, movedFrom: [], tests: ["test/wpe/day-delta.test.ts"] },
  { id: "delta.min", label: "最低気温の前の日との差", op: "day.delta@1", var: "day.min", rev: 1, movedFrom: [], tests: ["test/wpe/day-delta.test.ts"] },
  // 続き型（12/20 渡辺さん「続きを切る」：差 0 の日で切る）。「最高気温は 11/7 から 3 日つづけて下がっている」。札は預かり（widget-candidates）。
  { id: "run.maxDown", label: "最高気温が前の日より下がった日の続き", op: "day.run@1", var: "day.max", params: { up: 0 }, rev: 1, movedFrom: [], tests: ["test/wpe/day-run.test.ts"] },
  { id: "run.maxUp", label: "最高気温が前の日より上がった日の続き", op: "day.run@1", var: "day.max", params: { up: 1 }, rev: 1, movedFrom: [], tests: ["test/wpe/day-run.test.ts"] },
  { id: "delta.temp", label: "平均気温の前の日との差", op: "day.delta@1", var: "day.temp", rev: 1, movedFrom: [], tests: ["test/wpe/day-delta.test.ts"] },
];

export const meaningOf = (id: string): Meaning | undefined => MEANINGS.find((m) => m.id === id);

/**
 * データの層の正本（集計の契約 K2・K3）：集計の公開入口（aggregateOf）を通さず、画面と Worker が同じ純粋な関数を呼ぶ意味。
 * `at` は正本の「ファイル#export の名前」。移し替え前の場所は、移した段で calc-sites から消えている（照らし 1 が見張る）。
 */
export interface DataMeaning {
  id: string;
  label: string;
  at: string;
  /** 移した段。 */
  stage: string;
  movedFrom: readonly string[];
  tests: readonly string[];
}

export const DATA_MEANINGS: readonly DataMeaning[] = [
  {
    id: "air.dayStats",
    label: "空気質の 1 日の値（時間の数・平均・最大。要る時間は呼ぶ側が渡す。画面の 3 つ・ふだんの物差し・Worker の比較の空気が呼ぶ）",
    at: "shared/airDay.ts#airDayStats",
    stage: "P1a・P1b",
    movedFrom: ["src/airBreakdown.ts#dayStats:Math.max", "src/airBreakdown.ts#dayStats:reduce", "src/airSummary.ts#airDay:reduce", "src/airSummary.ts#measuredMean:reduce"],
    tests: ["test/data/air-day.test.ts", "test/data/m6-pre.test.ts"],
  },
  {
    id: "pop.dayMax",
    label: "日の降水確率（6 時間ごとのいちばん大きい値。予報の行・発表の表のマス・前日の発表の比べ）",
    at: "shared/popDay.ts#popDayMax",
    stage: "P2",
    movedFrom: ["src/data/official.ts#overlayOfficial:reduce", "src/ui/forecastHistory/IssueWeek.tsx#popMax:reduce"],
    tests: ["test/data/pop-day.test.ts"],
  },
  {
    id: "typhoon.nearest",
    label: "台風が期間でいちばん近づいたとき（同点は先）と、その文「いちばん近く ○km・○hPa」（月の概要・台風の画面）",
    at: "shared/typhoon.ts#nearestOf",
    stage: "P3",
    movedFrom: ["src/ui/MonthReview.tsx#MonthReport.tyLine:reduce", "src/ui/TyphoonSheet.tsx#TyphoonSheet:reduce"],
    tests: ["test/data/typhoon-summary.test.ts"],
  },
  {
    id: "typhoon.strongestZone",
    label: "台風の期間で入った域のいちばん強い段（暴風域・強風域・域の外。月の概要・台風の画面）",
    at: "shared/typhoon.ts#strongestZone",
    stage: "P3",
    movedFrom: ["src/ui/TyphoonSheet.tsx#TyphoonSheet:reduce"],
    tests: ["test/data/typhoon-summary.test.ts"],
  },
];

/**
 * 分類表（第2版、計 101 の識別子）の、移し替えの予定（集計の契約 設計 第3版 5-2）。試験（照らし 1）が、calc-sites の cls=weather の識別子が
 * ここか MEANINGS の movedFrom にあるか（理由なしで残らないか）、ここに calc-sites に無い識別子が残っていないかを見張る。移したら、ここから外す。
 *   plan：移す段（P1a〜P13）。keep：残す理由（C 表示処理・データの層の正本）。out：WPE の対象外の理由（D）。
 */
export const PLANNED: Readonly<Record<string, { plan: string } | { keep: string } | { out: string }>> = {
  "src/account/MaintenanceSheet.tsx#MaintenanceBody:reduce": { out: "D WPE の対象外（分類表 第2版）" },
  "src/airVerdict.ts#latestMeasuredHour:Math.max": { plan: "P9b" },
  "src/chartMetrics.ts#hourlyExtreme:Math.max": { plan: "P10a" },
  "src/chartMetrics.ts#hourlyExtreme:Math.min": { plan: "P10a" },
  "src/data/authority.ts#decideHours:Math.max": { keep: "データの層の正本（出どころの順位と確定の判断）。分類表 第2版 #10" },
  "src/data/store.ts#plan.flush:Math.min": { out: "D WPE の対象外（分類表 第2版）" },
  "src/dayDetail.ts#axisRange:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/dayDetail.ts#axisRange:Math.min": { keep: "C 表示処理（分類表 第2版）" },
  "src/daySummaryLines.ts#hourNowOf:Math.max": { plan: "P9b" },
  "src/daySummaryLines.ts#rainLine:reduce": { plan: "P10a" },
  "src/daySummaryLines.ts#todayRainLine:reduce": { plan: "P10b" },
  "src/daySummaryLines.ts#windLine:Math.max": { plan: "P10a" },
  "src/daySummaryLines.ts#windLine:Math.min": { plan: "P10a" },
  "src/flows/screenFlows.ts#compareCells.perPerson:reduce": { out: "D WPE の対象外（分類表 第2版）" },
  "src/flows/screenFlows.ts#compareCells.pooled:reduce": { out: "D WPE の対象外（分類表 第2版）" },
  "src/flows/screenFlows.ts#compareCells:reduce": { out: "D WPE の対象外（分類表 第2版）" },
  "src/startupTiming.ts#markFirstView:reduce": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/AirCompare.tsx#AirCompareDays:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/AirCompare.tsx#AirCompareHours:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/AirQualityCard.tsx#Panels:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/Chart.tsx#ValueLabels:reduce": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/DayDetail.tsx#Parts.mean:reduce": { plan: "P7" },
  "src/ui/DayDetail.tsx#Parts.peak:Math.max": { plan: "P7" },
  "src/ui/DayDetail.tsx#Parts:mean": { plan: "P7" },
  "src/ui/DayGlance.tsx#GlanceTiles:Math.max": { plan: "P12" },
  "src/ui/DayGlance.tsx#GlanceTiles:Math.min": { plan: "P12" },
  "src/ui/FeelBar.tsx#bandGradient:reduce": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/HistoryCompareBoard.tsx#HistoryCompareBoard:Math.max": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/HistoryCompareBoard.tsx#HistoryCompareBoard:Math.min": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/HistoryCompareBoard.tsx#HistoryCompareBoard:reduce": { out: "D WPE の対象外（分類表 第2版）" },
  "src/hourCompareRead.ts#fewDaysNote:Math.min": { plan: "P13" }, // 12/11 段1 比べ（rd-1a）で HourCompare から移した
  "src/ui/LearnedCompareBoard.tsx#LearnedCompareBoard:reduce": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/LightTrend.tsx#LevelView.win:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/LightTrend.tsx#LevelView.win:Math.min": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/LightTrend.tsx#LevelView:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/LightTrend.tsx#LevelView:Math.min": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/MiniDayChart.tsx#MiniDayChart:reduce": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/MonthOutlook.tsx#classesOf:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/MonthReview.tsx#FeelMonth.bar:reduce": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/MonthReview.tsx#MonthReport:statsOf": { plan: "P5b" },
  "src/ui/MonthReview.tsx#MonthReview:statsOf": { plan: "P5a" },
  "src/ui/MonthReview.tsx#MonthSeries:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/MonthReview.tsx#MonthSeries:Math.min": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/MonthReview.tsx#WeekDetail.noonLevel:reduce": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/MonthReview.tsx#WeekDetail:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/MonthReview.tsx#WeekDetail:Math.min": { keep: "C 表示処理（分類表 第2版）" },
  "src/monthMath.ts#mean:reduce": { plan: "P5a" },
  "src/bandRow.ts#bandDayOf:Math.max": { plan: "P7" },
  "src/bandRow.ts#bandDayOf:Math.min": { plan: "P7" },
  "src/bandRow.ts#bandDayOf:mean": { plan: "P7" },
  "src/bandRow.ts#bandDayOf:sum": { plan: "P7" },
  "src/monthMath.ts#sum:reduce": { plan: "P5a" },
  "src/ui/MoonSheet.tsx#MoonSheet:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/MoonSheet.tsx#MoonSheet:Math.min": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/MoonSheet.tsx#MoonTrend:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/MoonSheet.tsx#MoonTrend:Math.min": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/MoonStory.tsx#MoonStory:Math.max": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/MoonStory.tsx#MoonStory:reduce": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/storyTiming.ts#beatToProgress:reduce": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/MoonStory.tsx#pauseSum:reduce": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/storyTiming.ts#progressToBeat:reduce": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/PartsOutlook.tsx#PartsOutlook:reduce": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/RainAsOfCard.tsx#RainAsOfCard:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/Settings.tsx#SettingsBody:Math.max": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/ShortHistoryBoard.tsx#ShortHistoryBoard:Math.max": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/ShortHistoryBoard.tsx#ShortHistoryBoard:Math.min": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/SunSheet.tsx#SunSheet:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/SunTestBoard.tsx#SunTestBoard:Math.max": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/SunTestBoard.tsx#SunTestBoard:Math.min": { out: "D WPE の対象外（分類表 第2版）" },
  "src/ui/WindRose.tsx#WindRose:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/WindRose.tsx#WindRose:sum": { plan: "P13" },
  "src/ui/YearReview.tsx#YearFeel.bar:reduce": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/YearReview.tsx#YearMonths:Math.max": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/YearReview.tsx#YearMonths:Math.min": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/YearReview.tsx#YearReview:statsOf": { plan: "P5a" },
  "src/ui/forecastHistory/ForecastHistory.tsx#ForecastHistoryPanel:Math.max": { plan: "P9a・P9b" },
  "src/ui/forecastHistory/IssueWeek.tsx#WeekTable:reduce": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/forecastHistory/SplitHeader.tsx#SplitHeader:reduce": { plan: "P10b" },
  "src/ui/forecastHistory/actual.ts#rangedTemps:Math.max": { plan: "P9a" },
  "src/ui/forecastHistory/actual.ts#rangedTemps:Math.min": { plan: "P9a" },
  "src/ui/jmaTemps.ts#jmaNearText:reduce": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/rainNow/RainNowBoard.tsx#aheadItems:reduce": { plan: "P13" },
  "src/ui/rainNow/RainNowGraph.tsx#RainNowGraph.pick:reduce": { keep: "C 表示処理（分類表 第2版）" },
  "src/ui/sheetMotion.ts#releaseTarget:reduce": { out: "D WPE の対象外（分類表 第2版）" },
};

/**
 * 言葉の境目（集計の契約 2-6、P4a）：数を言葉に分ける境目。気象の判定条件（shared/weatherThresholds.ts）とも、研究済みの型の条件とも別。
 * 変えると利用者の受け取る言葉が変わるが、集計の結果は変わらない。演算は読まない。
 * 月と年の値の違い（M6-P4-03）：既存の月・年の比べの表示で使っていた境目を、互換のため変えずに移した。期間ごとに違う境目の統計的な
 * 妥当性は未検証。過去の気象データの分布で確かめて見直す（「期間が長いほど同じ割合の差は珍しい」は確かめる前の仮説）。
 */
export const WORD_BOUNDS = {
  /** 「気温は前年並み」：平均気温の差（℃）がこれ未満。 */
  tempSame: { month: 0.5, year: 0.3 },
  /** 「雨は同じくらい」：降水量の差（mm）が、mm と前年の割合の大きい方より小さい。 */
  rainSame: { month: { mm: 5, share: 0.15 }, year: { mm: 30, share: 0.1 } },
  /** 「日差しは多め・少なめ」：日照時間の比（今年 ÷ 前年）が more より大きい・less より小さい。 */
  sunRatio: { month: { more: 1.1, less: 0.9 }, year: { more: 1.05, less: 0.95 } },
  /** 「日差しはほとんどなし」：その日の日照時間（時間）がこれ未満（まとめの文）。 */
  sunLittle: 1,
  /**
   * 「ほぼ同じ」の 1℃ の線（2 つの日の値の差の大きさがこれ未満）。置き場はここ 1 か所で、意味ごとに名前を分ける
   * （12/24 3:54 渡辺さんの決定、設計の 1 枚「1℃ の線を、意味ごとの名前に分ける」）。数はどれも 1 のままで、言葉も変わらない。
   * 1 つの名前のままだと、続きの線を直しただけで、比べるページや日ごとのページの文まで変わるため。
   *   run：続きを切る線（状態の側）。流れの向き（shared/claims/dayFlow.ts flowDirOf）と傾向の逆の動き。1℃ 未満の日は「N 日間続けて」を切る
   *     （12/23 渡辺さん）。根拠の台帳 flow.run.line・flow.ahead.line（shared/claims/grounds.ts）の値と同じ（試験が照らす）。
   *   word：前後の日との比べの文・差の棒に「ほぼ同じ」と添える線（shared/insights/day.ts、words.ts の nearSame）。
   *   week：この先 7 日の平均と直前の 7 日の比べ（shared/insights/month.ts）。
   *   hit：発表と実績の「ほぼ予報どおり」（shared/insights/issue.ts）。
   * どれも仮の数で、言葉の境目として数えて決めた数ではない（12/20 に flow.same・month.aheadSame・issue.hit の 3 か所から 1 つにまとめた）。
   * 「同じ」（向きの無い差）は差がちょうど 0 のときだけで、この線は使わない。月・年の「前年並み」は tempSame（期間の平均どうしの別のものさし）。
   * 見張り：test/quality/near-same-word.test.ts（「ほぼ同じ」を書くファイルはこの線を読む）。
   */
  nearSame: { run: 1, word: 1, week: 1, hit: 1 },
  /** 月の報告の「月を通して大きな変化はなかった」：上旬と下旬の最高気温の平均の差（℃）がこれ未満。 */
  trendFlat: 1,
} as const;
