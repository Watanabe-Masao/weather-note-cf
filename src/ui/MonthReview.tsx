// 月の振り返り: a month beside the same days a year before (前年同曜日, 52 weeks back), from the records
// only. One place at the top chooses what is read — the time bands and the days (weekdays, or the
// calendar pulled open) — and every page follows it: まとめ (the numbers and the report), 日ごと (one
// item a day, read by the finger), 曜日 (the weekdays side by side) and 肌感 (the bands over the month).
// Opened from the calendar's month (CalendarModal). See docs/design-system.md「月の振り返り」.

import { type CSSProperties, Fragment, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useDrawnWidth } from "./useDrawnWidth";
import { addDays } from "../../shared/dates";
import { dayEdges, PARTS } from "../../shared/dayParts";
import { SUN_BANDS, sunBandsText, type SunBandId } from "../../shared/timeBands";
import { DAYTIME_BANDS, levelOf, SCALE_STEPS } from "../../shared/feel";
import { stormDayOf, stormDays } from "../../shared/storm";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../data/store";
import { Priority } from "../data/plan";
import { niceTicks, num, signedDiff, tickLabel } from "../design/format";
import { barLook, barPath, DATA, FEEL_SCALE_COLORS, feelFillLook, lineLook, RADIUS, SHAPE } from "../design/tokens";
import { bandsFor, FeelBar, FeelContext } from "./FeelBar";
import { DayWeatherIcon } from "./WeatherIcon";
import { dayTone } from "../../shared/holidays";
import { BarSample, Chip, GraphReadout, InfoNote, LineSample, type ReadoutRow, SectionHead, Segmented } from "./kit";
import { ModalSheet } from "./ModalSheet";
import { INSUFFICIENT, isInsufficient } from "../../shared/availability";
import { seriesInsufficient, withInsufficientMark } from "../compareBoardRead";
import { RECENT_DIGITS, type RecentCompare, recentCompare, type RecentItem, recentLean, RECENT_WEIGHTS, RECENT_WEIGHTS_TEXT, RECENT_LEAP, RECENT_WITHOUT_2_29, roundTo, yearsWord } from "../../shared/recent";
import { isContiguous, recentDaysBack, recentFetchDays } from "../../shared/calendar";
import type { ReferenceDef } from "../../shared/wpe/reference";
import { MonthOutlook } from "./MonthOutlook";
import { ReviewTrial } from "./ReviewTrial";
import { tap } from "../claimTap";
import type { ReviewWire } from "../../shared/reviewText";
import { summaryAttr, useDaySummaryPress } from "./daySummaryPress";
import { feelOn } from "../feelSeason";
import { stationLatLon } from "../../shared/sunTimes";
import { nearestOf, nearestText, strongestZone, typhoonDaysAt, type TyphoonDay, zoneLevelOf, zoneName } from "../../shared/typhoon";
import { useTyphoonRecord } from "../data/typhoon";
import { type TyphoonRecord, unknownStretches, usesTelegrams } from "../../shared/typhoonRecent";
import { formatLower, formatNumber, roundJma } from "../../shared/numbers";
import { sameWeekdayBack } from "../../shared/prevYear";
import { meets, TH } from "../../shared/weatherThresholds";
import { countName, countNote, observedRow } from "../monthCountWords";
import { longestRun } from "../../shared/longestRun";
import { type AggDay, aggregateOf, type DayState, type PairDiff, pairDiffOf, pairDiffWithOnlyOf } from "../../shared/wpe/publicPeriod";
import { WORD_BOUNDS } from "../../shared/wpe/ledger";
import { aggDayOf, bandDayOf, rowIn, type BandDay } from "../bandRow";
import { standoutText, standoutsOf } from "../monthReport";
import { cmpOf, reviewWireOf } from "../monthWire";
import { claimKeyText } from "../../shared/claims/period";
import { periodRainOf } from "../../shared/claims/periodRain";
import { rainInputOf, withRain } from "../periodRainInput";
import { planFor } from "../../shared/claims/plan";
import { CLAIM_DIGITS, type Claim } from "../../shared/claims/types";
import { claimValueParts } from "../claimWords";
import { claimCardRow, claimDiffText } from "../claimPeriodWords";
export { cmpOf };
import { type WeekMeasure, type WeekVal, weekDays, weekDiff, weekGroupText, weekPair, weekText, weekValue } from "../monthWeek";

/** 前年同曜日: 52 weeks back. */
const daysOf = (month: string) => {
  const first = `${month}-01`;
  const out: string[] = [];
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) out.push(d);
  return out;
};
/**
 * 月の概要が数える日：終わった日だけ（今日より前。WPE M6 Phase 7 P5-0、集計の契約 Q6・2-2）。
 * 今日は途中で、今日の行は予報の値なので、観測の月の数字に入れない（DS-01）。年の概要と同じ（12/1 独立レビュー）。
 */
export const monthDays = (month: string, today: string) => daysOf(month).filter((d) => d < today);
const label = (month: string) => `${+month.slice(0, 4)}年${+month.slice(5)}月`;

export interface MonthStats {
  rows: (WeatherRow | null)[];
  /** 観測の行だけ（予報の行のままの日は null、台帳の数えと同じ採否。12/22 CNT-R11・R16）：目立った日・AI の日数・寒暖差・強風・台風の日が読む。 */
  observed: (WeatherRow | null)[];
  /** 平均・合計で実際に値を使った日（項目ごと。12/15 意味の鍵の再審査 MK-02）。 */
  usedDays: Partial<Record<StatKey, string[]>>;
  /** 日数の意味の、日ごとの成立（true）・不成立（false）・不明（null、わけ why）。予定の日の順（publicPeriod DayState、12/21 CNT-R02）。 */
  states: Partial<Record<StatKey | CountKey, DayState[]>>;
  temp: number | null;
  max: number | null;
  min: number | null;
  rain: number | null;
  rainDays: number;
  sun: number | null;
  hot30: number;
  hot25: number;
  /** 晴れの日（日照 6 時間以上、台帳 period.sunnyDays）。月のレポートの文が使う。 */
  sunnyDays: number;
  frost: number;
  storm: number;
  /**
   * 冬日・嵐の日を言い切ってよいか（全体レビュー M-03、継-1）：読み込み済みで、全部の日に値がある。
   * 冬日は最低気温（資料不足は欠け）、嵐は最大風速か最大瞬間風速のどちらか（月のレポートと同じ）。false なら日数は下限。
   */
  whole: { frost: boolean; storm: boolean };
  /** 記録の取得に失敗した日の数（時間帯で絞っているときは時間ごとの記録も）。欠けとして数えている（S-01）。 */
  failed: number;
  /** 資料不足（気象庁の表の「]」）で計算から外した値（DS-10、ui-9）：日付と項目。 */
  insufficient: { date: string; key: string }[];
  /**
   * 値の印（P5c-1、集計の契約 Q2・Q7・2-5）：lower＝欠けた日があり、取れた日の分（「少なくとも」。下限 0 は「—」）。
   * over＝欠けが予定の日数の 10% を超えた平均（値は出して札、差・言葉・順位・AI には使わない：Q7 の B2）。
   */
  q: Partial<Record<StatKey | CountKey, { lower?: true; prov?: true; over?: { expected: number; used: number }; est?: { expected: number; used: number } }>>; // prov：使った日に確定前の日（MK-08・C14）
  /** まだ読み込んでいない日がある（集計の契約：読み込み中の日があれば値を出さない。平均・合計・日数は「—」）。 */
  loading: boolean;
}
export type StatKey = "temp" | "max" | "min" | "rain" | "sun" | "rainDays" | "hot25" | "hot30";
/** 組の差を出さない日数（印 q だけ持つ）：冬日・晴れの日。 */
export type CountKey = "frost" | "sunnyDays";
/** 差・言葉・順位・AI に使ってよい値（下限か札があれば null：集計の契約 2-5）。 */
/** 下限の見せ方（12/13 段2 の審査 SA-01、本番の誤り）：下限は、見せる桁で切り捨てる（正本は shared/numbers.ts formatLower）。 */
export const lowerText = (v: number, digits: number): string => formatLower(v, digits);
/** 概要のタイル（月・年）の桁：表（降水の合計・日照の合計は 0.1）と同じ桁にする（12/13 SA-01：タイルだけ整数で、表と札で違う数になっていた）。 */
export const TILE_DIGITS = { temp: 1, rain: CLAIM_DIGITS.rain, sun: 1 } as const; // 雨は主張の向きと同じ桁（MK-11）
/** 見せる文字（案 A、12/9 渡辺さん）：下限は「少なくとも」、下限が 0 なら「—」（無かったと読めるため）。 */
export const shownOf = (s: MonthStats, k: StatKey, digits: number, unit = ""): string => {
  const v = s[k] as number | null;
  if (v == null) return "—";
  if (s.q[k]?.lower) return v === 0 ? "—" : `少なくとも ${lowerText(v, digits)}${unit}`;
  return `${formatNumber(v, digits)}${unit}`;
};
/** 冬日・嵐の日の見せ方（M-03）：そろえば「N日」、欠けがあれば「少なくとも N日」、0 の下限と読み込み中は「—」。 */
export const countShown = (s: MonthStats, k: "frost" | "storm"): string =>
  s.loading ? "—" : s.whole[k] ? `${s[k]}日` : s[k] ? `少なくとも ${s[k]}日` : "—";
/** 冬日・嵐の日の差（M-03）：両方の側がそろったときだけ。 */
export const countDiff = (a: MonthStats, b: MonthStats, k: "frost" | "storm"): string =>
  a.whole[k] && b.whole[k] && !a.loading && !b.loading ? `${a[k] - b[k] >= 0 ? "+" : "−"}${Math.abs(a[k] - b[k])}` : "—";
/**
 * 平均の札（Q7 の B2）：「30日中26日の平均」。札が無ければ null。
 * 「資料不足」は気象庁の表の「]」の言葉なので、アプリの 10% の線の札には使わない（全体レビュー W-01、12/9 渡辺さん）。
 */
export const overTag = (s: MonthStats, k: StatKey): string | null => {
  const o = s.q[k]?.over;
  return o ? `${o.expected}日中${o.used}日の平均` : null;
};
/** 表の「※」の注記（P5c-1）：札のある平均を、表の下に 1 行で言う。無ければ何も出さない。 */
export function OverNote({ a, b, keys }: { a: MonthStats; b: MonthStats; keys: StatKey[] }) {
  const tags = [
    ...keys.flatMap((k) => (overTag(a, k) ? [`今の側 ${overTag(a, k)}`] : [])),
    ...keys.flatMap((k) => (overTag(b, k) ? [`前年の側 ${overTag(b, k)}`] : [])),
  ];
  if (!tags.length) return null;
  return <p className="chart-key-note">※ 欠けた日が多い平均（{[...new Set(tags)].join("・")}）。前年との差には使いません。</p>;
}
/** 日数の差（どちらかが下限なら言わない）。 */
export const diffDays = (a: MonthStats, b: MonthStats, k: StatKey): string => {
  const [x, y] = [cmpOf(a, k), cmpOf(b, k)];
  return x == null || y == null ? "—" : `${x - y >= 0 ? "+" : "−"}${Math.abs(x - y)}`;
};
/** 月・年の数字に使う項目（資料不足を数える所）。 */
const INS_KEYS = ["temp", "max", "min", "rain", "sun"] as const;
const INS_NAME: Record<string, string> = { temp: "平均気温", max: "最高気温", min: "最低気温", rain: "降水量", sun: "日照時間" };

