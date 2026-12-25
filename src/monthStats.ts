// 月・年の概要の集計：数える日（monthDays）、1 つの期間の値（statsOf）、前の年と組でそろえた差（pairsOf）と、その値の書き方・寄りの言葉。
// 画面は持たない。月の概要（src/ui/MonthReview.tsx）から移した（12/25、移すだけ）。
import { addDays } from "../shared/dates";
import type { WeatherRow } from "../shared/types";
import { type AggDay, aggregateOf, type DayState, type PairDiff, pairDiffOf, pairDiffWithOnlyOf } from "../shared/wpe/publicPeriod";
import { formatLower, formatNumber, roundJma } from "../shared/numbers";
import { CLAIM_DIGITS } from "../shared/claims/types";
import { cmpOf } from "./monthWire";
import type { WeatherStore } from "./data/store";
import type { SunBandId } from "../shared/timeBands";
import { aggDayOf, rowIn } from "./bandRow";
import { isInsufficient } from "../shared/availability";
import { observedRow } from "./monthCountWords";
import { stormDays } from "../shared/storm";
import { WORD_BOUNDS } from "../shared/wpe/ledger";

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
export const label = (month: string) => `${+month.slice(0, 4)}年${+month.slice(5)}月`;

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
/** 日数の差（どちらかが下限なら言わない）。 */
export const diffDays = (a: MonthStats, b: MonthStats, k: StatKey): string => {
  const [x, y] = [cmpOf(a, k), cmpOf(b, k)];
  return x == null || y == null ? "—" : `${x - y >= 0 ? "+" : "−"}${Math.abs(x - y)}`;
};
/** 月・年の数字に使う項目（資料不足を数える所）。 */
const INS_KEYS = ["temp", "max", "min", "rain", "sun"] as const;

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
    // 実際に値を使った日（MK-02）：どの項目も演算の採否から。日の事実（facts）は品質を見る前なので、資料不足で外した日も入る（12/23 段5）。
    if (r.adoption) usedDays[k] = r.adoption.used.map((u) => u.date);
    if (!(r.result && "finding" in r.result)) return null;
    const f = r.result.finding;
    if (f.lower?.length) mark(k, { lower: true });
    // 雨の確定前の印は、演算が実際に使った点から（再審査 2 回目 K3-01）。ほかの項目は今までの日の事実（PR 2 以降で同じ道へ）。
    const used = k === "rain" && r.adoption ? r.adoption.used : r.facts ? [...r.facts.fixed.map((date) => ({ date, fixed: true })), ...r.facts.provisional.map((date) => ({ date, fixed: false }))] : null;
    if (used?.some((u) => !u.fixed)) mark(k, { prov: true });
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
export const PAIR_NAME: Record<StatKey, string> = { temp: "平均気温", max: "最高の平均", min: "最低の平均", rain: "降水の合計", sun: "日照の合計", rainDays: "雨の日", hot25: "夏日", hot30: "真夏日" };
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
