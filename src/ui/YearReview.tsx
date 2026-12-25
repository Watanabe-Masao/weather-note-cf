// 年の概要（2026-11-22 渡辺さん「その年の概要画面は作れますか」）：その年を前の年の同じ期間（暦どおり、12/10 暦の決まり）と比べる。記録（実績）だけ。
// 今年は今日まで（前の年も同じ日付まで）。上は どのページでも同じ（ひとことと3つの数字）、下をページに：
//   まとめ（数字と目立った日）・月ごと（12か月の棒、押すとその月の概要）・肌感（月ごとの日中の肌感）。
// カレンダーの下の1行から開く（月の概要の隣）。

import { type CSSProperties, useContext, useEffect, useRef, useState } from "react";
import { addDays } from "../../shared/dates";
import { sameDatePairs, sameRangeBack } from "../../shared/prevYear";
import { SCALE_STEPS } from "../../shared/feel";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../data/store";
import { Priority } from "../data/plan";
import { num } from "../design/format";
import { type Standout, standoutsOf } from "../monthReport";
import { DATA, FEEL_SCALE_COLORS, feelFillLook, RADIUS } from "../design/tokens";
import { feelOn } from "../feelSeason";
import { bandsFor, FeelContext } from "./FeelBar";
import { Chip, GraphReadout, type ReadoutRow, Segmented } from "./kit";
import { GapNote } from "./GapNote";
import { ModalSheet } from "./ModalSheet";
import { SaidText } from "./SaidText";
import { claimKeyText } from "../../shared/claims/period";
import { periodRainOf } from "../../shared/claims/periodRain";
import { rainInputOf, withRain } from "../periodRainInput";
import { planFor } from "../../shared/claims/plan";
import { tap } from "../claimTap";
import { countDiff, countShown, leanWords, soFar, type Pairs, pairsWithOnlyOf, overTag, shownOf, type StatKey, statsOf, TILE_DIGITS, type MonthStats } from "../monthStats";
import { pairCell, OverNote, PairNote, Tile } from "./month/MonthTile";
import { recentDays, recentLeanOf, recentScope, recentStats } from "../monthRecent";
import { RecentNote, RecentScopeNote } from "./month/RecentNote";
import { isInsufficient } from "../../shared/availability";
import { useDrawnWidth } from "./useDrawnWidth";
import { dayStateNoteOf } from "../../shared/claims/dayStateNote";
import { dayStateNoteSaid } from "../../shared/words/dayStateNote";
import { dayStateCounts } from "../data/dayStateCounts";
import { formatNumber } from "../../shared/numbers";
import type { PairDiff } from "../../shared/wpe/publicPeriod";

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
const daysOfYear = (year: string, until: string) => {
  const out: string[] = [];
  for (let d = `${year}-01-01`; d.startsWith(year) && d <= until; d = addDays(d, 1)) out.push(d);
  return out;
};
/** 前年の同じ期間（暦の決まり 段 2、12/10 渡辺さん「記録は暦で」）：前年の暦の日すべて。前年がうるう年なら 2/29 も入る。 */
export const yearBackDays = (days: readonly string[]) => sameRangeBack(days, 1);
/** 前年の側の、その月の日（全体レビュー L-02）：並びの番号でなく、前年の日付の月で分ける（うるう年は前年の側が 1 日短い）。 */
export const monthDaysOf = (ds: readonly string[], m: string) => ds.filter((d) => d.slice(5, 7) === m);
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
/**
 * 内訳（暦の決まり ①A）：言葉を変えた 2/29 の値。「2/29 に 19.5mm」「前年の 2/29 は平均 9.3℃」。
 * 値は、演算が相手の無い日として使った値（PairDiff.only の v）。店を読み直さない（実装計画 1d：前は店の行を読み直したので、
 * 演算が使わなかった値や、別の時点の値を言いえた）。
 */
function leapBreakdown(k: "temp" | "rain" | "sun", only: NonNullable<PairDiff["only"]>): string {
  const one = (v: number | undefined, prevSide: boolean) => {
    if (v == null) return null;
    const at = prevSide ? "前年の 2/29" : "2/29";
    return k === "temp" ? `${at}は平均 ${formatNumber(v, 1)}℃` : `${at}に ${formatNumber(v, 1)}${k === "rain" ? "mm" : "時間"}`;
  };
  return [...only.a.filter((x) => x.used).map((x) => one(x.v, false)), ...only.b.filter((x) => x.used).map((x) => one(x.v, true))].filter(Boolean).join("、");
}

