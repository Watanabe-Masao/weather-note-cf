// 月の振り返り: a month beside the same days a year before (前年同曜日, 52 weeks back), from the records
// only. One place at the top chooses what is read — the time bands and the days (weekdays, or the
// calendar pulled open) — and every page follows it: まとめ (the numbers and the report), 日ごと (one
// item a day, read by the finger), 曜日 (the weekdays side by side) and 肌感 (the bands over the month).
// Opened from the calendar's month (CalendarModal). See docs/design-system.md「月の振り返り」.

import { useEffect, useMemo, useState } from "react";
import { SUN_BANDS, sunBandsText, type SunBandId } from "../../shared/timeBands";
import type { WeatherStore } from "../data/store";
import { Priority } from "../data/plan";
import { DATA } from "../design/tokens";
import { Chip, GraphReadout, type ReadoutRow, SectionHead, Segmented } from "./kit";
import { ModalSheet } from "./ModalSheet";
import { MonthOutlook } from "./MonthOutlook";
import { ReviewTrial } from "./ReviewTrial";
import { GapNote, InsufficientNote } from "./GapNote";
import { tap } from "../claimTap";
import { stationLatLon } from "../../shared/sunTimes";
import { typhoonDaysAt, type TyphoonDay } from "../../shared/typhoon";
import { useTyphoonRecord } from "../data/typhoon";
import { sameWeekdayBack } from "../../shared/prevYear";
import { countName, countNote } from "../monthCountWords";
import { bandDayOf } from "../bandRow";
import { standoutText, standoutsOf } from "../monthReport";
import { reviewWireOf } from "../monthWire";
import { claimKeyText } from "../../shared/claims/period";
import { periodRainOf } from "../../shared/claims/periodRain";
import { rainInputOf, withRain } from "../periodRainInput";
import { planFor } from "../../shared/claims/plan";
import { label, leanWords, monthDays, type MonthStats, overTag, pairsOf, shownOf, soFar, type StatKey, statsOf, TILE_DIGITS } from "../monthStats";
import { recentDays, recentLeanOf, recentScope, recentStats, recentWire } from "../monthRecent";
import { OverNote, pairCell, PairNote, Tile } from "./month/MonthTile";
import { MONTH_METRICS, MonthLegend, type MonthMetricId, MonthRange, MonthSeries, sunRow } from "./month/MonthGraph";
import { MonthCalendar, WEEK } from "./month/MonthCalendar";
import { RecentNote, RecentScopeNote } from "./month/RecentNote";
import { MonthReport } from "./month/MonthReport";
import { DayCard } from "./month/MonthDayCard";
import { WeekDetail } from "./month/WeekDetail";
import { FeelMonth } from "./month/FeelMonth";

