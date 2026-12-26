// 1日モード (#247): the selected day on its own.
// 2026-11-24 渡辺さん「1日画面の情報量の多さ、気温・空・大気など他の画面と表示内容が被っている」：
//   - 数字は上の表だけ（同じ日の同じ値を何か所にも出さない）。見出しは天気と一言と出どころ（札・ⓘ）。
//   - その下は、帯で選んだ仲間のものだけ：
//       気温：24時間のグラフ → 今日はここまで／このあと（最高・最低）→ 時間帯の気温 → 肌感
//       空・光：日の出・日の入り・昼の長さ → 24時間のグラフ
//       雨・風：今日は雨の見込み → 24時間のグラフ → 今日はここまで／このあと（降水・風）→ 時間帯の降水確率
//       大気：24時間のグラフ
//     グラフは1本で、見出しはグラフの「24時間」だけ（今日の「ここまで／このあと」の小さい線はやめた）。項目を選ぶのは下の帯だけ（項目の札8つはやめた）。
//   - まとめは3つの面（11/29、統計は 12/1）：概要（その日のこと）、発表と実績（発表ごとの移り変わり・天気図・雨の量（参考）。畳まない）、統計（この期間の中での立ち位置）。
//   - 気温と雨・風の根拠と記録（自分の記録／降水確率と風の予報の移り変わり）は、ふだん畳んでおく。
// Nothing here is computed anew: the values, hours, parts and words are the ones the comparison
// screens already use (chartMetrics, dayDetail, dayParts, dayComment).

import { confSource, dayHighLow, isJmaConfidence, isJmaForecastDay, jmaValue, OM_BIAS_NOTE, provisionalLead, rangeSource, sourceTag, sourceText, valueSource } from "../sourceTag";
import { JmaForecastLink, OpenMeteoCredit } from "./SourceCredit";
import { windDirName } from "../../shared/ids/windDir";
import { windSummary } from "../../shared/windDirection";
import { NowCard } from "./NowCard";
import { Fragment, lazy, type ReactNode, Suspense, useContext, useEffect, useId, useMemo, useState } from "react";
import { markFirstView } from "../startupTiming";
import { clockOf, dayEdges } from "../../shared/dayParts";
import { hoursOf, SUN_DAY } from "../../shared/timeBands";
import { hoursWeather } from "../../shared/dayWeather";
import { provisionalNote } from "../../shared/provisionalNote";
import { levelOf } from "../../shared/feel";
import { SENSATIONS, EXPOSURES } from "../beta/reports";
import { useReports } from "../beta/useReports";
import { typhoonSentence } from "../data/dayComment";
import { dayInputOf, insightDates } from "../data/insightInput";
import { dayInsights } from "../../shared/insightText";
import { type Brief, type Insight, pick, type Where, whereOf } from "../../shared/insights";
import { InsightList } from "./InsightList";
import type { WeatherStore } from "../data/store";
import { useTyphoonOn } from "../data/typhoonDays";
import { hourSeries } from "../dayDetail";
import { formatValue, METRICS, type MetricId } from "../metrics";
import { kindLabel, KindWord } from "./kindLabel";
import { DaySummaryContext } from "./daySummaryPress";
import { FeelContext, levelColor, levelName } from "./FeelBar";
import { HourFace } from "./HourFace";
import { shownClock, shownDayLength, shownSun } from "../data/sun";
import { Button, Chip, Conf, confidenceOfRow, Fold, Glyph, Segmented } from "./kit";
import { RainNowBoard, StatsFace } from "./lazyScreens";
import { ITEM_GROUPS } from "./ItemBar";
import { addDays, jstHour } from "../../shared/dates";
import { useX1Hours } from "../data/x1/input";
import { missingOf } from "../../shared/claims/fetched";
import { HOURS_WAIT, missingSaid } from "../fetchedSaid";
import { claimMissingOf, dayClaimOf } from "../data/dayClaimOf";
import { hoursStateOf } from "../data/dayStates";
import { DayWeatherIcon, WeatherIcon, wxMarkClass } from "./WeatherIcon";
import { WxChart } from "./WxChart";
import { RadarChip, RadarSay, RainNowCard } from "./rainNow/RainNowCard";
import { ForecastHistoryPanel } from "./forecastHistory/ForecastHistory";
import { RainWindHistory } from "./forecastHistory/RainWindHistory";
import { useForecastHistory } from "../data/historyCache";
import { pickIssue } from "../data/forecastPick";
import { headlineChange, shownChanges } from "../../shared/forecastChanges";
import { ForecastHistory as HistoryModel } from "../../shared/forecastHistoryModel";
import { TodaySplit } from "./TodaySplit";
import { dayValueClaim } from "../../shared/claims/day";
import { tap } from "../claimTap";
import { claimValueParts, claimValueText, dayMaxHead } from "../claimWords";
import { AirQualityCard } from "./AirQualityCard";
import { useSummaryLines } from "./useSummaryLines";
import { SaidText } from "./SaidText";
import { SummaryText } from "./SummaryText";
import { DayGlance } from "./DayGlance";
import { dateLabel } from "../design/format";
import { ModalSheet } from "./ModalSheet";
import { useLookback } from "../data/lookback";
import { LOOKBACK_WORDS } from "./lookback/words";