export function statsOf(store: WeatherStore | null, station: string, days: string[], parts: ReadonlySet<SunBandId> | null = null, skip: StatKey | null = null): MonthStats {
  const rows = days.map((d) => rowIn(store, station, d, parts));
  // 集計の入口に渡す日（行・確定か・取得時刻）。時間帯の行（parts）は rowIn が作った行のまま（P7 で移す）。
  const aggDays: AggDay[] = days.map((date, i) => aggDayOf(store, station, date, rows[i], parts));
  const frame = days.length ? { from: [...days].sort()[0], to: addDays([...days].sort().at(-1)!, 1) } : null;
  const q: MonthStats["q"] = {};
  // 読み込み中の日があれば、平均・合計・日数を出さない（欠けと取り違えない：P5c-1）。
  // 時間帯で絞っているときは、時間ごとの記録がまだ届いていない日も読み込み中（全体レビュー S-01）：届く前の日を欠けとして数え、
  // 「30日中15日の平均」「少なくとも」を出してから数が動くことの無いように。届くかどうかは保存の層の hoursComing で見る。
  const loading = days.some((d) => store?.getDay(station, d).state === "empty" || (parts != null && store?.getDay(station, d).row != null && store.hoursComing(station, d)));
  // 取得に失敗した日（日の記録、時間帯で絞っているときは時間ごとの記録も）：欠けに数え、わけを 1 行で言う（S-01）。
  const failed = days.filter((d) => store?.getDay(station, d).state === "error" || (parts != null && store?.getDay(station, d).row != null && store.getHours(station, d).state === "error")).length;
  const mark = (k: StatKey | CountKey, m: MonthStats["q"][StatKey]) => (q[k] = { ...q[k], ...m });
  const usedDays: MonthStats["usedDays"] = {};
  // 平均・合計：値と印（P5c-1）。
  const agg = (meaning: string, k: StatKey): number | null => {
    if (!frame || loading || k === skip) return null; // skip：雨の入口の答えを後で入れる項目（数え直さない。src/periodRainInput.ts withRain）
    const r = aggregateOf(meaning, station, aggDays, frame);
    if (!(r.result && "finding" in r.result)) return null;
    const f = r.result.finding;
    if (f.lower?.length) mark(k, { lower: true });
    // 雨の使った日と確定前の印は、演算が実際に使った点から（再審査 2 回目 K3-01）。ほかの項目は今までの日の事実（PR 2 以降で同じ道へ）。
    const used = k === "rain" && r.adoption ? r.adoption.used : r.facts ? [...r.facts.fixed.map((date) => ({ date, fixed: true })), ...r.facts.provisional.map((date) => ({ date, fixed: false }))] : null;
    if (used?.some((u) => !u.fixed)) mark(k, { prov: true });
    if (used) usedDays[k] = used.map((u) => u.date).sort(); // 実際に値を使った日（MK-02）
    if (f.claim.over === 1) mark(k, { over: { expected: f.claim.expected as number, used: f.claim.used as number } });
    // 欠けた日を除いた平均（10% まで、札なし）：AI に渡す事実に「30日中29日の平均」と書くため（P5c-2b）。
    else if (f.estimated?.length) mark(k, { est: { expected: f.claim.expected as number, used: f.claim.used as number } });
    return f.claim.v as number;
  };
  // 日数（P5c-1、集計の契約 2-5 の 3 値）：欠けた日があれば成立の日数は下限。数えられる日が無ければ 0 の下限（「—」）。
  // 日の無い期間も 0 の下限（CNT-R09）。日ごとの成立（states）と確定前の印も同じ答えから（CNT-R02・R04：続いた日数の文が使う）。
  const states: MonthStats["states"] = {};
  const count = (meaning: string, k: StatKey | CountKey): number => {
    const r = frame && !loading ? aggregateOf(meaning, station, aggDays, frame) : null;
    const f = r?.result && "finding" in r.result ? r.result.finding : null;
    if (r?.states) states[k] = r.states;
    if (!f) {
      mark(k, { lower: true });
      return 0;
    }
    if (f.lower?.length) mark(k, { lower: true });
    if (r?.adoption?.used.some((u) => !u.fixed)) mark(k, { prov: true });
    return f.claim.n as number;
  };
  const insufficient = rows.flatMap((r, i) => (r ? INS_KEYS.filter((k) => isInsufficient(r, k)).map((key) => ({ date: days[i], key })) : []));
  const observed = rows.map(observedRow);
  return {
    rows,
    observed,
    usedDays,
    states,
    // 期間の平均と合計は、集計の公開入口（意味の台帳の名前）で出す（P5a、移すだけ：結果は今の式と同じ。test/data/month-agg.test.ts）。
    temp: agg("period.tempMean", "temp"),
    max: agg("period.maxMean", "max"),
    min: agg("period.minMean", "min"),
    rain: agg("period.rainTotal", "rain"),
    // 日数も集計の入口で（P5c-1：3 値。判定条件は台帳の意味が shared/weatherThresholds.ts を参照）。
    rainDays: count("period.rainDays", "rainDays"),
    sun: agg("period.sunTotal", "sun"),
    hot30: count("period.hot30Days", "hot30"),
    hot25: count("period.hot25Days", "hot25"),
    sunnyDays: count("period.sunnyDays", "sunnyDays"),
    // 冬日も集計の入口で（12/20 型×要素の表の 3 番目：前は「以上」しか数えられない演算に乗らず、ここで自前に数えていた）。
    frost: count("period.winterDays", "frost"),
    // 強風・暴風の日は品質を見た 3 値で（shared/storm.ts の stormDays、12/13 完了審査 R1-01・02）
    storm: stormDays(observed).n,
    failed,
    whole: {
      // 欠けた日（行の無い日・値の無い日・資料不足・予報の行）があれば、入口が下限にする（q.frost.lower）。
      frost: !loading && rows.length > 0 && !q.frost?.lower,
      storm: !loading && stormDays(observed).whole,
    },
    insufficient,
    q,
    loading,
  };
}

/**
 * 前年との寄りの言葉（「前年より暖かく」「雨は多め」「日差しは少なめ」）。判定は、タイルに見せている差でする（12/9 渡辺さん、
 * 統計の相談 R-01）：言葉は画面の数の言い換えなので、境目の近くで「+0.3 なのに前年並み」と食い違わないように、
 * 両側をタイルの桁（気温 1、雨・日照 0）に丸めてから比べる（signedDiff と同じ丸め、数と単位の正本 N9）。
 * 境目（WORD_BOUNDS）は言葉の解像度の取り決めで、意味のある差の線ではない。
 */
export function leanWords(pr: Pairs, kind: "month" | "year"): string[] {
  const out: string[] = [];
  const shown = (p: PairDiff, digits: number) => {
    const [a, b] = [roundJma(p.a, digits), roundJma(p.b, digits)];
    return { a, b, d: roundJma(a - b, digits) };
  };
  if (pr.temp) {
    const t = shown(pr.temp, 1);
    out.push(Math.abs(t.d) < WORD_BOUNDS.tempSame[kind] ? "気温は前年並み" : t.d > 0 ? "前年より暖かく" : "前年より涼しく");
  }
  if (pr.rain) {
    const r = shown(pr.rain, 0);
    const same = WORD_BOUNDS.rainSame[kind];
    out.push(Math.abs(r.d) < Math.max(same.mm, r.b * same.share) ? "雨は同じくらい" : r.d > 0 ? "雨は多め" : "雨は少なめ");
  }
  if (pr.sun) {
    const u = shown(pr.sun, 0);
    const ratio = WORD_BOUNDS.sunRatio[kind];
    if (u.b > 0) out.push(u.a / u.b > ratio.more ? "日差しは多め" : u.a / u.b < ratio.less ? "日差しは少なめ" : "日差しは同じくらい");
  }
  return out;
}
/** 途中の期間の言葉の主語（12/9 渡辺さん、統計の相談）：月・年の途中では、寄りの言葉が期間全体の性質に読めないよう「〇/〇 までは、」と期間を主語にする。 */
export const soFar = (lastDay: string) => `${+lastDay.slice(5, 7)}/${+lastDay.slice(8)} までは、`;

/** 組でそろえた差（P5c-2、集計の契約 Q8・2-5 の 1）：項目ごとの差。null は、欠けた組が 10% を超えた・数えられない（差は「—」）。 */
export type Pairs = Partial<Record<StatKey, PairDiff | null>> & { short?: Partial<Record<StatKey, { pairs: number; expected: number }>>; refused?: Partial<Record<StatKey, { code: string; why: string }>> }; // short：組が足りない数、refused：入口が断ったわけ（MK-08）
const PAIR_MEANINGS: Record<StatKey, string> = {
  temp: "period.tempMean",
  max: "period.maxMean",
  min: "period.minMean",
  rain: "period.rainTotal",
  sun: "period.sunTotal",
  rainDays: "period.rainDays",
  hot25: "period.hot25Days",
  hot30: "period.hot30Days",
};
const PAIR_NAME: Record<StatKey, string> = { temp: "平均気温", max: "最高の平均", min: "最低の平均", rain: "降水の合計", sun: "日照の合計", rainDays: "雨の日", hot25: "夏日", hot30: "真夏日" };
/**
 * 見ている日々（days）と比べる日々（daysB、同じ数・同じ順：前年同曜日）を 1 日ずつ組にし、両側に値のある組だけで差を出す（P5c-2）。
 * 読み込み中の日があれば何も出さない（欠けと取り違えない）。組をそろえるのは公開の入口（pairDiffOf）。
 */
export function pairsOf(store: WeatherStore | null, station: string, days: string[], daysB: string[], parts: ReadonlySet<SunBandId> | null = null, skip: StatKey | null = null): Pairs {
  if (!days.length || days.length !== daysB.length) return {};
  // 時間帯で絞るときは、時間ごとの記録が届く前の日も読み込み中（statsOf と同じ。前は差だけ「組が足りない」と言っていた。MK-08）。
  if ([...days, ...daysB].some((d) => store?.getDay(station, d).state === "empty" || (parts != null && store?.getDay(station, d).row != null && store.hoursComing(station, d)))) return {};
  const side = (ds: string[]): AggDay[] => ds.map((date) => aggDayOf(store, station, date, rowIn(store, station, date, parts), parts));
  const frame = (ds: string[]) => {
    const s = [...ds].sort();
    return { from: s[0], to: addDays(s[s.length - 1], 1) };
  };
  const [aa, bb] = [side(days), side(daysB)];
  const out: Pairs = {};
  for (const k of (Object.keys(PAIR_MEANINGS) as StatKey[]).filter((x) => x !== skip)) {
    const r = pairDiffOf(PAIR_MEANINGS[k], station, { a: aa, b: bb }, { a: frame(days), b: frame(daysB) });
    out[k] = r.result && "d" in r.result ? r.result : null;
    if (r.result && "short" in r.result) (out.short ??= {})[k] = r.result.short;
    else if (!r.answer.ok) (out.refused ??= {})[k] = { code: String(r.answer.refused), why: r.answer.why };
  }
  return out;
}
/**
 * 組でそろえた差に、相手の無い日（2/29）を足す（暦の決まり 段 2、決定 a、設計審査 L-03）。年の概要が使う。
 * 組の部分は pairsOf と同じ。相手の無い日は、使える値があればその側に足して数え直す（公開の入口 pairDiffWithOnlyOf）。
 */
