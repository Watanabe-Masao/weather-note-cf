// 1日モード③「この日の予報の移り変わり」(#250, 要件 R6)：その日を、7日前〜当日の発表がどう予報していたか。
// 形は見本（research/forecast-history/sample）で 2026-11-17 に実機で決めた基本形（R6-10〜13）：
//   上：選んだ発表（左）と実績（右）、その下に時間帯の表（予報と実績）
//   グラフ：発表ごとの列に降水確率のマスと気温の階段（降水確率の欄をタップで 1マス／6時間ごと）
//   一覧：発表した日ごとにまとめ、行の右に前の同じ種類の発表からの変化
// データは /api/forecast-history（D1 の行のまま）、何を出すかは shared/forecastHistoryModel.ts。
// 実績はアプリが読んでいる気象庁の値（日の表・1時間ごとの表）。

import { observedExtremes } from "../../../shared/claims/observedSoFar";
import { hoursStateOf } from "../../data/dayStates";
import { lazy, type ReactNode, Suspense, useEffect, useMemo, useState } from "react";
import { addDays } from "../../../shared/dates";
import { ForecastHistory as Model, hourOf, issueLabel, leadLabel, oneSource, type Slot } from "../../../shared/forecastHistoryModel";
import { type ActualRange, actualRange, forecastFact } from "../../../shared/forecastCompare";
import { type ActualValue, type IssueInput, issueInsights, type IssueSlot, pick } from "../../../shared/insights";
import { InsightList } from "../InsightList";
import type { WeatherStore } from "../../data/store";
import { Chip } from "../kit";
import { DayWeatherIcon } from "../WeatherIcon";
import { actualOf, rangedTemps } from "./actual";
import { DayRows } from "./DayRows";
import { SplitHeader } from "./SplitHeader";
import { StepChart } from "./StepChart";
import { Sources } from "./Sources";
import { IssueWeekSheet } from "./IssueWeek";
import { pickIssue, usePickedIssue } from "../../data/forecastPick";
import { useForecastHistory } from "../../data/historyCache";
import { comparablePairs, dayChanges, shownChanges } from "../../../shared/forecastChanges";
import { ChangeList } from "./ChangeList";
import { IssueTable } from "./IssueTable";
import { FactCard } from "../figures/FactCard";
import { DATA } from "../../design/tokens";
import { FIGURE } from "../../design/figure";
import { PointPicker } from "./PointPicker";
import { corrected, latestAt, pointLabel, pointOn } from "../../../shared/forecastPoint";
import { RainAsOfCard } from "../RainAsOfCard";
import { rainReceivedAt, useRainAsOf } from "../../data/rainAsOf";
import { LookbackEntry } from "../lookback/LookbackEntry";
import { dateLabel } from "../../design/format";
import "./forecastHistory.css";

/** ふだんの動きの札は、あとから読む（日数の表と言葉の分。最初に読む JS の上限）。読めないときは、この札だけ出さない。 */
const MoveUsual = lazy(() => import("./MoveUsual").then((m) => ({ default: m.MoveUsual }), () => ({ default: () => null })));
const PopMeans = lazy(() => import("./PopMeans").then((m) => ({ default: m.PopMeans }), () => ({ default: () => null })));

/** 今の日本時間（発表の時刻と同じ書き方、"2026-11-17T23:40:00+09:00"）。 */
const jstNow = () => `${new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 19)}+09:00`;

/** 時点が対象日の中なら、その時刻（切り上げ。17:30 なら 18）。前の日までなら 0：雨の量（参考）は、時点より後の時間だけ比べる。 */
export const fromHourOf = (day: string, iso: string) => (iso.slice(0, 10) === day ? Math.min(24, Math.ceil(Number(iso.slice(11, 13)) + Number(iso.slice(14, 16)) / 60)) : 0);

/** 発表の値（数字だけ）を、結論の文の材料に（shared/insights/issue.ts）。 */
const valueOf = (v: { s: string; v?: number | string } | null | undefined) => (v && v.s === "value" && Number.isFinite(Number(v.v)) ? Number(v.v) : null);
const issueSlot = (s: Slot): IssueSlot => ({ word: `${leadLabel(s.lead)}${hourOf(s.at)}時`, kind: s.kind, max: valueOf(s.values?.max), min: valueOf(s.values?.min) });

const hm = (ms: number) => new Date(ms + 9 * 3_600_000).toISOString().slice(11, 16);

/**
 * `chart`：選んでいる発表の時刻（発表が無い日は null）を受けて、天気図を描く（グラフの下、一覧の上。WxChart と連動）。
 */