const LookbackSheet = lazy(() => import("./lookback/LookbackSheet").then((m) => ({ default: m.LookbackSheet })));
import { formatNumber } from "../../shared/numbers";
import { useNearTime } from "./nearBars/nearPick";

interface Props {
  store: WeatherStore | null;
  station: string;
  date: string;
  today: string;
  metric: MetricId;
  /** まとめ（帯の先頭）を見ているか。 */
  summary: boolean;

  /** まとめの行を押した：その仲間の項目へ。 */
  onPickItem: (id: MetricId) => void;
  /** ほかの仲間の画面から、まとめへ（雨・風の「雨の量の予報と実績を見る」）。 */
  onPickSummary: () => void;
  /** まとめの空気の行を押した：空気の画面へ。 */
  onPickAirq: () => void;
  onOpenFeel: () => void;
  onToggleSun: () => void;
}


export function DayDetail({ store, station, date, today, metric, summary, onPickItem, onPickSummary, onPickAirq, onOpenFeel, onToggleSun }: Props) {
  const openSummary = useContext(DaySummaryContext);
  const day = store?.getDay(station, date);
  const row = day?.state === "ready" ? (day.row ?? null) : null;
  // 行が無いわけ（S-03）：読み込み中だけを「…」に。失敗・記録なしは、そう言う。
  // 段2 工程5（移すだけ）：行が無いわけは日の主張の不明のわけから（src/data/dayClaimOf.ts）。
  const dayMissing = row ? null : claimMissingOf(dayClaimOf(store, station, date, today, "max"), today);
  const hours = store?.getHours(station, date);
  const rows = hours?.state === "ready" ? hours.rows : null;
  const ty = useTyphoonOn()(date);
  const typhoon = ty === "none" || ty === "unknown" ? null : ty;
  // まとめの文：気づきの候補から選ぶ（shared/insights、README 7.5）。1か月の流れに要る日は、後から取りに行く。
  useEffect(() => store?.prefetch(station, insightDates(date), "insights"), [store, station, date]);
  // 起動の時間：1日の画面に、その日の数字が初めて出たとき（src/startupTiming.ts、管理者の「全部コピー」に付く）。
  useEffect(() => {
    if (row) markFirstView("day");
  }, [row]);
  const typhoonSay = typhoonSentence(typhoon);
  // 前後の日との比べの材料（X1 PR 5a）：要る時間の行を頼み（D2）、店から作る。12/17 の時点では、気づきの文はまだ読まない。
  useX1Hours(store, "day", station, date, today, jstHour());
  // 見出しの前後の日の比べは、ひと目の差の棒のスライダーと同じ T で（表示の矛盾の審査 V12）。
  const near = useNearTime(station, date, today);
  const dayIn = dayInputOf(store, station, date, today, typhoonSay, near.now);
  const picked = pick(dayInsights(dayIn), "day");
  // 見出しで言った数字は、項目の行で繰り返さない（数字は1か所、2026-11-29 渡辺さん）。
  const saysNextMorning = picked.lead?.kind === "day.nextMorning" || picked.sections.some((x) => x.items.some((i) => i.kind === "day.nextMorning"));
  const conf = confidenceOfRow(row);
  // 今日：過ぎた時間は観測、これからは予報。「ここまで／このあと」は時間の値で分ける（TodaySplit）。
  // 見出しの最高・最低は表と同じ日の行の値（2026-11-24 渡辺さん「揃えてください」：時間ごとから計算し直すと気象庁の値と食い違う）。
  // 段2 工程3（移すだけ）：日の最高・最低は主張から（shared/claims/day.ts。値は dayHighLow と同じ日の行の値）。
  // 見出しの最高気温の行はこの主張の値（最低は見出しに出さない）。今日の分け方（TodaySplit）には渡さない（このあとは残りの時間の予報。12/16 外部の点検 B02）。
  const maxC = row ? tap(`dayDetail.${date}.max`, store, dayValueClaim(row, station, "max")) : null;
  // 暫定の日：いまの値の出どころ・待っているもの・確定の見込み（shared/provisionalNote.ts）
  // ふだんは「暫定 ⓘ」だけ。ⓘ で開く（ほかの説明と同じ InfoNote の形、2026-11-18 渡辺さん）。
  const prov = day?.state === "ready" ? provisionalNote(row, date, today, day.kind === "fixed") : null;
  const [provOpen, setProvOpen] = useState(false);
  // この日の値の出どころは ⓘ で開く（2026-11-18 渡辺さん「出どころは ⓘ でいい」）。暫定の日は待っているものも。
  // 雨の見込みは「今」のものなので、今日の 1日モードにだけ（RainNowCard）。押すと地図のシート。
  const [rainOpen, setRainOpen] = useState(false);
  // 文字のまとめ（今までの概要）のシート（12/1）。
  const [textOpen, setTextOpen] = useState(false);
  // きのうの振り返り（12/26）：公開した記事がある日だけ、まとめの最初の行から開ける。
  const lookback = useLookback(station, date);
  const [lookOpen, setLookOpen] = useState(false);
  // 出どころ（予報の出典、2026-11-23）：予報の日は項目ごとに（気象庁のどの発表か、Open-Meteo か）。実績の日は札の説明。
  const tag = day?.state === "ready" ? sourceTag(row, day.kind) : "";
  // 気象庁の値に手を入れた所（降水確率の選び・寒暖差）は「Weather Note が…」と分けて書く。Open-Meteo はリンクとライセンス（FS-02）。
  const range = rangeSource(row);
  const om = (what: string) => (
    <>
      <OpenMeteoCredit />
      {what}
    </>
  );
  const fromJma = (text: string) => (text.startsWith("Open-Meteo") ? om(text.slice("Open-Meteo".length)) : text);
  const sources: [string, ReactNode][] =
    row?.type === "forecast"
      ? [
          ["天気", fromJma(valueSource(row, "dayWeather")!)],
          ["最高・最低", fromJma([...new Set([valueSource(row, "max")!, valueSource(row, "min")!])].join("／"))],
          ...(range ? ([["寒暖差", range]] as [string, ReactNode][]) : []),
          ["降水確率", fromJma(valueSource(row, "probability")!)],
          ...(conf
            ? ([
                [
                  "信頼度",
                  isJmaConfidence(row) ? confSource(row, conf) : om(confSource(row, conf)),
                ],
              ] as [string, ReactNode][])
            : []),
          ["そのほか", om("：平均・雨の量・湿度・風 など、気象庁の予報に無い値")],
          // 補完の日（最高も Open-Meteo）：低めに出やすい目安（比べた地点だけ）。
          ...(!jmaValue(row, "max") && OM_BIAS_NOTE[station] ? ([["目安", <SaidText key="bias" said={OM_BIAS_NOTE[station]} />]] as [string, ReactNode][]) : []),
          ...(isJmaForecastDay(row) ? ([["気象庁", <JmaForecastLink key="jma" />]] as [string, ReactNode][]) : []),
        ]
      : [["出どころ", tag ? sourceText(tag) : "—"]];

  // 帯で選んだ仲間（src/ui/ItemBar.tsx）。まとめ（summary）は帯の先頭、1日を開いたときはいつもここから（2026-11-24）。
  const group = summary ? "summary" : (ITEM_GROUPS.find((g) => g.items.includes(metric))?.id ?? "temp");
  // 根拠と記録の開け閉め：仲間（とその日）ごと。ほかの仲間や日に移ると畳んだところから（中身が違うので）。
  const [basisFor, setBasisFor] = useState<string | null>(null);
  const basisOpen = basisFor === `${group}/${date}`;
  const setBasisOpen = (open: boolean) => setBasisFor(open ? `${group}/${date}` : null);
  // まとめの中の2つの面（11/29 渡辺さん「まとめ → 概要 → 発表と実績」）：概要（その日のこと）と、発表と実績（どの時点の発表が、実績とどうだったか）。
  // まとめにいる間は、日を移っても選んだ面のまま（発表と実績を日ごとに続けて見られるように）。
  const [tab, setTab] = useState<"overview" | "issue" | "stats">("overview");
  // まとめを離れたら概要に戻す（帯の「まとめ」を押したときは、いつも概要から。2026-11-24「1日を開いたときはいつもここから」と同じ考え）。
  // 雨・風の「雨の量の予報と実績を見る」は、離れたあとに面を選んでからまとめへ行くので、発表と実績が開く。
  // 概要の文は、項目の欄にまとめる（11/30）：気温の話は気温の欄、雨は雨、風は風。先頭の1文だけ、いちばん上に残す。
  // 日差しの文は、空・光の欄の1行がもう同じことを言っているので、欄には足さない（先頭の1文になったときだけ出る）。
  const ROW_OF: Record<string, Where> = { 気温: "temp", 雨: "rain", 風: "wind" };
  type KvGroup = { head: string | null; rows: Brief[]; inline: boolean };
  const rowsOf = (i: Insight): Brief[] => i.rows ?? [{ k: "", v: i.text }];
  /** 出すと決まった候補すべて（先頭の1文に出した物も含む：気温の面の比べには全部並べる）。 */
  const shownAll = [...(picked.lead ? [{ i: picked.lead, sec: picked.lead.section }] : []), ...picked.sections.flatMap((sec) => sec.items.map((i) => ({ i, sec: sec.section })))];
  const hereName = date === today ? "今日" : "この日";
  // 予報の値の行は、その行の値の後ろに小さく「見込み」（rd-25、12/18 渡辺さん「勧めで」：前は見出しに「（見込み）」を 1 度だけ付けていて、
  // 見出しが条件を背負い、どの値が見込みか分からなかった）。
  /**
   * まとめの欄に出す分（11/30 渡辺さんの共有した見直し：気温の比べが画面の大半を占めて、雨が見落とされる）。
   * 気温は「その日の最高気温・明日との差・明日の朝・寒暖差」に絞る。昨日・先週・来週・この先の平均・1か月は、気温の面に全部ある
   * （tempCompare。消さずに、置き場所を変えた）。雨・強風は文のまま。先頭の1文に出した物は繰り返さない。
   */
  const rowMore = (label: string): KvGroup[] => {
    const where = ROW_OF[label];
    if (!where) return [];
    const items = picked.sections.flatMap((sec) => sec.items.filter((i) => whereOf(i.kind) === where));
    if (where !== "temp") return items.length ? [{ head: null, rows: items.flatMap(rowsOf), inline: true }] : [];
    const tomorrow = shownAll.find((x) => x.i.kind === "day.flowAhead")?.i.rows?.[0];
    const own = items.flatMap((i) => (i.rows ?? []).filter((r) => r.own));
    const list: Brief[] = [
      ...(maxC && claimValueParts(maxC, 1) ? [{ k: dayMaxHead(hereName, maxC), v: `${claimValueText(maxC, 1)}℃`, fc: !!maxC.marks.forecast }] : []),
      ...(tomorrow ? [tomorrow] : []),
      ...own,
    ];
    return list.length > 1 || own.length ? [{ head: null, rows: list, inline: true }] : [];
  };
  /** 気温の面：最高気温の比べを全部（どの行も、その日の最高気温と「今日との差」）。その下に、この1か月。 */
  const tempCompare = (): KvGroup[] => {
    const items = shownAll.filter((x) => whereOf(x.i.kind) === "temp");
    const cmp = items.filter((x) => x.sec === "back" || x.sec === "ahead").flatMap((x) => x.i.rows ?? []).filter((r) => !r.own);
    const month = items.filter((x) => x.sec === "month").flatMap((x) => x.i.rows ?? []);
    return [
      { head: `最高気温の比べ（${hereName}との差）`, rows: cmp, inline: false },
      { head: "この1か月", rows: month, inline: false },
    ].filter((g) => g.rows.length > 0);
  };
  /** 数字（と単位・符号）を太く：拾い読みで数字に目が行くように。 */
  const emph = (v: string) => v.split(/([+−]?\d+(?:\.\d+)?(?:℃|mm|m\/s|時間|番目に?)|いちばん)/).map((p, n) => (n % 2 ? <b key={n}>{p}</b> : p));
  const kvGroups = (groups: KvGroup[]) =>
    groups.map((g, gi) => (
      <span key={gi} className="dd-sum-more">
        {g.head && <small className="dd-sum-head">{g.head}</small>}
        {g.rows.map((r) =>
          r.k ? (
            <span key={r.k} className="dd-sum-kv">
              <span className="dd-sum-k">{r.k}</span>
              <span className="dd-sum-v">
                {emph(r.v)}
                {r.d && <small className="dd-sum-d">{r.d}</small>}
                {r.fc && <small className="dd-sum-fc">見込み</small>}
              </span>
            </span>
          ) : (
            <span key={r.v} className="dd-sum-say">
              {r.v}
            </span>
          ),
        )}
      </span>
    ));
  const sumId = useId();
  const [wasSummary, setWasSummary] = useState(summary);
  if (wasSummary !== summary) {
    setWasSummary(summary);
    if (!summary) setTab("overview");
  }
  // 風の、表に無い値（主な風向・まとまり・静穏。16方位の最頻値、2026-11-22 渡辺さん）は雨・風のグラフの下に1行。
  const wind = group === "rainwind" && rows?.length ? windSummary(rows) : null;
  const windNote =
    wind && (wind.n || wind.calm)
      ? [`主な風向 ${wind.mode != null ? windDirName(wind.mode) : "定まらない"}`, ...(wind.r != null ? [`まとまり ${wind.r.toFixed(2)}`] : []), ...(wind.calm ? [`静穏 ${wind.calm}時間`] : [])].join("・")
      : "";
  // 今日の夜の冷え込みは、明日の朝の最低で言う（表の明日の最低と同じ値・同じ書き方、2026-11-24 渡辺さん C）。
  const next = date === today ? store?.getDay(station, addDays(date, 1)) : null;
  const nextRow = next?.state === "ready" ? next.row : null;
  const nextMin = dayHighLow(nextRow).min;
  const latest = date === today ? (store?.getLatest(station) ?? null) : null;
  // まとめの6行（src/ui/useSummaryLines.ts、その日の要約と同じ行）。
  const lines = useSummaryLines(store, station, date, today, { saysNextMorning, air: group === "summary" });
  // 予報の変化のいちばん大事な1つ（まとめの見出しの下、2026-11-24 見本の①）。押すと根拠と記録の「この日の予報の変化」へ。
  const history = useForecastHistory(station, date, group === "summary");
  const headline = useMemo(() => {
    if (!history.r?.supported) return null;
    const now = `${new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 19)}+09:00`;
    return headlineChange(shownChanges(new HistoryModel(history.r).slots(date, now)));
  }, [history.r, date]);

  // まとめの欄の並び：下の帯と同じ順（気温→空・光→雨・風→大気→空気）。比較のまとめも同じ順（12/10 渡辺さん「並びを同じにすると
  // 認知的負荷が小さくなる。変えるなら両方」、改善レビュー R-04）。前は雨を先にしていた（11/30：今からの行動に関わるため）。
  const groupAt = (g: string) => ITEM_GROUPS.findIndex((x) => x.id === g);
  const ordered = [...lines].sort((p, q) => groupAt(p.group) - groupAt(q.group));
  /** 予報の変化のいちばん大事な1つは、その項目の欄から（雨の有無・降水確率は雨の欄、最高・最低は気温の欄）。 */
  const changeRow = headline ? (/^(rain|pop)/.test(headline.kind) ? "雨" : "気温") : null;

  if (group === "summary")
    return (
      <section className="day-detail" aria-label="1日のまとめ" data-group="summary">
        {/* まとめの3つの面（11/29、統計は 12/1）：概要＝その日のこと、発表と実績＝どの時点の発表が実績とどうだったか（今の詳しさのまま、畳まない）、統計＝この期間の中での立ち位置。 */}
        <Segmented
          label="まとめの面"
          value={tab}
          onChange={setTab}
          options={[
            { id: "overview", label: "概要" },
            { id: "issue", label: "発表と実績" },
            { id: "stats", label: "統計" },
          ]}
        />
        {tab === "overview" ? (
          <>
          {/* いちばん上は、今からの行動に関わること：雨雲レーダーが雨を見込むときだけ（今日、11/30）。 */}
          {/* 雨雲レーダーの1行は、降水の札の中へ（12/1 渡辺さん「これはここの中に」）。 */}
          {/* 概要はひと目（絵、DayGlance）がメイン。いちばん上の天気を押すと、文字のまとめ（今までの概要）をシートで（12/1 渡辺さん）。 */}
          <DayGlance
            store={store}
            station={station}
            date={date}
            kind={kindLabel(store, station, date)}
            lead={picked.lead ? (picked.lead.head ?? picked.lead.text) : null}
            onOpenText={() => setTextOpen(true)}
            onOpenRadar={date === today ? () => setRainOpen(true) : undefined}
            onPickItem={onPickItem}
            onPickAirq={onPickAirq}
            extra={
              typhoon && openSummary != null ? (
                <Button kind="secondary" size="sm" onClick={() => openSummary({ date, other: null })}>
                  台風{typhoon.number}号の情報
                </Button>
              ) : null
            }
          />
          {textOpen && (
            <ModalSheet title={`${dateLabel(date)}のまとめ`} label={`${dateLabel(date)}の文字のまとめ`} onClose={() => setTextOpen(false)} size="fit" className="day-text-sheet">
            <div className="dd-hero">
              <span className="dd-pic">{row ? <DayWeatherIcon row={row} station={station} size={44} compound /> : dayMissing ? null : <span className="skeleton icon" />}</span>
              {row ? <InsightList picked={picked} today={date === today} className="dd-say" label="この日のまとめ" leadOnly /> : <p className="dd-say">{dayMissing ? <SaidText said={missingSaid(dayMissing)} /> : "…"}</p>}
              <span className="dd-kind">
                <KindWord tag={kindLabel(store, station, date)} />
                {conf && <Conf value={conf} jma={isJmaConfidence(row)} />}
                {row && (
                  <button className="info-btn" onClick={() => setProvOpen(!provOpen)} aria-expanded={provOpen} aria-label={provOpen ? "出どころの説明を閉じる" : "出どころの説明を開く"}>
                    ⓘ
                  </button>
                )}
              </span>
            </div>
            {!prov && provOpen && row && (
              <div className="dd-prov plain">
                <dl>
                  {sources.map(([k, v]) => (
                    <Fragment key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </Fragment>
                  ))}
                </dl>
              </div>
            )}
            {prov && provOpen && (
              <div className="dd-prov">
                <p className="dd-prov-lead">{provisionalLead(tag || "provisional")}</p>
                <dl>
                  <dt>いまの値</dt>
                  <dd>{prov.source}</dd>
                  <dt>待っているもの</dt>
                  <dd>
                    {/* 待っているものは1行に1つ（「、」でつなぐと読み分けにくい、2026-11-18 本番の見た目） */}
                    {prov.waiting.map((w) => (
                      <span key={w} className="dd-prov-item">
                        {w}
                      </span>
                    ))}
                  </dd>
                  <dt>確定の見込み</dt>
                  <dd>{prov.when}</dd>
                </dl>
              </div>
            )}

            {/* 仲間ごとに1行。押すとその仲間の画面へ。今日の雨の行には雨雲レーダー。 */}
            <div className="dd-sum" role="list" aria-label="項目ごとのまとめ">
              {/* きのうの振り返り（12/26 渡辺さん）：記事がある日だけ、最初の行に。押すと記事の面。 */}
              {lookback && (
                <div className="dd-sum-row" role="listitem">
                  <Button kind="quiet" className="dd-sum-line" onClick={() => (setTextOpen(false), setLookOpen(true))}>
                    <span className="dd-sum-label">{LOOKBACK_WORDS.label}</span>
                    <Glyph name="next" />
                    <span className="dd-sum-body">
                      <span className="dd-sum-text">{lookback.title.join("")}</span>
                    </span>
                  </Button>
                </div>
              )}
              {ordered.map((l) => (
                <div key={l.label} className="dd-sum-row" role="listitem">
                  {/* ボタンの読み上げの名前。文は描く部品だけが文字にできるので、aria-label でなく、見せない字を指す。 */}
                  <span id={`${sumId}-${l.label}`} hidden>
                    {l.label}：<SummaryText line={l} />
                    {rowMore(l.label)
                      .flatMap((g) => g.rows.map((r) => `、${`${r.k} ${r.v}${r.d ? ` ${r.d}` : ""}${r.fc ? (/い$/.test(`${r.d ?? r.v}`) ? "見込み" : "の見込み") : ""}`.trim()}`))
                      .join("")}
                    。押すと{l.label}の画面
                  </span>
                  <Button
                    kind="quiet"
                    className="dd-sum-line"
                    onClick={() => (setTextOpen(false), l.group === "airq" ? onPickAirq() : onPickItem(ITEM_GROUPS.find((g) => g.id === l.group)!.items[l.label === "風" ? 1 : 0] as MetricId))}
                    aria-labelledby={`${sumId}-${l.label}`}
                  >
                    {/* 項目名は欄の左上、矢印は右上、本文はその下に全幅で（11/30：横に並べると本文が狭く、日付や単位が途中で折れる）。 */}
                    <span className="dd-sum-label">{l.label}</span>
                    <Glyph name="next" />
                    <span className="dd-sum-body">
                      {l.label === "雨" && date === today ? (
                        <span className="dd-sum-more">
                          <RadarSay station={station} />
                          <span className="dd-sum-kv dd-sum-src">
                            <span className="dd-sum-k">時間ごとの予報</span>
                            <span className="dd-sum-v">
                              <SummaryText line={l} />
                            </span>
                          </span>
                        </span>
                      ) : (
                        <span className="dd-sum-text">
                          <SummaryText line={l} />
                        </span>
                      )}
                      {kvGroups(rowMore(l.label))}
                    </span>
                  </Button>
                  {l.label === "雨" && date === today && <RadarChip station={station} onOpen={() => setRainOpen(true)} />}
                  {headline && changeRow === l.label && (
                    <Button
                      kind="quiet"
                      className={`dd-change ${headline.kind}`}
                      onClick={() => {
                        // その発表を選んで開く（変わる前と後を、上の枠・グラフ・一覧で見比べられるように、2026-11-24）。
                        pickIssue(station, date, headline.key);
                        setTextOpen(false);
                        setTab("issue");
                      }}
                    >
                      <span>
                        {headline.when}
                        <b>{headline.what}</b>
                      </span>
                      <small>{headline.detail}</small>
                      <Glyph name="next" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
            </ModalSheet>
          )}
          {rainOpen && <RainNowBoard station={station} onClose={() => setRainOpen(false)} />}
          {lookOpen && lookback && (
            <Suspense fallback={null}>
              <LookbackSheet article={lookback} dateLabel={dateLabel(date)} onClose={() => setLookOpen(false)} />
            </Suspense>
          )}
          </>
        ) : tab === "stats" ? (
          // 統計（12/1 渡辺さん）：気温の立ち位置（直近1週間・1か月・3か月の中でどこか）。
          <StatsFace store={store} station={station} date={date} today={today} />
        ) : (
          <div className="dd-sec dd-issue">
            <h4 className="dd-sub">この日の発表と実績</h4>
            <ForecastHistoryPanel store={store} station={station} date={date} chart={(issued) => <WxChart date={date} today={today} issued={issued} />} />
          </div>
        )}
      </section>
    );

  // 空気（帯の後ろ、11/25「項目を分けませんか」→「いっそのこと統合」）：PM2.5・黄砂・視程を1つの画面に（AirQualityCard）。
  if (group === "airq")
    return (
      <section className="day-detail" aria-label="1日の空気" data-group={group}>
        <div className="dd-sec">
          <AirQualityCard station={station} date={date} today={today} hours={rows} latest={latest} />
        </div>
      </section>
    );

  return (
    <section className="day-detail" aria-label="1日の詳しい様子" data-group={group}>
      {/* いまの値：その仲間の項目だけ（今日、2026-11-24 渡辺さん「今の気温や湿度は個別の項目別として切り出す」）。 */}
      {latest && <NowCard latest={latest} group={group} />}

      {group === "rainwind" && date === today && (
        <div className="dd-sec">
          <RainNowCard station={station} onOpen={() => setRainOpen(true)} />
        </div>
      )}
      {rainOpen && <RainNowBoard station={station} onClose={() => setRainOpen(false)} />}

      <div className="dd-sec dd-flow">
        {group === "sky" && <SunLine station={station} date={date} />}
        <HourFace store={store} station={station} target={date} compareDate={null} metric={metric} today={today} height={200} summary={false} onToggleSun={onToggleSun} />
        {windNote && <p className="dd-note">{windNote}</p>}
        {date === today && (group === "temp" || group === "rainwind") && <TodaySplit rows={rows} station={station} group={group} nextMin={nextMin} nowTemp={typeof latest?.temp === "number" ? latest.temp : null} hourNow={jstHour()} />}
        {(group === "temp" || group === "rainwind") && <Parts store={store} station={station} date={date} today={today} show={group === "temp" ? "temp" : "prob"} />}
        {group === "temp" && <FeelLine rows={rows} station={station} onOpen={onOpenFeel} />}
        {group === "temp" && tempCompare().length > 0 && (
          <div className="dd-cmp" aria-label="最高気温の比べ">
            {kvGroups(tempCompare())}
          </div>
        )}
      </div>

      {/* 雨の量の予報と実績は、まとめの「発表と実績」に（11/29 渡辺さん：時点は 1 つに固定しない、発表を選んで比べる）。ここからは行き方だけ。 */}
      {group === "rainwind" && date <= today && (
        <div className="dd-sec dd-links">
          <Chip
            size="sm"
            onClick={() => {
              setTab("issue");
              onPickSummary();
            }}
          >
            雨の量の予報と実績を見る（発表と実績）
          </Chip>
        </div>
      )}

      {/* 根拠と記録は、その項目に関係するものだけ（2026-11-24）：気温は自分の記録（肌感）、雨・風は降水確率と風の予報の移り変わり。
          天気・最高・最低の移り変わりと天気図はまとめに。空・光・大気は気象庁の予報に無い項目なので置かない。 */}
      {group === "rainwind" && (
        <div className="dd-sec dd-basis-sec">
          <Fold open={basisOpen} onToggle={() => setBasisOpen(!basisOpen)} openLabel="根拠と記録（降水確率と風の予報の移り変わり）" closeLabel="根拠と記録を閉じる">
            <RainWindHistory station={station} date={date} />
          </Fold>
        </div>
      )}
      {group === "temp" && (
        <div className="dd-sec dd-basis-sec">
          <Fold open={basisOpen} onToggle={() => setBasisOpen(!basisOpen)} openLabel="根拠と記録（自分の記録）" closeLabel="根拠と記録を閉じる">
            <MyReports station={station} date={date} />
          </Fold>
        </div>
      )}
    </section>
  );
}

/** 日の出・日の入り・昼の長さ：画面はどこも計算の値（src/data/sun.ts shownSun、2026-11-19）。 */
function SunLine({ station, date }: { station: string; date: string }) {
  const s = useMemo(() => shownSun(date, station), [date, station]);
  const len = shownDayLength(s);
  return (
    <p className="dd-sun">
      <span>
        日の出 <b>{shownClock(s.rise)}</b>
      </span>
      <span>
        日の入り <b>{shownClock(s.set)}</b>
      </span>
      <span>
        昼の長さ <b>{`${Math.floor(len / 60)}時間${len % 60}分`}</b>
      </span>
    </p>
  );
}

/**
 * 一日を覆う8つの時間帯（太陽基準、shared/timeBands.ts・docs/time-bands.md）：それぞれの天気と平均気温、押すとその1時間ごと。
 * 1時間の値は hoursOf（n:00 で入れ、始まりちょうどは含めず終わりちょうどは含める。8つで 1〜24時がちょうど1回ずつ）。
 */
function Parts({ store, station, date, today, show }: { store: WeatherStore | null; station: string; date: string; today: string; show: "temp" | "prob" }) {
  const feel = useContext(FeelContext);
  const [open, setOpen] = useState<number | null>(null);
  const hours = store?.getHours(station, date);
  const rows = hours?.state === "ready" ? hours.rows : [];
  const parts = useMemo(() => SUN_DAY.bands(date, station), [date, station]);
  const e = useMemo(() => dayEdges(date, station), [date, station]);
  // A new day closes the hours that were open (they were the other day's).
  const [shownFor, setShownFor] = useState(date);
  if (shownFor !== date) {
    setShownFor(date);
    setOpen(null);
  }
  if (!rows.length) {
    const missing = missingOf(hoursStateOf(store, station, date), "hours", date > today);
    return <p className="dd-hint">{missing ? <SaidText said={missingSaid(missing)} /> : <SaidText said={HOURS_WAIT} />}</p>;
  }
  const temp = hourSeries(rows, "temp", feel, station);
  const prob = hourSeries(rows, "probability", feel, station);
  const rain = hourSeries(rows, "rain", feel, station);
  const wind = hourSeries(rows, "wind", feel, station);
  const feels = hourSeries(rows, "feel", feel, station);
  const at = (series: typeof temp, n: number) => series[n - 1]?.v ?? null;
  const mean = (ns: number[], s: typeof temp) => {
    const v = ns.map((n) => at(s, n)).filter((x): x is number => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const peak = (ns: number[], s: typeof temp) => {
    const v = ns.map((n) => at(s, n)).filter((x): x is number => x != null);
    return v.length ? Math.max(...v) : null;
  };
  const anyProb = prob.some((p) => p.v != null);
  return (
    <div className="dd-parts-wrap">
      <div className="dd-parts" role="group" aria-label="時間帯（押すと1時間ごと）">
        {parts.map((p, i) => {
          const ns = hoursOf(p);
          const wx = hoursWeather(rows, ns, station, 1);
          const mid = (p.from + p.to) / 2;
          const t = mean(ns, temp);
          const pr = peak(ns, prob);
          return (
            <button key={p.id} className={open === i ? "dd-part on" : "dd-part"} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
              <small>{p.label.replace("（", "\u200b（")}</small>
              <span className={wxMarkClass(wx).trim() || undefined}>{wx.text ? <WeatherIcon wx={wx.wx} size={20} night={mid < e.rise || mid > e.set} /> : "—"}</span>
              {show === "temp" ? <b className="tone-temp">{t == null ? "—" : `${formatNumber(t, 0)}°`}</b> : <b className="tone-rain">{pr == null ? "—" : `${Math.round(pr)}%`}</b>}
            </button>
          );
        })}
      </div>
      {open != null && (
        <div className="dd-hours">
          <div className="dd-hours-head">
            <b>
              {parts[open].label}（{clockOf(parts[open].from)}〜{clockOf(parts[open].to)}）
            </b>
            <button className="chip sm" onClick={() => setOpen(null)}>
              閉じる
            </button>
          </div>
          <table>
            <thead>
              <tr>
                <th />
                <th />
                <th>℃</th>
                <th>mm</th>
                {anyProb && <th>%</th>}
                <th>m/s</th>
                <th>肌感</th>
              </tr>
            </thead>
            <tbody>
              {hoursOf(parts[open]).map((n) => {
                const wx = hoursWeather(rows, [n], station, 1);
                const f = at(feels, n);
                const level = f == null ? null : levelOf(f, feel);
                return (
                  <tr key={n}>
                    <td className="dd-h">{n}時</td>
                    <td>{wx.text ? <span className={wxMarkClass(wx).trim() || undefined}><WeatherIcon wx={wx.wx} size={18} night={n * 60 < e.rise || n * 60 > e.set} /></span> : "—"}</td>
                    <td className="tone-temp">{formatValue(at(temp, n), "℃")}</td>
                    <td className="tone-rain">{formatValue(at(rain, n), "mm")}</td>
                    {anyProb && <td className="tone-rain">{at(prob, n) == null ? "—" : `${at(prob, n)}%`}</td>}
                    <td className="tone-wind">{formatValue(at(wind, n), "m/s")}</td>
                    <td className="dd-feel">
                      {level == null ? (
                        "—"
                      ) : (
                        <>
                          <i style={{ background: levelColor(level, feel.scale) }} />
                          {levelName(level, feel.scale)}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <small className="dd-hint">時間帯の区切りは太陽の高さで決まります（{feel.sun ? "肌感は日なた" : "肌感は日かげ"}）。</small>
        </div>
      )}
    </div>
  );
}

/** 肌感 first among the values: the app's own subject. The day's daytime feel, as the table's bar reads it. */
function FeelLine({ rows, station, onOpen }: { rows: ReturnType<WeatherStore["getHours"]>["rows"] | null; station: string; onOpen: () => void }) {
  const feel = useContext(FeelContext);
  const temp = METRICS.find((m) => m.id === "temp")!;
  const s = temp.series.find((x) => x.key === "feel");
  const v = s && rows?.length ? s.value(null, rows, feel, station) : null;
  const level = v == null ? null : levelOf(v, feel);
  return (
    <button className="dd-feel-line" onClick={onOpen} aria-label={`肌感（${feel.sun ? "日なた" : "日かげ"}・日中）${level == null ? "—" : levelName(level, feel.scale)}。押すと肌感マップ`}>
      <small>
        肌感<span className="dd-feel-when">{feel.sun ? "日なた・日中" : "日かげ・日中"}</span>
      </small>
      {level == null ? (
        <b>—</b>
      ) : (
        <b>
          <i className="dd-swatch" style={{ background: levelColor(level, feel.scale) }} />
          {levelName(level, feel.scale)}
        </b>
      )}
      <span className="dd-feel-go">
        肌感マップ
        <Glyph name="next" />
      </span>
    </button>
  );
}

/** The person's own reports of the day (kept on this device and synced when logged in). */
function MyReports({ station, date }: { station: string; date: string }) {
  const all = useReports();
  const jst = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString();
  const mine = (all ?? []).filter((r) => r.station === station && jst(r.at).slice(0, 10) === date).sort((a, b) => (a.at < b.at ? -1 : 1));
  return (
    <p className="dd-basis">
      <span>自分の記録</span>
      {all == null
        ? "…"
        : mine.length === 0
          ? "なし"
          : mine
              .map((r) => {
                const t = jst(r.at).slice(11, 16);
                const s = SENSATIONS.find((x) => x.value === r.sensation)?.label ?? "";
                const ex = r.exposure ? EXPOSURES.find((x) => x.id === r.exposure)?.label : null;
                return `${t}「${s}」${ex ? ex : ""}`;
              })
              .join("・")}
    </p>
  );
}