export function pairsWithOnlyOf(store: WeatherStore | null, station: string, days: string[], daysB: string[], onlyA: string[], onlyB: string[], skip: StatKey | null = null): Pairs {
  if (!onlyA.length && !onlyB.length) return pairsOf(store, station, days, daysB, null, skip);
  if (!days.length || days.length !== daysB.length) return {};
  if ([...days, ...daysB, ...onlyA, ...onlyB].some((d) => store?.getDay(station, d).state === "empty")) return {};
  const side = (ds: string[]): AggDay[] => ds.map((date) => aggDayOf(store, station, date, rowIn(store, station, date, null)));
  const out: Pairs = {};
  for (const k of (Object.keys(PAIR_MEANINGS) as StatKey[]).filter((x) => x !== skip)) {
    const r = pairDiffWithOnlyOf(PAIR_MEANINGS[k], station, { a: side(days), b: side(daysB) }, { a: side(onlyA), b: side(onlyB) });
    out[k] = r.result && "d" in r.result ? r.result : null;
    if (r.result && "short" in r.result) (out.short ??= {})[k] = r.result.short;
    else if (!r.answer.ok) (out.refused ??= {})[k] = { code: String(r.answer.refused), why: r.answer.why };
  }
  return out;
}
/** 差の文字（P5c-2）：組でそろえた差。出せなければ「—」。日数は整数。 */
export const pairShown = (p: PairDiff | null | undefined, unit: string | number): string => (p ? signedDiff(p.a, p.b, unit) : "—");
/**
 * 表の差の欄（全体レビュー B2-08）：組が欠けていれば、その行の差の下に「N日で」と比べた日数を添える（差の欄の幅は広げない）。
 * 片側が「—」（下限 0）や「少なくとも」なのに差だけが「±0」と出て、「両年とも 0 日」と読まれないように。
 */
export const pairCell = (p: PairDiff | null | undefined, unit: string | number): { diff: string; diffNote?: string } =>
  p ? { diff: signedDiff(p.a, p.b, unit), ...(p.pairs < p.expected ? { diffNote: pairDaysText(p) } : {}) } : { diff: "—" };
/** 比べた日数の言葉（組が欠けたとき）：「364日で」。2/29（相手の無い日）を足していれば「364日と2/29で」（12/10 渡辺さん、画面で気づいた）。 */
export const pairDaysText = (p: PairDiff): string => `${p.pairs}日${p.only && [...p.only.a, ...p.only.b].some((x) => x.used) ? "と2/29" : ""}で`;
/** 組が欠けた項目の注記（P5c-2）：「前年との差は、両方の年に値のある日どうしで比べています（平均気温 28 日…／30 日）」。欠けが無ければ何も出さない。 */
export function PairNote({ pairs, keys, banded = false }: { pairs: Pairs; keys: StatKey[]; banded?: boolean }) {
  // 日数の名前は表の行と同じ countName（12/22 CNT-R12）。
  const nameOf = (k: StatKey) => (k === "rainDays" || k === "hot25" || k === "hot30" ? countName(k, banded) : PAIR_NAME[k]);
  const part = keys.flatMap((k) => {
    const p = pairs[k];
    return p && p.pairs < p.expected ? [{ k, p }] : [];
  });
  // 相手の無い日（2/29、暦の決まり 段 2・設計審査 L-03）：値が無くて入れなかった項目（項目ごと）。
  // わけは演算の答えから（資料不足は値があるので「値が無く」と言わない。再審査 3 回目 K4-05）。項目ごとに、資料不足か値が無いかで分けて言う。
  const noLeap = (why: string) => keys.filter((k) => pairs[k]?.only && [...pairs[k]!.only!.a, ...pairs[k]!.only!.b].some((x) => !x.used && (x.why ?? "absent") === why));
  const leapNote = [["insufficient", "が資料不足のため"], ["absent", "の値が無く"]].map(([w, say]) => (noLeap(w).length ? `2/29 は${noLeap(w).map(nameOf).join("・")}${say}、入れていません。` : "")).join("");
  if (!part.length) return leapNote ? <p className="chart-key-note">{leapNote}</p> : null;
  const of = part[0].p.expected;
  // 2/29 を足した項目があれば、「両方の年に値のある日どうし」だけではない（審査 L-03）。
  const withLeap = part.some(({ p }) => p.only && [...p.only.a, ...p.only.b].some((x) => x.used));
  return (
    <p className="chart-key-note">
      前年との差は、両方の年に値のある日どうし{withLeap ? "に 2/29 を足して" : "で"}比べています（{part.map(({ k, p }) => `${nameOf(k)} ${p.pairs} 日`).join("・")}／{of} 日）。{leapNote}
    </p>
  );
}

/** A legend's round bar (最高〜最低 の見本): 6 wide, its ends a full half-circle. */
const PILL_W = 6;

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
          {thisMonth && (
            <p className="chart-key-note month-scope-note">
              {md(days[days.length - 1])} までの {days.length}日です。今日（{md(today)}）は途中なので入れていません。
            </p>
          )}
          <RecentScopeNote text={scope} />
          {rc && <RecentNote rc={rc} />}
          <InsufficientNote list={a.insufficient} />
          {a.failed + b.failed > 0 && <p className="chart-key-note">記録を取れなかった日があります（{[a.failed ? `この月 ${a.failed}日` : "", b.failed ? `前年同曜日 ${b.failed}日` : ""].filter(Boolean).join("・")}）。欠けとして数えています。</p>}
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

/** Each day's 最高〜最低 as a round bar: the month filled (最高の色から最低の色へ), the year before outlined beside it. */
function MonthRange({ a, b, picked, days, focus, onFocus }: { a: (WeatherRow | null)[]; b: (WeatherRow | null)[]; picked?: ReadonlySet<string>; days?: string[] } & Scrub) {
  const ref = useRef<HTMLDivElement>(null);
  const w = useDrawnWidth(ref, [], 320);
  const H = 150;
  const PAD = { left: 24, right: 4, top: 6, bottom: 18 };
  const vals = [...a, ...b].flatMap((r) => [num(r?.max), num(r?.min)]).filter((v): v is number => v != null);
  if (!vals.length) return <div ref={ref} />;
  const lo = Math.floor(Math.min(...vals) / 5) * 5;
  const hi = Math.ceil(Math.max(...vals) / 5) * 5;
  const n = Math.max(a.length, b.length);
  const step = (w - PAD.left - PAD.right) / n;
  const bw = Math.min(SHAPE.range.maxWidth, step * 0.38);
  const x = (i: number) => PAD.left + step * (i + 0.5);
  const y = (v: number) => PAD.top + ((hi - v) / (hi - lo)) * (H - PAD.top - PAD.bottom);
  const ticks: number[] = [];
  for (let t = lo; t <= hi; t += hi - lo > 20 ? 10 : 5) ticks.push(t);
  const cap = (cx: number, mx: number, mn: number) => ({ x: cx - bw / 2, y: y(mx), width: bw, height: Math.max(bw, y(mn) - y(mx)), rx: bw / 2 });
  const dim = dimOf(picked, days);
  return (
    <div ref={ref}>
      <svg width={w} height={H} role="img" aria-label="日ごとの最高〜最低" className="month-scrub" {...scrubHandlers(PAD.left, step, n, onFocus)}>
        <defs>
          <linearGradient id="month-range" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={DATA.hot} />
            <stop offset="1" stopColor={DATA.cold} />
          </linearGradient>
        </defs>
        <PickedBands picked={picked} days={days} x={x} step={step} top={PAD.top} bottom={H - PAD.bottom} />
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} className="chart-grid" />
            <text x={PAD.left - 4} y={y(t) + 4} className="chart-tick" textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {Array.from({ length: n }, (_, i) => {
          const ra = a[i];
          const rb = b[i];
          return (
            <g key={i} opacity={dim(i) ? DIM : 1}>
              {num(rb?.max) != null && num(rb?.min) != null && <rect {...cap(x(i) + bw * 0.45, num(rb!.max)!, num(rb!.min)!)} fill="none" stroke="url(#month-range)" strokeWidth={1.1} opacity={0.7} />}
              {num(ra?.max) != null && num(ra?.min) != null && <rect {...cap(x(i) - bw * 0.45, num(ra!.max)!, num(ra!.min)!)} fill="url(#month-range)" />}
            </g>
          );
        })}
        <FocusGuide x={focus == null ? null : x(focus)} top={PAD.top} bottom={H - PAD.bottom} />
        {[1, 5, 10, 15, 20, 25, 30].filter((d) => d <= n).map((d) => (
          <text key={d} x={x(d - 1)} y={H - 4} className="chart-tick" textAnchor="middle">
            {d}
          </text>
        ))}
      </svg>
    </div>
  );
}

/** 肌感 by time band over the month: for each band, how many days fell in each step (the month above, the year before below). */
export function FeelMonth({ store, station, days, daysB }: { store: WeatherStore | null; station: string; days: string[]; daysB: string[] }) {
  const base = useContext(FeelContext);
  const scale = base.scale ?? 7;
  const steps = SCALE_STEPS[scale];
  const count = (ds: string[]) =>
    PARTS.map((_, pi) =>
      steps.map((_, si) =>
        ds.filter((d) => {
          const found = bandsFor(store, station, d, feelOn(store, station, d, base));
          const lv = found?.exact ? found.bands[pi]?.level : null;
          return lv != null && steps[si].of.includes(lv);
        }).length,
      ),
    );
  const a = count(days);
  const b = count(daysB);
  const bar = (c: number[], thin: boolean) => {
    const total = c.reduce((x, y) => x + y, 0);
    if (!total) return <span className={`month-feel-bar${thin ? " thin" : ""} empty`} />;
    return (
      <span className={`month-feel-bar${thin ? " thin" : ""}`}>
        {/* The days of each step written in it (not only in a title, #296). */}
        {c.map((k, i) => (k ? <i key={i} className="feel-fill" style={{ flex: k, ...feelFillLook(FEEL_SCALE_COLORS[scale][i]) } as CSSProperties} aria-label={`${steps[i].label} ${k}日`}>{k}</i> : null))}
      </span>
    );
  };
  return (
    <div className="month-feel">
      {PARTS.map((p, pi) => (
        <div key={p.id} className="month-feel-row">
          <span className="month-feel-name">{p.label}</span>
          <span className="month-feel-bars">
            {bar(a[pi], false)}
            {bar(b[pi], true)}
          </span>
        </div>
      ))}
      <p className="line-legend">
        {steps.map((s, i) => (
          <span key={s.label}>
            <i style={{ background: FEEL_SCALE_COLORS[scale][i], width: 10, height: 10, borderRadius: RADIUS.tick }} />
            {s.label}
          </span>
        ))}
      </p>
      <p className="chart-key-note">太い帯がこの月、細い帯が前の年の同じ月。帯の中の数字と長さはその段の日数。</p>
    </div>
  );
}

/** A month's number, big, with the year before's difference under it. */
/** `recent`：ここ5年との比べ（shared/recent.ts の recentCompare）。差が出せるときだけ「ここ5年 +0.5」の行を足す（無い物は出さない）。 */
/**
 * 概要のタイル（月・年）。a・b は見ている日々と前年同曜日の集計、k はその値。欠けのある値（P5c-1、案 A 12/9 渡辺さん）：
 * 下限は「少なくとも」（下限 0 は「—」）、札のある平均は値の下に札。前年との差は、どちらかに印があれば「—」。
 */