export function YearReview({ store, station, year, today, onClose, onMonth }: { store: WeatherStore | null; station: string; year: string; today: string; onClose: () => void; onMonth: (month: string) => void }) {
  const prev = String(+year - 1);
  // 終わった日まで（12/31 当日も、その日はまだ入れない：12/1 独立レビュー）。
  const days = daysOfYear(year, addDays(today, -1) < `${year}-12-31` ? addDays(today, -1) : `${year}-12-31`);
  // 前年との比べ（暦の決まり 段 2、設計審査 L-01・L-03）：前年の同じ期間の暦の日すべて（daysB）。差は同じ日付どうしの組に、
  // 相手の無い日（2/29）を値があれば足す（決定 a）。前年の列・冬日と嵐・肌感・月ごとも、同じ daysB から。
  const pairDays = sameDatePairs(days);
  const daysB = pairDays.prevDays;
  useEffect(() => {
    store?.prefetch(station, [...days, ...daysB], "year", Priority.Visible);
    // ここ5年（ui-11）：5年前までの同じ日々。見ている年の後で取りに行く。
    store?.prefetch(station, recentDays(days), "recent", Priority.Ahead);
    return () => {
      store?.prefetch(station, [], "year");
      store?.prefetch(station, [], "recent");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, station, year]);
  // 前年との差は、両方の年に値のある日の組（P5c-2）に、相手の無い日（2/29）を足して。
  // 比べ方の計画（MK-01・05）：組の差の計算と雨の主張の鍵に、同じ 1 つを渡す。
  const plan = planFor("calendar", days);
  // 雨は、計画と計画の日ごとの入力から 1 回だけ（月・年の雨の入口 periodRainOf、実装計画 1d。月の概要と同じ）。タイル・表・寄りの言葉・
  // 2/29 の内訳・注記は、どれもこの 1 つの答えを読む（集計と組の差は雨を数えずに作り、withRain で入れる）。
  // 終わった日が無い年（元日の当年）は作らない（空の集まりは断る。下の案内へ。12/15 意味の鍵の再審査 K2-01）。
  const rain = days.length ? periodRainOf({ place: station, grain: "year", plan }, rainInputOf(store, station, plan)) : null;
  const { a, b, pr } = withRain(statsOf(store, station, days, null, "rain"), statsOf(store, station, daysB, null, "rain"), pairsWithOnlyOf(store, station, plan.a, plan.b, plan.onlyA, plan.onlyB, "rain"), rain);
  // ここ5年（ui-11）：気象庁の平年は統計の面だけ（DS-12）。
  const rc = recentStats(store, station, days, today);
  const scope = recentScope(days, rc, today);
  const leanRecent = recentLeanOf(store, station, days, today, rc);
  // 雨の合計の主張：年のタイルの「前年」は暦の差（共通の日に片側の相手の無い日を足した差、R3-01）。
  // 共通の日だけの差（common）は別の主張として持つが、タイルには出さない（今の画面のまま）。
  const rainClaims = rain?.claims ?? null;
  const rainTile = rainClaims ? { a: rainClaims[0]!, diff: rainClaims.find((c) => c.key.side === "diff" && c.key.partner === "calendar")! } : undefined;
  const months = MONTHS.map((m) => {
    const ds = days.filter((d) => d.slice(5, 7) === m);
    return { m, a: statsOf(store, station, ds), b: statsOf(store, station, yearBackDays(ds)), n: ds.length };
  }).filter((x) => x.n > 0);
  // 2 月の日数の注（段 4）：見ている年と前年の 2 月の日数が違えば、2/29 の側とその日の行。
  const febA = days.filter((d) => d.slice(5, 7) === "02");
  const febB = yearBackDays(febA);
  const leapDay = [...febA, ...febB].find((d) => d.slice(5) === "02-29");
  const feb: FebNote | null = febA.length ? { a: febA.length, b: febB.length, leap: leapDay ? { side: leapDay.startsWith(year) ? "a" : "b", row: store?.getDay(station, leapDay).row ?? null } : null } : null;
  const avgShown = (s: MonthStats, k: StatKey) => `${shownOf(s, k, 1)}${overTag(s, k) ? "※" : ""}`;
  const rows: ReadoutRow[] = [
    // 欠けのある値（P5c-1、月の概要と同じ）：下限は「少なくとも」、札のある平均は札、差はどちらかに印があれば「—」。
    { key: "max", label: "最高の平均", unit: "℃", color: DATA.hot, a: avgShown(a, "max"), b: avgShown(b, "max"), ...pairCell(pr.max, "℃") },
    { key: "min", label: "最低の平均", unit: "℃", color: DATA.cold, a: avgShown(a, "min"), b: avgShown(b, "min"), ...pairCell(pr.min, "℃") },
    { key: "rainDays", label: "雨の日", text: true, unit: "", a: shownOf(a, "rainDays", 0, "日"), b: shownOf(b, "rainDays", 0, "日"), ...pairCell(pr.rainDays, 0) },
    { key: "hot25", label: "夏日", text: true, unit: "", a: shownOf(a, "hot25", 0, "日"), b: shownOf(b, "hot25", 0, "日"), ...pairCell(pr.hot25, 0) },
    { key: "hot30", label: "真夏日", text: true, unit: "", a: shownOf(a, "hot30", 0, "日"), b: shownOf(b, "hot30", 0, "日"), ...pairCell(pr.hot30, 0) },
    { key: "frost", label: "冬日", text: true, unit: "", a: countShown(a, "frost"), b: countShown(b, "frost"), diff: countDiff(a, b, "frost") },
    { key: "storm", label: "嵐の日", text: true, unit: "", a: countShown(a, "storm"), b: countShown(b, "storm"), diff: countDiff(a, b, "storm") },
  ];
  const lean: string[] = [];
  // 言葉は印の無い値どうしだけ（P5c-1、集計の契約 2-5）。2/29 を除くと言葉が変わる項目は、内訳を添える（暦の決まり ①A、12/10）。
  for (const k of ["temp", "rain", "sun"] as const) {
    const w = leanWords({ [k]: pr[k] }, "year");
    if (!w.length) continue;
    const p = pr[k];
    const m = p?.only ? leanWords({ [k]: { ...p, a: p.only.matched.a, b: p.only.matched.b, d: p.only.matched.a - p.only.matched.b } } as Pairs, "year") : w;
    lean.push(m[0] !== w[0] && p?.only ? `${w[0]}（${leapBreakdown(k, p.only)}）` : w[0]);
  }
  // 年の途中（12/31 より前まで）は、期間を主語に（月と同じ、12/9 渡辺さん）。
  const yearSoFar = days.length > 0 && days[days.length - 1] < `${year}-12-31` ? soFar(days[days.length - 1]) : "";
  // 目立った日は月の概要と同じ正本（src/monthReport.ts、12/12）：同じ値の日は並べ、比べられなかった日があれば範囲を添える。前の日からの変化は年では出さない。
  const COLORS: Record<string, string> = { いちばん暑い日: DATA.hot, いちばん寒い日: DATA.cold, 雨がいちばん多い日: DATA.rain, 寒暖差がいちばん大きい日: DATA.mean };
  const standouts = ["いちばん暑い日", "いちばん寒い日", "雨がいちばん多い日", "寒暖差がいちばん大きい日"].map((label) => ({ ...standoutsOf(a.observed, days).find((x) => x.label === label)!, color: COLORS[label] }));
  const [tab, setTab] = useState<"sum" | "months" | "feel">("sum");
  // 状態の 1 行（S-02）：読み込み中は empty の日だけ。失敗・記録なしは、読み込みが終わってから GapNote が日と理由で言う。
  const stateNote = dayStateNoteOf(dayStateCounts(store, station, days), days.length);
  const spanB = daysB.length ? `${md(daysB[0])}〜${md(daysB[daysB.length - 1])}` : "";
  // 元日：終わった日がまだ無い。数字もグラフも出さず、そう言うだけ（月の 1 日と同じ。0 日・0 mm と言わない）。
  if (!days.length)
    return (
      <ModalSheet title={`${year}年の概要`} label={`${year}年の概要`} onClose={onClose} size="full" className="day-summary-sheet month-review year-review">
        <p className="month-empty">{year}年は、まだ終わった日がありません。年の概要は終わった日だけで数えるので、明日から見られます。</p>
      </ModalSheet>
    );
  return (
    <ModalSheet title={`${year}年の概要`} label={`${year}年の概要`} onClose={onClose} size="full" className="day-summary-sheet month-review year-review">
      <div className="ds-lead month-head">
        <p className="month-lean">
          {lean.length ? `${yearSoFar}${lean.join("、")}。` : a.loading || b.loading ? "読み込んでいます…" : ""}
          <small>（{prev}年の{spanB}と比べて{days.length !== daysB.length ? `。${days.length}日と${daysB.length}日` : ""}）</small>
        </p>
        {leanRecent.length > 0 && <p className="month-lean-normal">ここ5年と比べると、{leanRecent.join("、")}。</p>}
        <div className="month-tiles">
          <Tile name="平均気温" a={a} b={b} k="temp" pair={pr.temp} unit="℃" digits={TILE_DIGITS.temp} color={DATA.mean} recent={rc?.temp} mark={!!scope} />
          <Tile name="雨" a={a} b={b} k="rain" pair={pr.rain} claims={rainTile && { a: tap("year.rainTile.a", store, rainTile.a), diff: tap("year.rainTile.diff", store, rainTile.diff) }} unit="mm" digits={TILE_DIGITS.rain} color={DATA.rain} note={shownOf(a, "rainDays", 0, "日")} recent={rc?.rain} mark={!!scope} />
          <Tile name="日照" a={a} b={b} k="sun" pair={pr.sun} unit="時間" digits={TILE_DIGITS.sun} color={DATA.sun} recent={rc?.sun} mark={!!scope} />
        </div>
        <GapNote s={a} days={days} store={store} station={station} today={today} />
        <RecentScopeNote text={scope} />
        {rc && <RecentNote rc={rc} />}
        {a.loading && stateNote && <p className="chart-key-note"><SaidText said={dayStateNoteSaid(stateNote)} /></p>}
      </div>
      <div className="month-tabs">
        <Segmented
          label="年の概要のページ"
          value={tab}
          options={[
            { id: "sum", label: "まとめ" },
            { id: "months", label: "月ごと" },
            { id: "feel", label: "肌感" },
          ]}
          onChange={setTab}
        />
      </div>
      {tab === "sum" && (
        <>
          <GraphReadout title="年の値" unit="" dates={{ a: `’${year.slice(2)}`, b: `’${prev.slice(2)}` }} rows={rows} />
          <OverNote a={a} b={b} keys={["max", "min"]} />
          <PairNote pairs={tap("year.pairNote", store, pr, rainTile && claimKeyText(rainTile.diff.key))} keys={["temp", "max", "min", "rain", "rainDays", "sun", "hot25", "hot30"]} />
          <p className="chart-key-note">雨の日は1mm以上、夏日は最高25℃以上、真夏日は30℃以上、冬日は最低0℃未満の日。</p>
          <YearStandouts standouts={standouts} loading={a.loading} onMonth={onMonth} />
        </>
      )}
      {tab === "months" && <YearMonths months={months} year={year} prev={prev} onMonth={onMonth} feb={feb} />}
      {tab === "feel" && <YearFeel store={store} station={station} days={days} daysB={daysB} />}
    </ModalSheet>
  );
}

type Metric = "temp" | "rain" | "sun";
const METRICS: { id: Metric; label: string }[] = [
  { id: "temp", label: "気温" },
  { id: "rain", label: "降水" },
  { id: "sun", label: "日照" },
];

/** The 12 months: 気温 as 最高〜最低の平均 bars, 降水・日照 as totals; this year filled, the year before outlined. Tap a month: its 概要. */
/** 2 月の日数の注（暦の決まり 段 4、設計審査 L-04・12/10 渡辺さん「棒グラフに注 1 行」）：両方の年の 2 月の日数と、2/29 の値。 */
export interface FebNote {
  a: number;
  b: number;
  /** 2/29 のある側（"a"＝見ている年、"b"＝前年）と、その日の行。 */
  leap: { side: "a" | "b"; row: WeatherRow | null } | null;
}
/** 注の文：「2 月は 2024年 29日・2023年 28日（2/29 の雨 15.5mm）。」。日数が同じなら null。 */
export function febNoteText(f: FebNote | null, metric: "temp" | "rain" | "sun", year: string, prev: string): string | null {
  if (!f || f.a === f.b) return null;
  const r = f.leap?.row;
  const at = f.leap?.side === "b" ? `${prev}年の 2/29` : "2/29";
  const v = (k: string) => (r && !isInsufficient(r, k) ? num(r[k]) : null);
  const value =
    metric === "temp"
      ? v("max") != null && v("min") != null
        ? `${at} は最高 ${formatNumber(v("max")!, 1)}℃・最低 ${formatNumber(v("min")!, 1)}℃`
        : null
      : v(metric) != null
        ? `${at} の${metric === "rain" ? "雨" : "日照"} ${formatNumber(v(metric)!, 1)}${metric === "rain" ? "mm" : "時間"}`
        : r && isInsufficient(r, metric) && num(r[metric]) != null
          ? `${at} の${metric === "rain" ? "雨" : "日照"} ${formatNumber(num(r[metric])!, 1)}]${metric === "rain" ? "mm" : "時間"}（資料不足）` // 決定 (a)：値に「]」（K4-05）
          : `${at} は値が無い`;
  return `2 月は ${year}年 ${f.a}日・${prev}年 ${f.b}日${value ? `（${value}）` : ""}。`;
}

function YearMonths({ months, year, prev, onMonth, feb }: { months: { m: string; a: MonthStats; b: MonthStats }[]; year: string; prev: string; onMonth: (month: string) => void; feb: FebNote | null }) {
  const [metric, setMetric] = useState<Metric>("temp");
  const ref = useRef<HTMLDivElement>(null);
  const w = useDrawnWidth(ref, [], 320);
  const H = 180;
  const PAD = { left: 30, right: 6, top: 10, bottom: 22 };
  const step = (w - PAD.left - PAD.right) / 12;
  const bw = Math.min(12, step * 0.32);
  const x = (i: number) => PAD.left + step * (i + 0.5);
  const vals = metric === "temp" ? months.flatMap((m) => [m.a.max, m.a.min, m.b.max, m.b.min]) : months.flatMap((m) => [m.a[metric], m.b[metric]]);
  const got = vals.filter((v): v is number => v != null);
  const lo = metric === "temp" ? Math.floor(Math.min(0, ...got) / 5) * 5 : 0;
  const hi = metric === "temp" ? Math.ceil(Math.max(10, ...got) / 5) * 5 : Math.max(10, Math.ceil(Math.max(0, ...got) / 50) * 50);
  const y = (v: number) => PAD.top + ((hi - v) / (hi - lo || 1)) * (H - PAD.top - PAD.bottom);
  const tickStep = metric === "temp" ? (hi - lo > 30 ? 10 : 5) : Math.max(50, Math.round((hi / 4) / 50) * 50);
  const ticks: number[] = [];
  for (let t = lo; t <= hi; t += tickStep) ticks.push(t);
  const color = metric === "temp" ? DATA.hot : metric === "rain" ? DATA.rain : DATA.sun;
  const bar = (cx: number, top: number, bottom: number, filled: boolean, c: string) => (
    <rect x={cx - bw / 2} y={y(top)} width={bw} height={Math.max(2, y(bottom) - y(top))} rx={Math.min(bw / 2, 3)} fill={filled ? c : "none"} stroke={filled ? "none" : c} className={filled ? "" : "year-bar-prev"} />
  );
  return (
    <div className="ds-hours">
      <div className="month-metric chip-row" role="group" aria-label="グラフの項目">
        {METRICS.map((m) => (
          <Chip key={m.id} size="sm" on={metric === m.id} onClick={() => setMetric(m.id)}>
            {m.label}
          </Chip>
        ))}
      </div>
      <div ref={ref}>
        <svg width={w} height={H} role="img" aria-label={`月ごとの${METRICS.find((m) => m.id === metric)!.label}`}>
          <defs>
            <linearGradient id="year-range" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={DATA.hot} />
              <stop offset="1" stopColor={DATA.cold} />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} className="chart-grid" />
              <text x={PAD.left - 4} y={y(t) + 4} className="chart-tick" textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          {months.map(({ m, a, b }) => {
            const i = +m - 1;
            const go = () => onMonth(`${year}-${m}`);
            return (
              <g key={m} className="year-month" onClick={go} role="button" aria-label={`${+m}月の概要を開く`}>
                <rect x={x(i) - step / 2} y={PAD.top} width={step} height={H - PAD.top - PAD.bottom + 18} fill="transparent" />
                {metric === "temp" ? (
                  <>
                    {b.max != null && b.min != null && bar(x(i) + bw * 0.6, b.max, b.min, false, "url(#year-range)")}
                    {a.max != null && a.min != null && bar(x(i) - bw * 0.6, a.max, a.min, true, "url(#year-range)")}
                  </>
                ) : (
                  <>
                    {b[metric] != null && bar(x(i) + bw * 0.6, b[metric]!, 0, false, color)}
                    {a[metric] != null && bar(x(i) - bw * 0.6, a[metric]!, 0, true, color)}
                  </>
                )}
                <text x={x(i)} y={H - 6} className="chart-tick" textAnchor="middle">
                  {+m}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="chart-key-note">
        塗りが{year}年、線が{prev}年の同じ月（暦どおり。うるう年の 2 月は 29 日）。{metric === "temp" ? "棒は最高の平均〜最低の平均。" : `棒は月の合計（${metric === "rain" ? "mm" : "時間"}）。`}月を押すとその月の概要。
        {febNoteText(feb, metric, year, prev) ?? ""}
      </p>
    </div>
  );
}

/** 日中の肌感 by month: how many days fell in each step (the day's own estimate when the hours are not read). */
function YearFeel({ store, station, days, daysB }: { store: WeatherStore | null; station: string; days: string[]; daysB: string[] }) {
  const base = useContext(FeelContext);
  const scale = base.scale ?? 7;
  const steps = SCALE_STEPS[scale];
  const PI = 1; // 日中
  const count = (ds: string[]) =>
    steps.map((st) =>
      ds.filter((d) => {
        const lv = bandsFor(store, station, d, feelOn(store, station, d, base))?.bands[PI]?.level;
        return lv != null && st.of.includes(lv);
      }).length,
    );
  const bar = (c: number[], thin: boolean) => {
    const total = c.reduce((x, y) => x + y, 0);
    if (!total) return <span className={`month-feel-bar${thin ? " thin" : ""} empty`} />;
    return (
      <span className={`month-feel-bar${thin ? " thin" : ""}`}>
        {c.map((k, i) => (k ? <i key={i} className="feel-fill" style={{ flex: k, ...feelFillLook(FEEL_SCALE_COLORS[scale][i]) } as CSSProperties} aria-label={`${steps[i].label} ${k}日`}>{thin ? "" : k}</i> : null))}
      </span>
    );
  };
  return (
    <div className="ds-hours month-feel">
      {MONTHS.map((m) => {
        const ds = monthDaysOf(days, m);
        if (!ds.length) return null;
        const dsB = monthDaysOf(daysB, m);
        return (
          <div key={m} className="month-feel-row">
            <span className="month-feel-name">{+m}月</span>
            <span className="month-feel-bars">
              {bar(count(ds), false)}
              {bar(count(dsB), true)}
            </span>
          </div>
        );
      })}
      <p className="line-legend">
        {steps.map((s, i) => (
          <span key={s.label}>
            <i style={{ background: FEEL_SCALE_COLORS[scale][i], width: 10, height: 10, borderRadius: RADIUS.tick }} />
            {s.label}
          </span>
        ))}
      </p>
      <p className="chart-key-note">日中の肌感。太い帯がこの年、細い帯が前の年の同じ月。数字はその段の日数（時間ごとの記録を読んでいない日は、日の値からの見込み）。</p>
    </div>
  );
}

/**
 * 年の概要の目立った日（12/13 に YearReview の中から出した：段1 の完了審査 U-01、J1 案 1。描いて確かめるため。移すだけ）。
 * 同じ値の日は日付のボタンを 2 つまで並べ、3 日以上は「など N日」。ボタンはその日の月の概要を開く。比べられなかった日があれば範囲を添える。
 * 読み込み中の日が残る間は出さない（月のレポートと同じ、F-03・J2 (a)）。
 */
export function YearStandouts({ standouts, loading, onMonth }: { standouts: (Standout & { color: string })[]; loading: boolean; onMonth: (month: string) => void }) {
  return (
    <ul className="year-standouts">
      {loading && (
        <li>
          <small>目立った日は、読み込みがそろってから出します。</small>
        </li>
      )}
      {!loading &&
        standouts.map((x) =>
          x.p ? (
            <li key={x.label}>
              <small>{x.label}</small>
              <b style={{ color: x.color }}>{x.fmt(x.p.v)}</b>
              {x.p.dates.slice(0, 2).map((d) => (
                <button key={d} className="cs-date-btn" onClick={() => onMonth(d.slice(0, 7))} aria-label={`${md(d)}（${+d.slice(5, 7)}月の概要を開く）`}>
                  {md(d)}
                </button>
              ))}
              {x.p.dates.length > 2 && <small>など {x.p.dates.length}日</small>}
              {x.used < x.of && <small>取れた {x.used}日の中で</small>}
            </li>
          ) : null,
        )}
    </ul>
  );
}