export function MonthReview({ store, station, month, today, onClose }: { store: WeatherStore | null; station: string; month: string; today: string; onClose: () => void }) {
  // 終わった日だけ（P5-0）。今月を見ているときは、今日を入れていないことを上で 1 行言う。
  const days = monthDays(month, today);
  const thisMonth = month === today.slice(0, 7);
  // 前年同曜日 everywhere (2026-11-16): each day against the day 52 weeks before, so a Saturday
  // always meets a Saturday — the month, the chosen days, the graphs and the day's card alike.
  const daysB = days.map((d) => sameWeekdayBack(d));
  useEffect(() => {
    store?.prefetch(station, [...days, ...daysB], "month", Priority.Visible);
    store?.wantHours(station, [...days, ...daysB], Priority.Visible, "month");
    // ここ5年（ui-11）：5年前までの同じ日々。見ている月の後で取りに行く。
    store?.prefetch(station, recentDays(days), "recent", Priority.Ahead);
    return () => {
      store?.wantHours(station, [], Priority.Visible, "month");
      store?.prefetch(station, [], "recent");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, station, month]);
  // 時間帯で絞る: null = all bands (the day as recorded).
  const [parts, setParts] = useState<ReadonlySet<SunBandId> | null>(null);
  const toggle = (id: SunBandId) => {
    const next = new Set<SunBandId>(parts ?? SUN_BANDS.map((p) => p.id));
    if (parts == null) {
      next.clear();
      next.add(id);
    } else if (!next.delete(id)) next.add(id);
    setParts(next.size === 0 || next.size === SUN_BANDS.length ? null : next);
  };
  const partsLabel = parts == null ? "1日" : sunBandsText(parts);
  // 日を選ぶ: the numbers (the line, the tiles, the table, the report) over the chosen days only,
  // against their 前年同曜日; the pictures (graph, calendar, weekdays, 肌感) keep the whole month and
  // frame the chosen days. Empty = the whole month.
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const sel = picked.size ? days.filter((d) => picked.has(d)) : days;
  // Chosen days are set against the same weekday a year before (前年同曜日: 364 days back, the app's
  // pairing), so 土日 meets 土日; the whole month against the same month.
  const selB = sel.map((d) => sameWeekdayBack(d));
  const plan = planFor("sameWeekday", sel, parts); // 比べ方の計画（MK-01・05、K2-02・03）：組の差と雨の主張の鍵に同じ 1 つを渡す
  // 雨は、計画と計画の日ごとの入力から 1 回だけ（月・年の雨の入口 periodRainOf、実装計画 PR 3）。タイル・表・寄りの言葉・注記・AI に渡す数は、
  // どれもこの 1 つの答えを読む（集計と組の差は雨を数えずに作り、withRain で入れる）。0 日（毎月 1 日の当月）は作らず下の案内へ（K2-01）。
  const rain = sel.length ? periodRainOf({ place: station, grain: "month", plan }, rainInputOf(store, station, plan)) : null;
  // 前年との差は、両方の年に値のある日の組だけで（P5c-2、集計の契約 Q8）
  const { a, b, pr } = withRain(statsOf(store, station, sel, parts, "rain"), statsOf(store, station, selB, parts, "rain"), pairsOf(store, station, plan.a, plan.b, parts, "rain"), rain);
  const rainClaims = rain?.claims ?? null;
  const failedA = parts == null ? 0 : a.failed; // 1 日まるごとのときは GapNote が日ごとに言う
  const rainTile = rainClaims ? { a: rainClaims[0]!, diff: rainClaims[2]! } : undefined;
  // ここ5年（ui-11、12/1 Q21〜Q23）：1日まるごとのときだけ（時間帯で絞った値は、5年前までの時間別をそろえない）。
  // 選んだ日々と同じ月日の5年分。気象庁の平年は統計の面だけ（DS-12）。
  const rc = parts == null ? recentStats(store, station, sel, today) : null;
  const scope = recentScope(sel, rc, today);
  const full = picked.size ? statsOf(store, station, days, parts) : a;
  const fullB = picked.size ? statsOf(store, station, daysB, parts) : b;
  /** Choose or drop days: when every one of them is chosen already, they are dropped; else all chosen. */
  const pickDays = (ds: string[]) => {
    const next = new Set(picked);
    if (ds.every((d) => next.has(d))) ds.forEach((d) => next.delete(d));
    else ds.forEach((d) => next.add(d));
    setPicked(next);
  };
  const monthDates = { a: `’${month.slice(2, 4)}/${+month.slice(5)}`, b: "前年同曜日" };
  // 欠けのある値（P5c-1、案 A 12/9 渡辺さん）：下限は「少なくとも」、札のある平均は値に札。差はどちらかに印があれば「—」（そろえた日の差は P5c-2）。
  const avgShown = (s: MonthStats, k: StatKey) => `${shownOf(s, k, 1)}${overTag(s, k) ? "※" : ""}`;
  const rows: ReadoutRow[] = [
    { key: "temp", label: "平均気温", unit: "℃", color: DATA.mean, a: avgShown(a, "temp"), b: avgShown(b, "temp"), ...pairCell(pr.temp, "℃") },
    { key: "max", label: "最高の平均", unit: "℃", color: DATA.hot, a: avgShown(a, "max"), b: avgShown(b, "max"), ...pairCell(pr.max, "℃") },
    { key: "min", label: "最低の平均", unit: "℃", color: DATA.cold, a: avgShown(a, "min"), b: avgShown(b, "min"), ...pairCell(pr.min, "℃") },
    { key: "rain", label: "降水の合計", unit: "mm", color: DATA.rain, a: shownOf(a, "rain", 1), b: shownOf(b, "rain", 1), ...pairCell(pr.rain, "mm") },
    { key: "rainDays", label: countName("rainDays", parts != null), text: true, unit: "", a: shownOf(a, "rainDays", 0, "日"), b: shownOf(b, "rainDays", 0, "日"), ...pairCell(pr.rainDays, 0) },
    { key: "sun", label: "日照の合計", unit: "h", color: DATA.sun, a: shownOf(a, "sun", 1), b: shownOf(b, "sun", 1), ...pairCell(pr.sun, "h") },
    { key: "hot25", label: countName("hot25", parts != null), text: true, unit: "", a: shownOf(a, "hot25", 0, "日"), b: shownOf(b, "hot25", 0, "日"), ...pairCell(pr.hot25, 0) },
    { key: "hot30", label: countName("hot30", parts != null), text: true, unit: "", a: shownOf(a, "hot30", 0, "日"), b: shownOf(b, "hot30", 0, "日"), ...pairCell(pr.hot30, 0) },
  ];
  // 差・言葉・AI に使う値（印があれば null）。
  // The days that stood out（src/monthReport.ts、12/12 に移した）。
  const standouts = standoutsOf(a.observed, sel);
  const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
  // One line in words, no numbers (the numbers are in the tiles just under it): how the month leaned.
  const lean: string[] = [];
  // 寄りの言葉も組でそろえた値から（P5c-2）。
  lean.push(...leanWords(pr, "month"));
  // AI のふりかえりの試作に渡す数字（src/monthWire.ts、12/13 に移した：完了審査 U-01・Y9）。
  const reviewWire = reviewWireOf({ month, sel, a, b, pr, recent: rc ? recentWire(rc) : undefined, standouts, rainDiff: rainClaims?.[2] });
  const leanRecent = recentLeanOf(store, station, sel, today, rc);
  const [tab, setTab] = useState<"sum" | "days" | "trend" | "feel">("sum");
  const [calOpen, setCalOpen] = useState(false);
  // 台風の日 (shared/typhoon.ts): this month's and 前年同曜日's, from the best track's compact copy and,
  // after its last day, the telegrams kept (shared/typhoonRecent.ts).
  const record = useTyphoonRecord();
  const tracks = typeof record === "object" ? record.storms : null;
  const at = stationLatLon(station);
  // What can be said: nothing when the best track could not be read; the days no source reaches yet.
  const typhoonKnown = record === "loading" ? null : record === "none" ? { none: true, record: null } : { none: false, record };
  const [typhoons, typhoonsB] = useMemo(() => {
    const of = (ds: string[]) => (tracks && at && ds.length ? typhoonDaysAt(tracks, at.lat, at.lon, ds[0], ds[ds.length - 1]) : new Map<string, TyphoonDay>());
    return [of(days), of([...daysB].sort())];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the month and the station set the days
  }, [tracks, station, month, days.length]);
  // A vertical pull opens the calendar, a push folds it (the chips' row only opens: the open
  // calendar scrolls with the sheet, so it folds from the grip).
  // Followed on the window: the sheet's own drag may hold the pointer, so the lift is not always ours.
  const foldGesture = (openOnly: boolean) => ({
    onPointerDown: (e: React.PointerEvent) => {
      const from = e.clientY;
      const up = (u: PointerEvent) => {
        window.removeEventListener("pointerup", up, true);
        const dy = u.clientY - from;
        if (dy > 28) setCalOpen(true);
        else if (dy < -28 && !openOnly) setCalOpen(false);
      };
      window.addEventListener("pointerup", up, true);
    },
  });

  const [metric, setMetric] = useState<MonthMetricId>("temp");
  // The day the card reads: where the finger last was (at first the month's last day).
  const [focusPick, setFocusDay] = useState(days.length - 1);
  // 開いたまま日付が変わると、終わった日の数が変わる（1/1 に開くと 0 日で -1）。見ている日は今ある日の中に収める（12/15、K2-01 の試験で見つけた）。
  const focusDay = Math.min(Math.max(focusPick, 0), days.length - 1);
  const dowOf = (d: string) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;
  /** Exactly these days chosen (a quick button), or the whole month again when they already are. */
  const seriesA = metric === "daylight" ? days.map((d) => sunRow(d, station)) : full.rows;
  const seriesB = metric === "daylight" ? daysB.map((d) => sunRow(d, station)) : fullB.rows;
  // 月の 1 日：終わった日がまだ無い。数字もグラフも出さず、そう言うだけ（0 日・0 mm と言わない）。
  if (!days.length)
    return (
      <ModalSheet title={`${label(month)}の概要`} label={`${label(month)}の概要`} onClose={onClose} size="full" className="day-summary-sheet month-review">
        <p className="month-empty">{label(month)}は、まだ終わった日がありません。月の概要は終わった日だけで数えるので、明日から見られます。</p>
      </ModalSheet>
    );
    return (
      <ModalSheet title={`${label(month)}の概要`} label={`${label(month)}の概要`} onClose={onClose} size="full" className="day-summary-sheet month-review">
        {/* 上は どのページでも同じ（絞り込み・まとめの数字）、下をページに。
            絞り込みは1か所（2026-11-16）: 時間帯と日（曜日・カレンダー）をここだけで選ぶ。 */}
        <div className="month-filter">
          <div className="month-filter-row">
            <span className="month-filter-name">時間</span>
            <div className="chip-row" role="group" aria-label="時間帯で絞る">
              <Chip size="sm" on={parts == null} onClick={() => setParts(null)}>
                1日
              </Chip>
              {SUN_BANDS.map((p) => (
                <Chip key={p.id} size="sm" on={parts?.has(p.id) ?? false} onClick={() => toggle(p.id)}>
                  {p.label}
                </Chip>
              ))}
            </div>
          </div>
          {/* 日: the weekdays as chips; pull them down (or tap the grip) and they open into the month's
              calendar, whose head chooses the same way; push the grip up to fold it again. No 日付/閉じる buttons. */}
          <div className={`month-filter-row${calOpen ? " cal" : ""}`}>
            {!calOpen && <span className="month-filter-name">日</span>}
            <div className="month-filter-days-area" {...foldGesture(true)}>
              {!calOpen ? (
                <div className="chip-row month-filter-days" role="group" aria-label="日で絞る（下に引くとカレンダー）">
                  <Chip size="sm" on={picked.size === 0} onClick={() => setPicked(new Set())}>
                    全
                  </Chip>
                  {WEEK.map((name, w) => {
                    const ds = days.filter((d) => dowOf(d) === w);
                    return (
                      <Chip key={name} size="sm" on={ds.length > 0 && ds.every((d) => picked.has(d))} onClick={() => pickDays(ds)}>
                        <span className={w === 5 ? "tone-saturday" : w === 6 ? "tone-holiday" : ""}>{name}</span>
                      </Chip>
                    );
                  })}
                </div>
              ) : (
                <MonthCalendar store={store} station={station} days={days} rows={full.rows} picked={picked} onPick={pickDays} typhoons={typhoons} />
              )}
            </div>
          </div>
          <button className={`month-fold${calOpen ? " open" : ""}`} {...foldGesture(false)} onClick={() => setCalOpen(!calOpen)} aria-expanded={calOpen} aria-label={calOpen ? "カレンダーをたたむ" : "カレンダーを開く"}>
            <span className="grabber" />
          </button>
        </div>
        <div className="ds-lead month-head">
          {(lean.length > 0 || picked.size > 0 || parts != null) && (
            <p className="month-lean">
              {picked.size > 0 && (
              <button className="month-picked" onClick={() => setPicked(new Set())} aria-label="選んだ日を外す">
                選んだ {picked.size}日 ×
              </button>
            )}
            {parts != null && <small>{partsLabel}　</small>}
            {lean.length > 0 && (
              <>
                {thisMonth && picked.size === 0 ? soFar(days[days.length - 1]) : ""}
                {lean.join("、")}。<small>（前年同曜日と比べて）</small>
              </>
            )}
            </p>
          )}
          {leanRecent.length > 0 && <p className="month-lean-normal">ここ5年と比べると、{leanRecent.join("、")}。</p>}
          <div className="month-tiles">
            <Tile name="平均気温" a={a} b={b} k="temp" pair={pr.temp} unit="℃" digits={TILE_DIGITS.temp} color={DATA.mean} recent={rc?.temp} mark={!!scope} />
            <Tile name="雨" a={a} b={b} k="rain" pair={pr.rain} claims={rainTile && { a: tap("month.rainTile.a", store, rainTile.a), diff: tap("month.rainTile.diff", store, rainTile.diff) }} unit="mm" digits={TILE_DIGITS.rain} color={DATA.rain} note={shownOf(a, "rainDays", 0, "日")} recent={rc?.rain} mark={!!scope} />
            <Tile name="日照" a={a} b={b} k="sun" pair={pr.sun} unit="時間" digits={TILE_DIGITS.sun} color={DATA.sun} recent={rc?.sun} mark={!!scope} />
          </div>
          {parts == null && <GapNote s={a} days={sel} store={store} station={station} today={today} />}
          {thisMonth && (
            <p className="chart-key-note month-scope-note">
              {md(days[days.length - 1])} までの {days.length}日です。今日（{md(today)}）は途中なので入れていません。
            </p>
          )}
          <RecentScopeNote text={scope} />
          {rc && <RecentNote rc={rc} />}
          {/* 1 日まるごとの欠けは上の GapNote が日と理由で言う。時間帯で絞った値は時間ごとの記録からなので、今までの言い方のまま。 */}
          {parts != null && <InsufficientNote list={a.insufficient} />}
          {failedA + b.failed > 0 && <p className="chart-key-note">記録を取れなかった日があります（{[failedA ? `この月 ${failedA}日` : "", b.failed ? `前年同曜日 ${b.failed}日` : ""].filter(Boolean).join("・")}）。欠けとして数えています。</p>}
          {/* AI のふりかえりの試作（管理者だけ）：月まるごと・1日まるごとのときだけ（選んだ日・時間帯の数字は渡さない）。 */}
          {picked.size === 0 && parts == null && <ReviewTrial wire={tap("month.reviewTrial", store, reviewWire, rainClaims ? claimKeyText(rainClaims[2]!.key) : undefined)} />}
        </div>
        <div className="month-tabs">
          <Segmented
            label="概要のページ"
            value={tab}
            options={[
              { id: "sum", label: "まとめ" },
              { id: "days", label: "日ごと" },
              { id: "trend", label: "曜日" },
              { id: "feel", label: "肌感" },
            ]}
            onChange={setTab}
          />
        </div>
        {tab === "sum" && (
          <>
            {/* 今の月を見ているときだけ：先の話（気象庁の1か月予報）。終わった月のふりかえりには出さない。 */}
            {month === today.slice(0, 7) && <MonthOutlook station={station} />}
            <GraphReadout title={`${picked.size ? `${picked.size}日` : "月"}の値${parts == null ? "" : `（${partsLabel}）`}`} unit="" dates={picked.size ? { a: "", b: "前年同曜日" } : monthDates} rows={rows.filter((r) => !["temp", "rain", "sun"].includes(r.key))} />
            <OverNote a={a} b={b} keys={["max", "min"]} />
            <PairNote pairs={tap("month.pairNote", store, pr, rainClaims ? claimKeyText(rainClaims[2]!.key) : undefined)} keys={["temp", "max", "min", "rain", "rainDays", "sun", "hot25", "hot30"]} banded={parts != null} />
            <p className="chart-key-note">{countNote(parts != null)}</p>
            <SectionHead title={picked.size ? `選んだ ${picked.size}日のレポート` : "月のレポート"} />
            <MonthReport store={store} station={station} days={sel} daysB={selB} parts={parts} mo={a} moB={b} picked={picked.size > 0} typhoons={typhoons} typhoonsB={typhoonsB} typhoonKnown={typhoonKnown} standouts={standouts.map((x) => standoutText(x, md))} />
          </>
        )}
        {tab === "days" && (
          <>
            <div className="ds-hours">
              <div className="month-metric chip-row" role="group" aria-label="グラフの項目">
                {MONTH_METRICS.map((m) => (
                  <Chip key={m.id} size="sm" on={metric === m.id} tone={DATA[m.tone]} onClick={() => setMetric(m.id)}>
                    {m.label}
                  </Chip>
                ))}
              </div>
              <DayCard m={metric === "temp" ? null : MONTH_METRICS.find((x) => x.id === metric)!} date={days[focusDay]} dateB={daysB[focusDay] ?? null} a={seriesA[focusDay]} b={seriesB[focusDay] ?? null} station={station} parts={parts} missing={parts ? { a: bandDayOf(store, station, days[focusDay], parts).missing, ...(daysB[focusDay] ? { b: bandDayOf(store, station, daysB[focusDay], parts).missing } : {}) } : undefined} />
              {metric === "temp" ? (
                <MonthRange a={full.rows} b={fullB.rows} picked={picked} days={days} focus={focusDay} onFocus={setFocusDay} />
              ) : (
                // 日の長さ（日の出〜日の入り）: the year before lies on the same line (one day's shift), so it is not drawn.
                <MonthSeries m={MONTH_METRICS.find((x) => x.id === metric)!} a={seriesA} b={metric === "daylight" ? seriesA.map(() => null) : seriesB} picked={picked} days={days} focus={focusDay} onFocus={setFocusDay} />
              )}
              <MonthLegend kind={metric === "temp" ? "range" : MONTH_METRICS.find((x) => x.id === metric)!.kind} color={DATA[MONTH_METRICS.find((x) => x.id === metric)!.tone]} now={label(month)} then={metric === "daylight" ? "" : "前年同曜日"} />
            </div>
          </>
        )}
        {tab === "trend" && (
          <>
            <SectionHead title="曜日の傾向" />
            <div className="ds-hours">
              <WeekDetail store={store} station={station} days={days} rows={full.rows} rowsB={fullB.rows} picked={picked} />
            </div>
          </>
        )}
        {tab === "feel" && (
          <div className="ds-hours">
            <FeelMonth store={store} station={station} days={days} daysB={daysB} />
          </div>
        )}
      </ModalSheet>
    );
}