export function Tile({ name, a, b, k, unit, digits, color, note, recent, mark = false, pair, claims }: { name: string; a: MonthStats; b: MonthStats; k: StatKey; unit: string; digits: number; color: string; note?: string; recent?: RecentItem | null; mark?: boolean; pair?: PairDiff | null; claims?: { a: Claim; diff: Claim } }) {
  const value = a[k] as number | null;
  const lower = !!a.q[k]?.lower;
  const tag = overTag(a, k);
  // 段2 工程4（移すだけ）：主張を渡されたら（今は雨の合計だけ）、値と前年の差を主張の言葉で（src/claimWords.ts）。data-claim-* の鍵は
  // 試験と照らし合わせのためだけ（画面には出さない。12/14 意味の鍵の独立審査 MK-12：親が渡した主張を拾う）。
  // 主張があれば、差は主張だけから（読み込み中・組が足りないも「—」。印の無い値どうしの差に戻らない。12/14 意味の鍵の独立審査 T36）。
  const shown = claims ? claimValueParts(claims.a, digits) : value == null || (lower && value === 0) ? null : { lower, num: lower ? lowerText(value, digits) : formatNumber(value, digits) };
  const claimDiff = claims ? claimDiffText(claims.diff, digits) : undefined;
  return (
    <div className="month-tile" data-claim-value={claims && claimKeyText(claims.a.key)} data-claim-diff={claims && claimKeyText(claims.diff.key)}>
      <small>{name}</small>
      <b style={{ color }}>
        {shown === null ? (
          "—"
        ) : (
          <>
            {shown.lower && <span className="month-tile-lower">少なくとも </span>}
            {shown.num}
          </>
        )}
        <span className="unit">{unit}</span>
        {shown?.upper && <span className="month-tile-lower">以下</span>}
      </b>
      {tag && <span className="month-tile-tag">{tag}</span>}
      <em>
        {/* 前年の差：組でそろえた差を渡されたらそれ（P5c-2。組が欠けていれば「（N日で）」）、無ければ印の無い値どうし。
            桁はタイルの値と同じ（12/9 渡辺さん：雨 100mm に「前年 +99.5」と桁が違っていた。見えている数どうしの差、N9）。 */}
        {note ? `${note}・` : ""}前年 {claimDiff !== undefined ? claimDiff : pair !== undefined ? `${pairShown(pair, digits)}${pair && pair.pairs < pair.expected ? `（${pairDaysText(pair)}）` : ""}` : signedDiff(cmpOf(a, k), cmpOf(b, k), digits) || "—"}
      </em>
      {recent?.diff != null && (
        <em className="month-tile-normal">
          ここ5年 {signedDiff(recent.diff, 0, digits) || "±0"}
          {mark && <sup className="month-tile-mark">※</sup>}
        </em>
      )}
    </div>
  );
}

/**
 * 比べた期間（ER-11、2026-12-03 渡辺さん 案C）：上の数字（その日々）と「ここ5年」の比べ（終わった日だけ・2/29 を除く、DS-12）の
 * 日が違うとき、「ここ5年」に ※ を付け、下に1行で期間を言う。同じなら null（終わった月・年は何も足さない）。
 */
export function recentScope(shown: readonly string[], rc: RecentCompare | null, today: string): string | null {
  if (!rc || !rc.days.length) return null;
  const compared = new Set(rc.days);
  const left = shown.filter((d) => !compared.has(d));
  if (!left.length) return null;
  const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const span = rc.days.length > 1 ? `${md(rc.days[0])}〜${md(rc.days[rc.days.length - 1])} の${rc.days.length}日` : `${md(rc.days[0])} の1日`;
  const hasToday = left.includes(today);
  const leap = left.some((d) => d.slice(5) === "02-29");
  const notes = [hasToday ? "上の数字は今日の途中まで入っています" : null, leap ? "2/29 は比べに入れていません（相手の無い年があるため）" : null].filter(Boolean);
  return `※ ここ5年との比べは${hasToday ? `昨日まで（${span}）` : ` ${span}`}。${notes.length ? `${notes.join("。")}。` : ""}`;
}

/** 比べた期間の1行（recentScope）。 */
export function RecentScopeNote({ text }: { text: string | null }) {
  return text ? <p className="chart-key-note month-scope-note">{text}</p> : null;
}

/** 資料不足で計算から外した値（DS-10、ui-9）：数を言い、ⓘ に日付・項目。無ければ出さない。 */
export function InsufficientNote({ list }: { list: MonthStats["insufficient"] }) {
  if (!list.length) return null;
  const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  return (
    <InfoNote
      className="chart-key-note month-ins-note"
      more={
        <span className="recent-more">
          <span>足りない資料：</span>
          {list.map((x) => (
            <span key={`${x.date}-${x.key}`}>
              ・{md(x.date)} {INS_NAME[x.key] ?? x.key}：{INSUFFICIENT.label}
            </span>
          ))}
          <span>{INSUFFICIENT.note}</span>
        </span>
      }
    >
      {INSUFFICIENT.label}の値（{list.length}）は、平均・合計・日数・目立った日に入れていません。
    </InfoNote>
  );
}

/** 5年前までの同じ日々（取りに行く日）。 */
export const recentDays = (days: readonly string[]) => recentFetchDays([...days].sort(), RECENT_WEIGHTS.length, RECENT_LEAP);

/**
 * ここ5年との比べ（shared/recent.ts の recentCompare：月・年の概要と AI が同じ計算を読む）。
 * 比べるのは終わった日だけ（今日・先の日を除く。2/29 は、期間なら各年の暦どおりに入り、選んだ日々なら外す：ref.recent5@3）。
 * 項目ごとに、比べる日が全部そろった年だけ。読んでいる日があれば null。
 */
export function recentStats(store: WeatherStore | null, station: string, days: readonly string[], today: string, def?: ReferenceDef): RecentCompare | null {
  const rowOf = (d: string) => {
    const s = store?.getDay(station, d);
    if (!s || s.state === "empty") return undefined;
    return s.state === "ready" ? s.row : null;
  };
  const c = recentCompare(days, today, rowOf, def);
  return c && (c.temp.recent || c.rain.recent || c.sun.recent) ? c : null;
}
/**
 * ここ5年の 1 行の言葉（段 3c）：2/29 を外すと幅の言葉が変わる項目に「（2/29 を除くと…）」を添える。
 * 2/29 が比べに入らない期間（2 月の終わりを含まない）では、外した比べを作らない。
 */
export function recentLeanOf(store: WeatherStore | null, station: string, days: readonly string[], today: string, rc: RecentCompare | null): string[] {
  if (!rc) return [];
  const touches = days.some((d) => d.slice(5) >= "02-28" && d.slice(5) <= "03-01");
  return recentLean(rc, touches ? recentStats(store, station, days, today, RECENT_WITHOUT_2_29) : null);
}

/** AI のふりかえりに渡す、ここ5年の比べ（画面と同じ丸めた数）。 */
export function recentWire(c: RecentCompare): ReviewWire["recent"] {
  const one = (x: RecentItem) => (x.target != null && x.recent ? { v: roundTo(x.target, 3), base: roundTo(x.recent.v, 3), lo: x.recent.lo, hi: x.recent.hi, years: x.recent.years.length } : undefined);
  return { days: c.days.length, temp: one(c.temp), rain: one(c.rain), sun: one(c.sun) };
}

/** 「ここ5年」の出どころ：Weather Note の計算（気象庁の平年ではない）と、比べた日数・年ごとの値と重み（ⓘ）。 */
export function RecentNote({ rc }: { rc: RecentCompare }) {
  const y0 = +rc.days[0].slice(0, 4);
  const items = [
    { key: "temp", name: "平均気温", unit: "℃", x: rc.temp },
    { key: "rain", name: "雨", unit: "mm", x: rc.rain },
    { key: "sun", name: "日照", unit: "時間", x: rc.sun },
  ] as const;
  const cell = (x: RecentItem, k: number, d: number) => {
    const y = x.years.find((y) => y.k === k);
    const used = x.recent?.years.some((u) => u.k === k);
    return y?.v == null || !used ? "—" : formatNumber(y.v, d);
  };
  const sw = (x: RecentItem) => (x.recent ? `${x.recent.sw}` : "—");
  const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
  const span = rc.days.length > 1 ? `${md(rc.days[0])}〜${md(rc.days[rc.days.length - 1])}` : md(rc.days[0]);
  // 暦の箱（とびの無い日々、ref.recent5@3）：年ごとの日数（日数の違う年だけ、年の欄に添える。審査 L-02）。
  const mode = RECENT_LEAP;
  const boxes = mode === "calendar" && isContiguous(rc.days);
  const daysIn = (k: number) => recentDaysBack(rc.days, k, mode).length;
  return (
    <InfoNote
      className="chart-key-note month-normal-note"
      more={
        <span className="recent-more">
          <span>
            比べた日：{span}の{rc.days.length}日（{boxes ? "終わった日だけ。ほかの年も同じ期間の暦の日すべてで、2/29 のある年は 2/29 も入ります" : "終わった日だけ。今日と2/29は入れません"}）。
          </span>
          {rc.sun.scaledTo && <span>日照は、日数の違う年の合計を {rc.sun.scaledTo}日に直して比べています（下の表も直した値。2/29 のある年と無い年を同じ日数で比べるため）。</span>}
          <span>重みは {RECENT_WEIGHTS_TEXT}。1年だけの多い・少ないに引っぱられないよう、近い2年を同じ重さにしています。項目ごとに、比べた日が全部そろった年だけを使い、使えた年の重みの和で割ります（3年に満たなければ出しません）。</span>
          <span>ことばは、使えた年のいちばん低い年〜高い年の幅の中か外かで言います（5年では年ごとの揺れが大きく、決まった ℃ の境目では言いすぎるため）。</span>
          <span className="recent-table" role="table" aria-label="ここ5年の年ごとの値と重み">
            <span role="row" className="recent-row head">
              <span role="columnheader">年</span>
              <span role="columnheader">重み</span>
              {items.map((it) => (
                <span role="columnheader" key={it.key}>
                  {it.name}
                </span>
              ))}
            </span>
            {RECENT_WEIGHTS.map((w, i) => (
              <span role="row" key={i} className="recent-row">
                <span role="cell">
                  {y0 - (i + 1)}
                  {daysIn(i + 1) !== rc.days.length && <small>（{daysIn(i + 1)}日）</small>}
                </span>
                <span role="cell">
                  <span className="recent-w" style={{ ["--w" as string]: `${(w / Math.max(...RECENT_WEIGHTS)) * 100}%` }} />
                  {w}
                </span>
                {items.map((it) => (
                  <span role="cell" key={it.key}>
                    {cell(it.x, i + 1, RECENT_DIGITS[it.key])}
                    {it.unit}
                  </span>
                ))}
              </span>
            ))}
            <span role="row" className="recent-row foot">
              <span role="cell">分母</span>
              <span role="cell" />
              {items.map((it) => (
                <span role="cell" key={it.key}>
                  {sw(it.x)}
                  {it.x.recent ? `（${yearsWord(it.x.recent.years.length)}）` : ""}
                </span>
              ))}
            </span>
          </span>
        </span>
      }
    >
      ここ5年は Weather Note の計算：去年から5年前までの同じ日々を、近い年を少し重くして平均（気温は平均、雨・日照は合計）。気象庁の平年ではありません。
    </InfoNote>
  );
}