export function ForecastHistoryPanel({ store, station, date, chart }: { store: WeatherStore | null; station: string; date: string; chart?: (issued: string | null) => ReactNode }) {
  // 今日と先の日は、開いたとき・アプリに戻ったときに、10分たっていれば取り直す（2026-11-24）。
  const h = useForecastHistory(station, date);
  type Res = { r: NonNullable<typeof h.r> } | { error: true };
  const res: Res | null = h.r ? { r: h.r } : h.failed ? { error: true } : null;
  // いつ取れた分か：取り直し中・取り直せなかったときも、最後に取れた分を出したまま時刻を添える。
  const checked = h.at == null ? null : h.loading ? `${hm(h.at)} の分・確かめています…` : h.failed ? `${hm(h.at)} の分（取り直せませんでした）` : `${hm(h.at)} に確認`;

  // 選んだ回は時間帯のグラフと共有（src/data/forecastPick.ts）：ここで押した回の3時間ごとの気温がグラフに出る。
  const picked = usePickedIssue(station, date);
  const setSel = (k: string | null) => pickIssue(station, date, k);
  const [scrub, setScrub] = useState<string | null>(null);
  const [pop, setPop] = useState<"detail" | "simple">("simple");
  const [onlyChanged, setOnlyChanged] = useState(false);
  // 行を押すと、その発表の週間天気予報（11/19）
  const [weekKey, setWeekKey] = useState<string | null>(null);

  // 回は「今」までの分を並べる（最後に記録のある発表まで、ではない）：記録の無い回も「記録なし」として出す（R5-1）。
  const all = useMemo(() => (res && "r" in res && res.r.supported ? new Model(res.r).slots(date, jstNow()) : []), [res, date]);
  const slots = useMemo(() => oneSource(all), [all]);
  // この日の予報の変化（2026-11-24）：同じ種類の発表どうしで、雨の有無・降水確率・最高と最低（shared/forecastChanges.ts）。
  const changes = useMemo(() => shownChanges(all), [all]);
  const pairs = useMemo(() => comparablePairs(all), [all]);
  // 時点に印（2026-11-24）：選んだ時刻までのいちばん新しい発表を選び（上の枠・グラフ・天気図もその発表に）、後の発表は薄く。
  // 日を移っても「前日 14時」は「前日 14時」のまま（選んだ日も覚え、その日の時点に直す。前は時刻だけを持ち越し、次の日で「2日前 14時」になった）。
  const [pointPick, setPointPick] = useState<{ iso: string; day: string } | null>(null);
  const point = pointPick && pointOn(pointPick.iso, pointPick.day, date);
  const pointLatest = useMemo(() => (point ? latestAt(slots, point) : null), [point, slots]);
  // 時点を選んでいる間の発表は、いつも時点から決める（選んだときに 1 度だけ決めると、日を移ったとき・あとから発表が届いたときに、
  // 印と上の枠・天気図・雨の量が別の発表になった。12/28 外部レビュー F03）。時間帯のグラフにも同じ発表を渡す。
  const sel = point ? (pointLatest?.key ?? null) : picked;
  const pointKey = pointLatest?.key ?? null;
  useEffect(() => {
    if (pointKey) pickIssue(station, date, pointKey);
  }, [station, date, pointKey]);
  const onPoint = (iso: string | null) => setPointPick(iso ? { iso, day: date } : null);
  // 時点を選んでいる間に、ほかの発表を選んだら時点の印を外す（印と上の枠が食い違わないように、2026-11-24）。
  const pickByHand = (k: string | null) => {
    if (point && k !== pointLatest?.key) setPointPick(null);
    setSel(k);
  };
  // 時点を選んで、その時刻までの発表が無いとき：上の枠・グラフ・天気図に別の発表を出したままにしない。
  const pointEmpty = !!point && !pointLatest;
  // 雨の量の予報を、その時点までに受け取った時刻（時点の見出しに、気温・天気の発表と分けて出す。雨の量のカードと同じ問い合わせ）。
  const rainAtPoint = rainReceivedAt(useRainAsOf(station, date, point).r);

  // 実績：その日と前の日（朝 0〜9時の最低の 0時の値）。
  const dayView = store?.getDay(station, date);
  const dayRow = dayView?.state === "ready" ? (dayView.row ?? null) : null;
  const hours = store?.getHours(station, date);
  const prevHours = store?.getHours(station, addDays(date, -1));
  const a = actualOf(dayRow, hours?.state === "ready" ? hours.rows : null);
  const aPrev = actualOf(null, prevHours?.state === "ready" ? prevHours.rows : null);

  const alone = (note: string) => (
    <>
      <p className="fh-note">{note}</p>
      {chart?.(null)}
    </>
  );
  if (!res) return alone("予報の移り変わりを読み込み中…");
  if ("error" in res) return alone("予報の移り変わりを読み込めませんでした。時間をおいて開き直してください。");
  if (!res.r.supported) return alone("この地点の予報の移り変わりは、まだありません（今は高知だけ）。");
  if (!slots.some((s) => s.state === "ok")) return alone("この日を予報した発表の記録はありません。");

  // 上に出す発表：なぞっている間は指の下、離したら選んだ発表。何も選んでいなければいちばん新しい発表。
  const latest = [...slots].reverse().find((z) => z.state === "ok" && z.values)?.key ?? null;
  const focusKey = pointEmpty ? null : (scrub ?? sel ?? latest);
  const focusSlot = slots.find((s) => s.key === focusKey) ?? null;
  // 雨の量（参考）の時点：選んだ発表（なぞっている間の発表ではなく、離して選んだ発表）。時点を選んでいれば、その時刻。
  const rainSlot = pointEmpty ? null : (slots.find((s) => s.key === (sel ?? latest) && s.state === "ok") ?? null);
  const onScrub = (k: string | null, phase: "move" | "end") => {
    if (phase === "move") return setScrub(k);
    setScrub(null);
    if (k) pickByHand(k);
  };

  // 結論の文（11/30、提案書 14.3）：選んでいる発表（なぞっている間の発表ではなく、離して選んだ発表）と実績。
  // 予報と比べる実績（12/20 段階 3）：週間は日の値、府県の時間帯は毎正時の値と日の値ではさんだ幅（shared/forecastCompare.ts）。
  const hourRows = hours?.state === "ready" ? hours.rows : null;
  const rangeOf = (s: Slot, f: "max" | "min") => actualRange(forecastFact(s, f, { day: date, station }), dayRow, hourRows);
  const valueOf = (r: ActualRange): ActualValue | null => (r.state === "exact" ? r.v : r.state === "bounded" ? { lo: r.lo, hi: r.hi } : null);
  const today = jstNow().slice(0, 10);
  const when: IssueInput["when"] = date < today ? "past" : date === today ? "today" : "ahead";
  // 今日ここまでの最高は、日の行・札と同じ所から（shared/claims/observedSoFar.ts）。
  const seen = when === "today" && hourRows ? observedExtremes(hourRows, store?.getLatest(station) ?? null) : null;
  const all2 = dayChanges(all);
  const say = pick(
    issueInsights({
      when,
      slots: slots.filter((s) => s.state === "ok" && s.values).map(issueSlot),
      focus: rainSlot ? issueSlot(rainSlot) : null,
      actual: when === "past" && rainSlot ? { max: valueOf(rangeOf(rainSlot, "max")), min: valueOf(rangeOf(rainSlot, "min")) } : null,
      actualMaxOf: when === "past" ? { VPFD51: rangedTemps("VPFD51", a, aPrev).max, VPFW50: a?.max ?? null } : {},
      soFar: seen?.max && seen.upTo != null ? { upTo: seen.upTo, max: seen.max.v, ...(seen.max.at && seen.upToAt ? { at: seen.upToAt } : {}) } : null,
      changes: { temp: all2.filter((c) => /^(max|min)/.test(c.kind)).length, rain: all2.filter((c) => /^(rain|pop)/.test(c.kind)).length, pairs },
    }),
    "issue",
  );

  return (
    <div className="fh">
      <InsightList picked={say} today={when === "today"} className="fh-say" label="発表と実績のまとめ" compact />
      {/* きのうの振り返り（12/26 渡辺さん「上に置く」）：記事がある過ぎた日だけ。無い日は何も出さない。 */}
      <LookbackEntry station={station} date={date} dateLabel={dateLabel(date)} />
      {/* 主役の図（12/19）：予報が実績へ近づく線。伝えることだけを描き、発表を選ぶ・細かい値は下の階段のグラフに。 */}
      <FactCard
        wide
        tone={DATA.hot}
        label="予報はどう変わったか"
        answer={null}
        figure={
          <IssueTable
            slots={slots}
            day={date}
            station={station}
            actual={when === "past" && a ? (fact) => actualRange(fact, dayRow, hourRows) : undefined}
            rain={when === "past" && dayRow && dayRow.type !== "forecast" && typeof dayRow.rain === "number" ? dayRow.rain : null}
            icon={dayRow && dayRow.type !== "forecast" ? <DayWeatherIcon row={dayRow} station={station} size={FIGURE.issueTable.icon} /> : null}
            label="予報を出した日ごとの天気・最高・最低・降水確率"
          />
        }
        basis="列＝予報を出した日。数に触れると発表元"
        note="▲▼＝前の日から"
      />
      {/* ふだんの動き（12/25 渡辺さん「案A」）：先の日だけ。選んだ発表でなく、いちばん新しい発表の分。 */}
      {when === "ahead" && <Suspense fallback={null}><MoveUsual slot={slots.find((s) => s.key === latest) ?? null} day={date} station={station} /></Suspense>}
      {/* 降水確率の読み方（12/31 渡辺さん「見本の形で出す」）：先の日だけ。いちばん新しい発表が週間予報のとき、その確率で、これまで実際に降った割合。 */}
      {when === "ahead" && <Suspense fallback={null}><PopMeans slot={slots.find((s) => s.key === latest) ?? null} day={date} station={station} /></Suspense>}
      <ChangeList changes={changes} pairs={pairs} onPick={pickByHand} />
      <PointPicker day={date} point={point} latest={pointLatest} onPoint={onPoint} rainAt={rainAtPoint} />
      {pointEmpty && <p className="fh-note">この時点の発表を確かめられません（保存している記録に、この時刻までの発表がない）。</p>}
      {focusSlot && (
        <SplitHeader s={focusSlot} slots={slots} day={date} a={a} aPrev={aPrev} ranges={when === "past" ? { max: rangeOf(focusSlot, "max"), min: rangeOf(focusSlot, "min") } : null} station={station} hoursState={hoursStateOf(store, station, date)} when={when} dayIcon={dayRow && dayRow.type !== "forecast" ? <DayWeatherIcon row={dayRow} station={station} size={FIGURE.issueTable.icon} compound /> : null} />
      )}
      {point && pointLatest && corrected(pointLatest) && focusSlot?.key === pointLatest.key && (
        <p className="fh-note">この発表には訂正があり、上は今の版の値です。訂正がいつ出たかは記録に無いので、この時点で見えていた値かは言い切れません。</p>
      )}
      {/* 雨の量（参考、11/29）：選んだ発表・時点までに受け取った Open-Meteo の雨の量と、実績。気象庁の発表に無い値なので、
          発表と実績の表のあとに「参考」として添える。今日と過ぎた日だけ（先の日は実績が無い）。なぞっている間は変えない。 */}
      {date <= today && rainSlot && (
        <RainAsOfCard
          station={station}
          date={date}
          today={today}
          rows={hours?.state === "ready" ? hours.rows : null}
          kind={hours?.state === "ready" ? hours.kind : null}
          cutoff={point ?? rainSlot.at}
          when={point ? pointLabel(date, point) : `${issueLabel(rainSlot.at)}の発表の時点`}
          fromHour={fromHourOf(date, point ?? rainSlot.at)}
        />
      )}
      <StepChart
        slots={slots}
        day={date}
        focus={focusKey}
        onScrub={onScrub}
        onSelect={pickByHand}
        pop={pop}
        hint
        onTogglePop={() => setPop((v) => (v === "simple" ? "detail" : "simple"))}
      />
      {/* なぞっている間は変えず、離して選んだ発表で（絵の読み込みを指の速さで走らせない）。 */}
      {chart?.(pointEmpty ? null : ((k) => (k && k.state === "ok" ? k.at : null))(slots.find((s) => s.key === (sel ?? latest)) ?? null))}
      {/* 絞り込みは一覧の見出しの右に小さく（2026-11-18：全幅の切り替えをやめて短く） */}
      <div className="fh-rows-head">
        <span>
          発表の一覧{checked && <small className="fh-checked">{checked}</small>}
        </span>
        <Chip size="sm" on={onlyChanged} onClick={() => setOnlyChanged(!onlyChanged)}>
          変わった発表だけ
        </Chip>
      </div>
      <DayRows slots={slots} all={all} day={date} selected={focusKey} onSelect={pickByHand} onOpen={setWeekKey} onlyChanged={onlyChanged} point={point ? { until: point, key: pointLatest?.key ?? null } : null} />
      {(() => {
        const w = slots.find((s) => s.key === weekKey);
        return w?.shown ? <IssueWeekSheet station={station} issue={w.shown} day={date} onClose={() => setWeekKey(null)} /> : null;
      })()}
      <Sources slot={focusSlot} station={station} day={date} office={res.r.supported ? res.r.places.office : null} />
    </div>
  );
}