const WEEK = ["月", "火", "水", "木", "金", "土", "日"];
/** The month as a calendar: each day its weather, 最高／最低, its 肌感 band and its rain. */
function MonthCalendar({
  store,
  station,
  days,
  rows,
  picked,
  onPick,
  typhoons,
}: {
  store: WeatherStore | null;
  station: string;
  days: string[];
  rows: (WeatherRow | null)[];
  /** Choosing days: the chosen ones, and a call with the days a tap chooses (a day, a week, a weekday). */
  picked?: ReadonlySet<string>;
  onPick?: (days: string[]) => void;
  /** 台風の日: the days the station lay inside a typhoon's 強風域 / 暴風域. */
  typhoons?: Map<string, TyphoonDay>;
}) {
  const lead = (new Date(`${days[0]}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday first
  const cells: (string | null)[] = [...Array.from({ length: lead }, () => null), ...days];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, k) => cells.slice(k * 7, k * 7 + 7));
  const pickable = !!onPick;
  const press = useDaySummaryPress();
  const on = (ds: string[]) => ds.length > 0 && ds.every((d) => picked?.has(d));
  const day = (d: string) => {
    const i = days.indexOf(d);
    const r = rows[i];
    const mx = num(r?.max);
    const mn = num(r?.min);
    const rain = num(r?.rain);
    const chosen = picked?.has(d);
    const body = (
      <>
        <span className={`month-cal-date tone-${dayTone(d)}`}>{+d.slice(8)}</span>
        <span className="month-cal-icon">{r ? <DayWeatherIcon row={r} station={station} size={18} /> : null}</span>
        <span className="month-cal-temp">
          <i style={{ color: DATA.hot }}>{mx == null ? "—" : formatNumber(mx, 0)}</i>
          <i style={{ color: DATA.cold }}>{mn == null ? "—" : formatNumber(mn, 0)}</i>
        </span>
        <span className="month-cal-feel">
          <FeelBar store={store} station={station} date={d} />
        </span>
        <span className="month-cal-rain">{rain != null && meets(TH.calendarRainShown, rain) ? formatNumber(rain, 0) : ""}</span>
        {typhoons?.get(d)?.gale && (
          // 台風: outlined inside the 強風域, filled inside the 暴風域 (as the 強風／暴風 tag on the table).
          <span className={`month-cal-ty${typhoons.get(d)!.violent ? " violent" : ""}`} title={`台風${typhoons.get(d)!.storm.number}号 ${typhoons.get(d)!.violent ? "暴風域" : "強風域"}`}>
            台
          </span>
        )}
      </>
    );
    return pickable ? (
      // A long press opens the day's summary (#176, as everywhere a day's picture is), beside 前年同曜日.
      <button key={d} className={`month-cal-day${chosen ? " picked" : picked?.size ? " muted" : ""}`} onClick={() => onPick!([d])} aria-pressed={!!chosen} {...summaryAttr(d, sameWeekdayBack(d))}>
        {body}
      </button>
    ) : (
      <div key={d} className="month-cal-day">
        {body}
      </div>
    );
  };
  return (
    <div className={`month-cal${pickable ? " pickable" : ""}`} {...press}>
      {pickable && (
        <button className={`month-cal-pick corner${picked?.size ? "" : " on"}`} onClick={() => onPick!(picked?.size ? [...picked] : [])} aria-label="選んだ日をすべて外す">
          全
        </button>
      )}
      {WEEK.map((w, i) => {
        const col = weeks.map((wk) => wk[i]).filter((d): d is string => d != null);
        const cls = `month-cal-head${i === 5 ? " tone-saturday" : i === 6 ? " tone-holiday" : ""}`;
        return pickable ? (
          <button key={w} className={`${cls} month-cal-pick${on(col) ? " on" : ""}`} onClick={() => onPick!(col)} aria-label={`${w}曜日をまとめて選ぶ`} aria-pressed={on(col)}>
            {w}
          </button>
        ) : (
          <span key={w} className={cls}>
            {w}
          </span>
        );
      })}
      {weeks.map((wk, k) => {
        const ds = wk.filter((d): d is string => d != null);
        return (
          <Fragment key={k}>
            {pickable && (
              <button className={`month-cal-pick week${on(ds) ? " on" : ""}`} onClick={() => onPick!(ds)} aria-label={`${k + 1}週目をまとめて選ぶ`} aria-pressed={on(ds)}>
                {k + 1}
                <small>週</small>
              </button>
            )}
            {wk.map((d, i) => (d ? day(d) : <span key={`e${k}-${i}`} />))}
          </Fragment>
        );
      })}
    </div>
  );
}


function RangeLegend({ now, then }: { now: string; then: string }) {
  return (
    <p className="line-legend">
      <span>
        <svg className="line-sample" width="10" height="14" aria-hidden>
          <rect x="2" y="1" width={PILL_W} height="12" rx={PILL_W / 2} fill={DATA.hot} />
        </svg>
        {now}
      </span>
      <span>
        <svg className="line-sample" width="10" height="14" aria-hidden>
          <rect x="2" y="1" width={PILL_W} height="12" rx={PILL_W / 2} fill="none" stroke={DATA.hot} strokeWidth={1.4} opacity={0.8} />
        </svg>
        {then}
      </span>
    </p>
  );
}


// ---- 日ごとのグラフ（項目を選ぶ） ------------------------------------------------------------------
type MonthMetricId = "temp" | "rain" | "sun" | "humidity" | "wind" | "pressure" | "daylight";
interface MonthMetric {
  id: MonthMetricId;
  label: string;
  key: string;
  unit: string;
  tone: keyof typeof DATA;
  /** bar: an amount from 0 (rain, sunshine); line: a level (humidity, wind, pressure). */
  kind: "bar" | "line";
  zero: boolean;
}
const MONTH_METRICS: MonthMetric[] = [
  { id: "temp", label: "気温", key: "max", unit: "℃", tone: "hot", kind: "line", zero: false },
  { id: "rain", label: "降水", key: "rain", unit: "mm", tone: "rain", kind: "bar", zero: true },
  { id: "sun", label: "日照", key: "sun", unit: "h", tone: "sun", kind: "bar", zero: true },
  { id: "humidity", label: "湿度", key: "humidity", unit: "%", tone: "humidity", kind: "line", zero: false },
  { id: "wind", label: "風速", key: "wind", unit: "m/s", tone: "wind", kind: "line", zero: true },
  { id: "pressure", label: "気圧", key: "pressure", unit: "hPa", tone: "pressure", kind: "line", zero: false },
  // 日の出・日の入り: worked out from the date and the station (shared/dayParts), not recorded.
  { id: "daylight", label: "日の長さ", key: "daylen", unit: "h", tone: "sun", kind: "line", zero: false },
];

/** 日の出・日の入り of a day (minutes JST) and the day's length (h), as rows the month's graphs read. */
const sunRow = (d: string, station: string) => {
  const e = dayEdges(d, station);
  return { date: d, rise: e.rise, set: e.set, daylen: (e.set - e.rise) / 60 } as unknown as WeatherRow;
};
/** 6:05 from minutes. */
const hm = (min: number | null) => (min == null ? "—" : `${Math.floor(Math.round(min) / 60)}:${String(Math.round(min) % 60).padStart(2, "0")}`);
/** 11時間53分 from minutes. */
const hLong = (min: number) => `${Math.floor(Math.round(min) / 60)}時間${String(Math.round(min) % 60).padStart(2, "0")}分`;

/** The chosen days, a faint band behind each (what the numbers above are of). */
function PickedBands({ picked, days, x, step, top, bottom }: { picked?: ReadonlySet<string>; days?: string[]; x: (i: number) => number; step: number; top: number; bottom: number }) {
  if (!picked?.size || !days) return null;
  return (
    <g className="month-picked-bands">
      {days.map((d, i) => (picked.has(d) ? <rect key={d} x={x(i) - step / 2} y={top} width={step} height={bottom - top} rx={SHAPE.bar.radius} /> : null))}
    </g>
  );
}

/** A month of one item: amounts as bars (the month filled, the year before outlined), levels as lines (solid, dashed). */
function MonthSeries({ m, a, b, picked, days, focus, onFocus }: { m: MonthMetric; a: (WeatherRow | null)[]; b: (WeatherRow | null)[]; picked?: ReadonlySet<string>; days?: string[] } & Scrub) {
  const ref = useRef<HTMLDivElement>(null);
  const w = useDrawnWidth(ref, [], 320);
  const H = 160;
  // The unit sits above the axis, clear of the top tick.
  const PAD = { left: 30, right: 4, top: 18, bottom: 18 };
  const va = a.map((r) => num(r?.[m.key]));
  const vb = b.map((r) => num(r?.[m.key]));
  const vals = [...va, ...vb].filter((v): v is number => v != null);
  if (!vals.length) return <div ref={ref} className="month-empty">この月の値がありません</div>;
  const nice = niceTicks(m.zero ? 0 : Math.min(...vals), Math.max(...vals, m.zero ? 1 : -Infinity), 4);
  const lo = m.zero ? 0 : nice.lo;
  const hi = nice.hi;
  const n = Math.max(a.length, b.length);
  const step = (w - PAD.left - PAD.right) / n;
  const x = (i: number) => PAD.left + step * (i + 0.5);
  const y = (v: number) => PAD.top + ((hi - v) / (hi - lo || 1)) * (H - PAD.top - PAD.bottom);
  const color = DATA[m.tone];
  const path = (vs: (number | null)[]) => {
    let d = "";
    let pen = false;
    vs.forEach((v, i) => {
      if (v == null) pen = false;
      else {
        d += `${pen ? "L" : "M"}${x(i)},${y(v)}`;
        pen = true;
      }
    });
    return d;
  };
  const la = lineLook("target", color);
  const lb = lineLook("compare", color);
  const bw = Math.min(SHAPE.range.maxWidth, step * 0.38);
  const dim = dimOf(picked, days);
  const anyPicked = !!picked?.size;
  return (
    <div ref={ref}>
      <svg width={w} height={H} role="img" aria-label={`日ごとの${m.label}`} className="month-scrub" {...scrubHandlers(PAD.left, step, n, onFocus)}>
        <PickedBands picked={picked} days={days} x={x} step={step} top={PAD.top} bottom={H - PAD.bottom} />
        {nice.ticks
          .filter((t) => t >= lo && t <= hi)
          .map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} className="chart-grid" />
              <text x={PAD.left - 4} y={y(t) + 4} className="chart-tick" textAnchor="end">
                {tickLabel(t)}
              </text>
            </g>
          ))}
        <text x={2} y={10} className="chart-unit">
          {m.unit}
        </text>
        {m.kind === "bar" ? (
          <>
            {vb.map((v, i) => (v != null && v > 0 ? <path key={`b${i}`} d={barPath(x(i) + bw * 0.05, y(v), bw * 0.9, y(0) - y(v))} {...barLook("compare", color)} opacity={(dim(i) ? DIM : 1) * barLook("compare", color).opacity} /> : null))}
            {va.map((v, i) => (v != null && v > 0 ? <path key={`a${i}`} d={barPath(x(i) - bw * 0.95, y(v), bw * 0.9, y(0) - y(v))} {...barLook("target", color)} opacity={dim(i) ? DIM : 1} /> : null))}
          </>
        ) : (
          <>
            {/* With days chosen, the lines step back and the chosen days stand as dots on them. */}
            <path d={path(vb)} fill="none" stroke={lb.stroke} strokeWidth={lb.strokeWidth} strokeDasharray={lb.strokeDasharray} opacity={lb.opacity * (anyPicked ? DIM : 1)} strokeLinejoin="round" />
            <path d={path(va)} fill="none" stroke={la.stroke} strokeWidth={la.strokeWidth} opacity={la.opacity * (anyPicked ? DIM : 1)} strokeLinejoin="round" strokeLinecap="round" />
            {anyPicked &&
              va.map((v, i) =>
                v != null && !dim(i) ? (
                  <g key={`p${i}`}>
                    {vb[i] != null && <circle cx={x(i)} cy={y(vb[i]!)} r={2.4} fill="var(--surface-inset)" stroke={color} opacity={0.8} />}
                    <circle cx={x(i)} cy={y(v)} r={3} fill={color} />
                  </g>
                ) : null,
              )}
          </>
        )}
        <FocusGuide x={focus == null ? null : x(focus)} top={PAD.top} bottom={H - PAD.bottom} />
        {[1, 5, 10, 15, 20, 25, 30].filter((d) => d <= n).map((d) => (
          <text key={d} x={x(d - 1)} y={H - 4} className="chart-tick" textAnchor="middle">
            {d}
          </text>
        ))}
      </svg>
    </div>
  );
}

/** The legend of the month's graph, in its own marks: round bars, amount bars or lines. */
function MonthLegend({ kind, color, now, then }: { kind: "range" | "bar" | "line"; color: string; now: string; then: string }) {
  if (kind === "range") return <RangeLegend now={now} then={then} />;
  return (
    <p className="line-legend">
      <span>
        {kind === "bar" ? <BarSample day="target" color={color} /> : <LineSample day="target" color={color} />}
        {now}
      </span>
      {then && (
        <span>
          {kind === "bar" ? <BarSample day="compare" color={color} /> : <LineSample day="compare" color={color} />}
          {then}
        </span>
      )}
    </p>
  );
}

// ---- なぞって日を読む ------------------------------------------------------------------------------
/** Unchosen days, when some are chosen: drawn at this strength (still there, a step back). */
const DIM = 0.3;
const dimOf = (picked?: ReadonlySet<string>, days?: string[]) => (i: number) => !!picked?.size && !!days && !picked.has(days[i]);

interface Scrub {
  /** The day read in the card above (its index), drawn as a guide. */
  focus?: number | null;
  /** A finger (or the mouse) on the graph: the day under it. */
  onFocus?: (i: number) => void;
}

/**
 * Sideways along the graph, the card above reads the day under the finger (as the daily graph's
 * long press does; here the graph does not pan, so a touch reads at once). Up and down still scroll.
 */
function scrubHandlers(left: number, step: number, n: number, onFocus?: (i: number) => void) {
  if (!onFocus) return {};
  const at = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onFocus(Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left - left) / step))));
  };
  return {
    onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      at(e);
    },
    onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.pointerType === "mouse" || e.buttons) at(e);
    },
  };
}

function FocusGuide({ x, top, bottom }: { x: number | null; top: number; bottom: number }) {
  return x == null ? null : <line x1={x} x2={x} y1={top} y2={bottom} className="guide-v" />;
}

/** The day's card over the month's graph: its values beside the same date a year before. */
/**
 * 月の「日ごと」の日のカードの 1 行（値・値・差）。資料不足（気象庁の表の「]」）の値は「]」を添えて出し、
 * 差は出さない（DS-10。比べる表・グラフの読み取りの表と同じ、12/12 渡辺さん。段1 完了審査 F-05）。
 */
export function dayCardRow(label: string, key: string, unit: string, color: string, a: WeatherRow | null, b: WeatherRow | null): ReadoutRow {
  const va = num(a?.[key]);
  const vb = num(b?.[key]);
  const d = unit === "%" || unit === "hPa" ? 0 : 1;
  const insA = seriesInsufficient(a, key);
  const insB = seriesInsufficient(b, key);
  const cell = (v: number | null, ins: boolean) => withInsufficientMark(v == null ? "—" : formatNumber(v, d), ins);
  return { key, label, unit, color, a: cell(va, insA), b: cell(vb, insB), diff: insA || insB ? "" : signedDiff(va, vb, unit) };
}
function DayCard({ m, date, dateB, a, b, station, parts, missing }: { m: MonthMetric | null; date: string; dateB: string | null; a: WeatherRow | null; b: WeatherRow | null; station: string; parts: ReadonlySet<SunBandId> | null; missing?: { a?: BandDay["missing"]; b?: BandDay["missing"] } }) {
  const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
  // 段2（移すだけ）：最高・最低・雨の欄は日の主張から（資料不足の「]」も主張の印から）。差は今までどおり dayCardRow。主張は地点と帯つき（MK-04）。
  const keys: string[] = [];
  const one = (label: string, key: string, unit: string, color: string): ReadoutRow => {
    const r = claimCardRow(dayCardRow(label, key, unit, color, a, b), a, b, { place: station, bands: parts, missing }); // 帯の値にしなかったわけも（MK-03 の残り）
    return (keys.push(...[r.claims?.a, r.claims?.b].flatMap((c) => (c ? [claimKeyText(c.key)] : []))), a && tap(`month.dayCard.${a.date}.${key}`, a, r.claims?.a), b && tap(`month.dayCard.${b.date}.${key}`, b, r.claims?.b), r);
  };
  const time = (label: string, key: string, color: string, long = false): ReadoutRow => {
    const va = num(a?.[key]);
    const vb = num(b?.[key]);
    // h:mm in the card (the long 11時間53分 does not fit beside its comparison).
    const f = (v: number | null) => (v == null ? "—" : hm(long ? v * 60 : v));
    const dm = va == null || vb == null ? null : Math.round((va - vb) * (long ? 60 : 1));
    return { key, label, unit: "", color, a: f(va), b: f(vb), diff: dm == null ? "" : dm === 0 ? "±0分" : `${dm > 0 ? "+" : "−"}${Math.abs(dm)}分` };
  };
  const rows =
    m == null
      ? [one("最高", "max", "℃", DATA.hot), one("最低", "min", "℃", DATA.cold)]
      : m.id === "daylight"
        ? [time("日の出", "rise", DATA.sun), time("日の入り", "set", DATA.sun), time("日の長さ", "daylen", DATA.sun, true)]
        : [one(m.label, m.key, m.unit, DATA[m.tone])];
  // 日付は列に、題は曜日だけ（360 幅に日付は入らない）。data-claim-day の鍵は試験と照らし合わせのためだけ（画面には出さない）。
  const dates = { a: md(date), b: dateB ? `’${dateB.slice(2, 4)}/${md(dateB)}` : undefined };
  return <div style={{ display: "contents" }} data-claim-day={keys.join(" ")}><GraphReadout title={`${dowName(date)}曜日`} unit="" dates={dates} rows={rows} /></div>;
}
const dowName = (d: string) => WEEK[(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7];

// ---- 月のレポート（まとめ） ---------------------------------------------------------------------------
/** 旬の表の列（項目・桁・色）。 */
const THIRD_COLS = [["max", 1, DATA.hot], ["min", 1, DATA.cold], ["rain", 0, DATA.rain], ["sun", 0, DATA.sun]] as const;
const THIRDS: [string, number, number][] = [
  ["上旬", 1, 10],
  ["中旬", 11, 20],
  ["下旬", 21, 31],
];

/**
 * The month as a report: the thirds of the month (上旬・中旬・下旬) beside 前年同曜日, then a few lines per
 * topic (気温, 雨と日差し, 目立った日, 日の出・日の入り). 曜日 and 肌感 have their own pages.
 */
export function MonthReport({
  store,
  station,
  days,
  daysB,
  parts,
  mo,
  moB,
  picked,
  standouts,
  typhoons,
  typhoonsB,
  typhoonKnown,
}: {
  store: WeatherStore | null;
  station: string;
  days: string[];
  /** 比べる日（前年同曜日、days と同じ数・同じ順。旬の組は日付で引く：M-02）。 */
  daysB: string[];
  parts: ReadonlySet<SunBandId> | null;
  /** 上の表と同じ集計（親の statsOf の答え。12/21 CNT-R10：ここで数え直さない）。行・日数・日ごとの成立はここから。 */
  mo: MonthStats;
  moB: MonthStats;
  picked: boolean;
  standouts: string[];
  /** 台風の日 of the month and of 前年同曜日, by date. */
  typhoons: Map<string, TyphoonDay>;
  typhoonsB: Map<string, TyphoonDay>;
  /** Whether the best track could be read, and what is known (null while reading). */
  typhoonKnown: { none: boolean; record: TyphoonRecord | null } | null;
}) {
  const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
  // 観測の行だけ（statsOf の observed、CNT-R02）。資料不足の値も外す（DS-10。statsOf と同じ：P5b、意味修正）。
  const [rows, rowsB] = [mo.observed, moB.observed];
  const val = (r: WeatherRow | null, k: string) => (isInsufficient(r, k) ? null : num(r?.[k]));
  // 旬の値と前年同曜日との差（M-02、P5b の続き）：月の表と同じ入口を通す。値は statsOf（欠けた日があれば「少なくとも」、
  // 読み込み中は「—」）、差は pairsOf（前年同曜日の日を日付で組にし、両側に値のある日どうし。欠けた組があれば「N日で」）。
  const thirds = THIRDS.map(([name, lo, hi]) => {
    const idx = days.flatMap((d, i) => (+d.slice(8) >= lo && +d.slice(8) <= hi ? [i] : []));
    const tDays = idx.map((i) => days[i]);
    const tDaysB = idx.map((i) => daysB[i]);
    const st = statsOf(store, station, tDays, parts);
    const pr = pairsOf(store, station, tDays, tDaysB, parts);
    // 文（いちばん雨の多かった旬）が使う合計：そろったときだけ（下限・読み込み中は使わない）。
    return { name, n: tDays.length, st, pr, rain: tDays.length ? cmpOf(st, "rain") : null };
  });
  const f0 = (v: number | null) => (v == null ? "—" : formatNumber(v, 0));

  // 気温：上旬から下旬への向きの文（「下がった」「大きな変化はなかった」）は言わない（12/9 渡辺さん、統計の相談）。
  // 1℃ は 10 日の平均の偶然の揺れの中の見込みで、季節の進みで予想される変化。「変化はなかった」は差が無い証拠のように読める。
  // 旬の値は上の表の数で見せる。ここ5年の同じ時期の変わり方（物差し）を数えたら、それと並べる形で戻す。
  // 夏日・晴れの日は月の数と同じ入口（台帳の意味）で数える（12/20：前はここで自前に数えていて、月のタイルと 2 つの数え方があった）。
  const counted = (s: MonthStats, k: "hot25" | "sunnyDays") => !s.loading && !s.q[k]?.lower;
  const nDays = (s: MonthStats, k: "hot25" | "sunnyDays") => (counted(s, k) ? `${s[k]}日` : s[k] ? `少なくとも ${s[k]}日` : "—");
  const cPrev = (k: "hot25" | "sunnyDays", lead: string, tail = "") => (counted(moB, k) ? `${lead}${moB[k]}日${tail}` : "");
  const spread = rows.map((r, i) => ({ d: days[i], v: val(r, "max") != null && val(r, "min") != null ? val(r, "max")! - val(r, "min")! : null })).filter((x) => x.v != null) as { d: string; v: number }[];
  const bigSpread = spread.filter((x) => meets(TH.wideRangeDay, x.v)).length;
  // 欠けた日（最高か最低が無い・資料不足）があれば「少なくとも」（P5c-1 と同じ。12/12 意味修正）。
  const spreadWhole = spread.length === days.length;

  // 雨と日差し: the longest wet and sunny runs, the wettest third.
  // 続いた日数と「雨の日はなかった」は、日数と同じ日ごとの成立・不成立・不明から（12/21 外部レビュー CNT-R02：前は予報の行も
  // 判定して、日数は「少なくとも 1日」なのに「3日続いた」と言えた）。不明の日（予報の行・欠け・資料不足）は続きを切り、最長は下限。
  const statesOf = (k: "rainDays" | "sunnyDays"): DayState[] => mo.states[k] ?? days.map((t) => ({ t, state: null })); // 答えが無ければ全部不明
  const wet = longestRun(statesOf("rainDays"));
  const sunny = longestRun(statesOf("sunnyDays"));
  const rainKnown = statesOf("rainDays").filter((x) => x.state !== null).length;
  // 時間帯で絞ったときは 1 日全体の用語を使わず、線で言う（CNT-R03、表の countName と同じ）。
  const banded = parts != null;
  const rainSubj = banded ? `選んだ時間帯に${TH.rainDay.value}mm以上の雨があった日` : `雨（${TH.rainDay.value}mm以上）`;
  const rainWord = banded ? rainSubj : `雨（${TH.rainDay.value}mm以上）の日`;
  const hotSubj = banded ? `選んだ時間帯に${TH.summerDay.value}℃以上になった日は` : `夏日（${TH.summerDay.value}℃以上）は`;
  const sunSubj = banded ? `選んだ時間帯の日照が${TH.sunnyDay.value}時間以上の日は` : `日照 ${TH.sunnyDay.value}時間以上の晴れの日は`;
  const spreadSubj = banded ? `選んだ時間帯の寒暖差が ${TH.wideRangeDay.value}℃以上の日が` : `寒暖差 ${TH.wideRangeDay.value}℃以上の日が`;
  // いちばん雨の多かった旬（統計の相談 12/9）：3 つの旬が全部終わった月だけ（途中の旬・選んだ日は比べの相手にならない）。
  // 旬は気象庁の取り決めの区切りで、合計どうしで比べる。日数の違う旬（下旬 8〜11 日）は日数を添える。
  const last = days.at(-1);
  const monthDone = !picked && last != null && addDays(last, 1).slice(5, 7) !== last.slice(5, 7) && days.length === +last.slice(8);
  const byRain = [...thirds].sort((x, y) => (y.rain ?? 0) - (x.rain ?? 0));
  // 見せる桁（mm の整数）で 2 つ目と同じなら「いちばん」と言わない（12/12 意味修正：同じ量の旬から 1 つを選ばない）。
  const wettest = monthDone && thirds.every((t) => t.rain != null) && f0(byRain[0].rain) !== f0(byRain[1].rain) ? byRain[0] : null;
  const thirdDays = (name: string) => THIRDS.filter(([n]) => n === name).map(([, lo, hi]) => days.filter((d) => +d.slice(8) >= lo && +d.slice(8) <= hi).length)[0] ?? 0;

  // 強風・暴風 (shared/storm.ts, the marks on the table): the days that reached them.
  // 品質を見た 3 値（shared/storm.ts の stormDays、12/13 完了審査 R1-01・02）：資料不足の値で成立させない。判定できない日
  // （成立せず、片方でも値が無い・資料不足）が残れば日数は下限（M-01、DS-10 の 3：0 日・否定はそろったときだけ）。
  const [stA, stB] = [stormDays(rows), stormDays(rowsB)];
  const storms = stA.n;
  const stormsB = stB.n;
  // 台風の日数（tyStorm）は下で決まるので、文は呼んだときに作る。
  const stormLine = () => {
    const [wa, wb] = [stA.whole, stB.whole];
    if (!storms && !(stormsB && wb)) return "";
    const a = wa ? `${storms}日` : storms ? `少なくとも ${storms}日` : "取れた日の中では無し";
    return `強風・暴風（風の目安）の日は ${a}${storms && tyStorm ? `（うち台風 ${tyStorm}日）` : ""}${wb ? `、前年同曜日は ${stormsB}日` : ""}。`;
  };

  // 台風: each typhoon of the (chosen) days — its days inside the 強風域 / 暴風域, or only near (within
  // 500 km), the nearest it came and its pressure then — and how many 強風・暴風 days were its.
  const byStorm = (m: Map<string, TyphoonDay>, ds: string[]) => {
    const by = new Map<string, TyphoonDay[]>();
    for (const d of ds) {
      const t = m.get(d);
      if (t) by.set(t.storm.id, [...(by.get(t.storm.id) ?? []), t]);
    }
    return [...by.values()];
  };
  const span = (ts: TyphoonDay[]) => (ts.length > 1 ? `${md(ts[0].date)}〜${md(ts[ts.length - 1].date)}` : md(ts[0].date));
  // 域のいちばん強い段・いちばん近づいたとき・その文は shared/typhoon.ts の正本で（P3、移すだけ）。
  const areaOf = (ts: TyphoonDay[]) => zoneName(strongestZone(ts.map(zoneLevelOf)));
  const tyLine = (ts: TyphoonDay[]) => {
    const inside = ts.filter((t) => t.gale);
    const near = nearestOf(ts, (t) => t.nearestKm)!;
    const area = areaOf(ts);
    return `台風${ts[0].storm.number}号：${span(inside.length ? inside : ts)} ${area ? `${area}に入った` : "近づいた（域の外）"}（${nearestText(near.nearestKm, near.pressure)}）。`;
  };
  const tys = byStorm(typhoons, days);
  const tysB = byStorm(typhoonsB, days.map((d) => sameWeekdayBack(d)));
  const tyStorm = rows.filter((r, i) => ["strong", "storm"].includes(String(stormDayOf(r))) && typhoons.get(days[i])?.gale).length;
  // Not read, or days no source reaches yet (up to the last day with a record): say so, not "no typhoon".
  // 台風の記録が届いたかは観測か予報かに依らない：元の行で（12/22 CNT-R13）。
  const recorded = days.filter((_, i) => mo.rows[i]);
  const gaps = typhoonKnown?.record && recorded.length ? unknownStretches(typhoonKnown.record, recorded[0], recorded[recorded.length - 1]) : [];
  const tyUnknown = typhoonKnown?.none
    ? "台風の進路データが読めないため、台風の日は出せません。"
    : gaps.length
      ? `${gaps.map((g) => (g.from === g.to ? md(g.from) : `${md(g.from)}〜${md(g.to)}`)).join("・")}の台風は、まだ記録に入っていません。`
      : "";
  const xmlRange = typhoonKnown?.record?.ranges.find((x) => x.source === "xml");
  const tySource =
    typhoonKnown?.record && recorded.length && xmlRange && usesTelegrams(typhoonKnown.record, recorded[0], recorded[recorded.length - 1])
      ? `出典：気象庁（ベストトラック、${md(xmlRange.from)}からは当時の発表＝防災情報XML）。強風域・暴風域に入ったかは Weather Note の判定。`
      : "出典：気象庁（ベストトラック）。強風域・暴風域に入ったかは Weather Note の判定。";
  const tyLines =
    tys.length || tysB.length
      ? [
          ...tys.map(tyLine),
          tysB.length ? `前年同曜日は ${tysB.map((ts) => `台風${ts[0].storm.number}号（${areaOf(ts) ?? "近づいただけ"}）`).join("・")}。` : "前年同曜日は台風なし。",
          tyUnknown,
          tySource,
        ]
      : tyUnknown
        ? [tyUnknown]
        : [];

  // 日の出・日の入り: from the first day to the last, and how far the light moved (worked out, not recorded).
  const edges = days.map((d) => dayEdges(d, station));
  const sunLines: string[] = [];
  if (edges.length) {
    const e0 = edges[0];
    const e1 = edges[edges.length - 1];
    const len = (e: { rise: number; set: number }) => e.set - e.rise;
    const dl = Math.round(len(e1) - len(e0));
    const first = md(days[0]);
    const lastD = md(days[days.length - 1]);
    if (edges.length > 1) {
      sunLines.push(`日の出は ${hm(e0.rise)}（${first}）→ ${hm(e1.rise)}（${lastD}）、日の入りは ${hm(e0.set)} → ${hm(e1.set)}。`);
      sunLines.push(`日の長さは ${hLong(len(e0))} → ${hLong(len(e1))}（${dl >= 0 ? "+" : "−"}${Math.abs(dl)}分）。`);
    } else sunLines.push(`日の出 ${hm(e0.rise)}、日の入り ${hm(e0.set)}、日の長さ ${hLong(len(e0))}（${first}）。`);
    sunLines.push("日の出入りは日付と場所からの計算値（記録ではない）。");
  }

  const allLines: [string, string[]][] = [
    [
      "気温",
      [
        `${hotSubj} ${nDays(mo, "hot25")}${cPrev("hot25", "、前年同曜日は ")}。`,
        bigSpread ? `${spreadSubj} ${spreadWhole ? "" : "少なくとも "}${bigSpread}日。` : "",
      ],
    ],
    [
      "雨と日差し",
      [
        // 雨の文（M-01、DS-10 の 3）：「雨の日はなかった」と、いちばん多かった旬は、雨の値が全部の日にそろったときだけ。
        // 欠けがあれば、続いた日数は「少なくとも」、雨の日が見つからなければ「取れた N 日の中では」と範囲を言う。読めた日が無ければ言わない。
        // 晴れの続いた日数も同じ（日照の欠けた日が晴れなら、もっと続いていたかもしれない。12/13 完了審査 R1-03・F-01、渡辺さん J3）。
        wet.exact && rainKnown > 0
          ? wet.n
            ? `${rainSubj}がいちばん続いたのは ${wet.n}日（${md(wet.from)}${wet.n > 1 ? `〜${md(wet.to)}` : ""}）。${wettest ? `雨がいちばん多かったのは${wettest.name}（${thirdDays(wettest.name) === 10 ? "" : `${thirdDays(wettest.name)}日で `}${f0(wettest.rain)}mm）。` : ""}`
            : banded ? `${rainSubj}はなかった。` : "雨の日はなかった。"
          : wet.n
            ? `${rainSubj}がいちばん続いたのは 少なくとも ${wet.n}日（${md(wet.from)}${wet.n > 1 ? `〜${md(wet.to)}` : ""}）。`
            : rainKnown
              ? `取れた ${rainKnown}日の中では、${rainWord}はなかった。`
              : "",
        `${sunSubj} ${nDays(mo, "sunnyDays")}${cPrev("sunnyDays", "（前年同曜日 ", "）")}${sunny.n > 1 ? `、いちばん続いたのは ${sunny.exact ? "" : "少なくとも "}${sunny.n}日（${md(sunny.from)}〜${md(sunny.to)}）` : ""}。`,
      ],
    ],
    ["目立った日", [...standouts, stormLine()]],
    ["台風", tyLines],
    [
      "日の出・日の入り",
      sunLines,
    ],
  ];
  // 読み込み中の日（当月・前年同曜日）が残る間は、日数・続いた日数・目立った日の文を出さない（状態 S7、12/13 完了審査 F-03、渡辺さん J2 (a)：
  // 「取れた 12日の中で」は取れなかった日があると読め、数もあとで動く。旬の表は statsOf が「—」にする）。台風と日の出入りは日の行に依らない。
  const loadingDays = [...days, ...daysB].some((d) => store?.getDay(station, d).state === "empty" || (parts != null && store?.getDay(station, d).row != null && store.hoursComing(station, d)));
  const lines: [string, string[]][] = loadingDays
    ? [["数と目立った日", ["読み込み中の日があるので、日数・続いた日数・目立った日は、そろってから出します。"]], ...allLines.filter(([h]) => h === "台風" || h === "日の出・日の入り")]
    : allLines;
  return (
    <div className="ds-hours month-report">
      <div className="month-thirds" role="table" aria-label="上旬・中旬・下旬（前年同曜日との差）">
        <span />
        <small>最高 ℃</small>
        <small>最低 ℃</small>
        <small>雨 mm</small>
        <small>日照 h</small>
        {thirds.map((t) => (
          <Fragment key={t.name}>
            <b>{t.name}</b>
            {THIRD_COLS.map(([k, digits, color]) => {
              const shown = shownOf(t.st, k, digits); // 日の無い旬（選んだ日）も statsOf が null を返し「—」
              const lower = shown.startsWith("少なくとも ");
              const cell = pairCell(t.pr[k], digits);
              return (
                <span key={k}>
                  {lower && <small className="month-thirds-lower">少なくとも</small>}
                  <i style={{ color }}>{lower ? shown.slice("少なくとも ".length) : shown}</i>
                  <em>{cell.diff}</em>
                  {cell.diffNote && <em>{cell.diffNote}</em>}
                </span>
              );
            })}
          </Fragment>
        ))}
      </div>
      {lines.filter(([, ls]) => ls.some(Boolean)).map(([head, ls]) => (
        <div key={head} className="month-report-part">
          <b>{head}</b>
          <p>
            {ls.filter(Boolean).map((l) => (
              <span key={l}>{l}</span>
            ))}
          </p>
        </div>
      ))}
      {picked && <p className="month-report-note">選んだ日だけのレポート（前年同曜日も同じ曜日の日だけ）。続いた日数は日付が続く範囲で数える。</p>}
    </div>
  );
}

const GROUP_NAMES = ["ひとつめ", "ふたつめ"];
// ---- 曜日の傾向（詳しく） -----------------------------------------------------------------------------
const WEEK_MEASURES: { id: WeekMeasure; label: string; unit: string; tone: keyof typeof DATA; digits: number; count?: boolean }[] = [
  { id: "max", label: "最高", unit: "℃", tone: "hot", digits: 1 },
  { id: "min", label: "最低", unit: "℃", tone: "cold", digits: 1 },
  { id: "rainDays", label: "雨の日", unit: "日", tone: "rain", digits: 0, count: true },
  { id: "rain", label: "降水量", unit: "mm", tone: "rain", digits: 1 },
  { id: "sun", label: "日照", unit: "h", tone: "sun", digits: 1 },
  { id: "sunnyDays", label: "晴れの日", unit: "日", tone: "sun", digits: 0, count: true },
  { id: "warmNoon", label: "日中の肌感", unit: "日", tone: "feel", digits: 0, count: true },
];

/**
 * The weekdays in detail: one measure at a time (最高・最低・雨の日・降水量・日照・晴れの日・昼の肌感),
 * a bar per weekday (this month filled, 前年同曜日 as an outline mark), its value and the difference,
 * the dates' weather beside it, and two groups of weekdays the viewer puts together (no line ranking the
 * weekdays: 12/9). The days are chosen at the top only (one place); a chosen weekday is framed.
 */
export function WeekDetail({
  store,
  station,
  days,
  rows,
  rowsB,
  picked,
}: {
  store: WeatherStore | null;
  station: string;
  days: string[];
  rows: (WeatherRow | null)[];
  rowsB: (WeatherRow | null)[];
  picked: ReadonlySet<string>;
}) {
  const base = useContext(FeelContext);
  const [measure, setMeasure] = useState<WeekMeasure>("max");
  // Two groups of weekdays to set side by side, chosen freely (at first 月〜金 and 土日).
  const [groups, setGroups] = useState<number[][]>([
    [0, 1, 2, 3, 4],
    [5, 6],
  ]);
  const toggleGroup = (gi: number, w: number) =>
    setGroups(groups.map((ws, i) => (i !== gi ? ws : ws.includes(w) ? ws.filter((x) => x !== w) : [...ws, w].sort())));
  const m = WEEK_MEASURES.find((x) => x.id === measure)!;
  const dow = (d: string) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;
  // 日中（太陽基準：昼前＋昼過ぎ＋夕方）の肌感の段（11/30 の独立レビュー R6：前は「昼」と呼んで、昼過ぎだけの値だった）。
  const noonLevel = (d: string) => {
    const s = feelOn(store, station, d, base);
    const f = bandsFor(store, station, d, s);
    if (!f?.exact) return null;
    const fs = DAYTIME_BANDS.map((id) => f.bands.find((b) => b.window?.id === id)?.feel ?? null);
    if (fs.some((v) => v == null)) return null;
    return levelOf((fs as number[]).reduce((a, b) => a + b, 0) / fs.length, s);
  };
  // The days of a weekday, and of 前年同曜日 (same index, 52 weeks back).
  const of = (w: number) => days.map((d, i) => ({ d, a: rows[i], b: rowsB[i], dB: sameWeekdayBack(d) })).filter((x) => dow(x.d) === w);
  // 集計の入口に渡す日（P6、12/12）。読み込み中の日があれば、値も差も出さない（欠けと取り違えない）。
  const loading = days.some((d) => store?.getDay(station, d).state === "empty" || store?.getDay(station, sameWeekdayBack(d)).state === "empty");
  const agg = (date: string, row: WeatherRow | null): AggDay => aggDayOf(store, station, date, row);
  const sides = (g: ReturnType<typeof of>) => ({ a: g.map((x) => agg(x.d, x.a)), b: g.map((x) => agg(x.dB, x.b)) });
  const valOf = (g: ReturnType<typeof of>) => {
    const s = sides(g);
    const lv = (ds: string[]) => (measure === "warmNoon" ? ds.map(noonLevel) : []);
    const none = { v: null, expected: g.length, used: 0, lower: false };
    return loading
      ? { a: none, b: none, p: null }
      : { a: weekValue(measure, station, s.a, lv(g.map((x) => x.d))), b: weekValue(measure, station, s.b, lv(g.map((x) => x.dB))), p: weekPair(measure, station, s.a, s.b) };
  };
  const cols = WEEK.map((name, w) => {
    const g = of(w);
    return { name, w, g, ...valOf(g) };
  });
  const all = cols.flatMap((c) => [c.a.v, c.b.v]).filter((v): v is number => v != null);
  const lo = m.count || measure === "rain" || measure === "sun" ? 0 : Math.floor(Math.min(...all) - 1);
  const hi = Math.max(lo + 1, ...all);
  const pct = (v: number | null) => (v == null ? 0 : ((v - lo) / (hi - lo)) * 100);
  const color = DATA[m.tone];
  // 平日 and 土日 side by side: the days pooled, not the weekdays' values averaged. 日数は割合（分母はまとめた日の数、下限なら「少なくとも」）。
  const groupVals = groups.map((ws) => valOf(ws.flatMap((w) => of(w))));
  const show = (x: WeekVal) => weekGroupText(x, m);
  const showDiff = (p: PairDiff | null) => (p ? (m.count ? `${signedDiff((p.a / p.pairs) * 100, (p.b / p.pairs) * 100, 0)}%` : weekDiff(p, m.digits)) : "");
  return (
    <div className="week-detail">
      <div className="chip-row chip-row-scroll" role="group" aria-label="曜日の傾向の項目">
        {WEEK_MEASURES.map((x) => (
          <Chip key={x.id} size="sm" on={measure === x.id} tone={DATA[x.tone]} onClick={() => setMeasure(x.id)}>
            {x.label}
          </Chip>
        ))}
      </div>
      <div className="week-detail-rows">
        {cols.map((c) => {
          const on = c.g.length > 0 && c.g.every((x) => picked.has(x.d));
          return (
            <div key={c.name} className={`week-detail-row${on ? " on" : ""}`}>
              <b className={c.w === 5 ? "tone-saturday" : c.w === 6 ? "tone-holiday" : ""}>{c.name}</b>
              {/* This month filled, 前年同曜日 outlined under it (the bars' rule: filled / outlined). */}
              <span className="week-detail-bar">
                <i style={{ width: `${pct(c.a.v)}%`, background: color }} />
                <em style={{ width: `${pct(c.b.v)}%`, borderColor: color }} aria-label="前年同曜日" />
              </span>
              <span className="week-detail-num">
                <i style={{ color }}>
                  {weekText(c.a, !!m.count, m.digits)}
                  {c.g.length ? <small>{weekDays(c.a, !!m.count, m.id === "rain")}</small> : null}
                </i>
                <small>{weekDiff(c.p, m.count ? 0 : m.digits)}</small>
              </span>
              <span className="week-detail-icons">
                {c.g.map((x) => (
                  <span key={x.d}>{x.a ? <DayWeatherIcon row={x.a} station={station} size={12} /> : null}</span>
                ))}
              </span>
            </div>
          );
        })}
      </div>
      <div className="week-groups" role="group" aria-label="曜日をまとめて比べる">
        {groups.map((ws, gi) => (
          <div key={gi} className="week-group">
            <span className="chip-row week-group-days">
              {WEEK.map((name, w) => (
                <Chip key={name} size="sm" on={ws.includes(w)} onClick={() => toggleGroup(gi, w)} aria-label={`${GROUP_NAMES[gi]}に${name}曜日を${ws.includes(w) ? "入れない" : "入れる"}`}>
                  <span className={w === 5 ? "tone-saturday" : w === 6 ? "tone-holiday" : ""}>{name}</span>
                </Chip>
              ))}
            </span>
            <span className="week-group-val">
              <b style={{ color }}>{ws.length ? show(groupVals[gi].a) : "—"}</b>
              <small>前年同曜日 {ws.length ? show(groupVals[gi].b) : "—"}</small>
              <small>{ws.length && groupVals[gi].p ? `差 ${showDiff(groupVals[gi].p)}` : ""}</small>
            </span>
          </div>
        ))}
      </div>
      <p className="week-detail-note">
        {/* 「いちばん多いのは〇曜」の文は言わない（12/9 渡辺さん、統計の相談）：曜日は天気に意味の無い区切りで、7 つから選ぶいちばんは偶然でも出る。数と棒（この月に起きたこと）だけを見せる。 */}
        太い塗りの棒はこの月、細い枠の棒は前年同曜日。{m.id === "sun" ? "日照は1日あたりの平均。" : ""}
        {m.id === "sunnyDays" ? `晴れの日は日照 ${TH.sunnyDay.value}時間以上。` : ""}
        {m.id === "warmNoon" ? "日中（昼前〜夕方）の肌感が「暖かい」以上の日。" : ""}
        {m.count ? "まとめた曜日は日数の割合。" : ""}
        選んだ曜日は枠で示す（選ぶのは上の「日」から）。
      </p>
    </div>
  );
}
