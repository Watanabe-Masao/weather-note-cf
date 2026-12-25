// 1 日のまとめの 6 行（気温・雨・風・空と光・湿度と気圧・見通し）の状態。「どの状態か」の名前と、文に差し込む値だけを決め、文は持たない（文は shared/words/daySummary.ts）。
// 値はどれも、ほかの画面と同じ物から（新しく計算しない。画面の入口は src/daySummaryLines.ts）。決まりのわけは、それぞれの関数に書く。
import { isInsufficient, MIN_HOURS } from "../availability";
import { splitOf } from "../daySplit";
import type { FeelStep } from "../feel";
import type { WindDirId } from "../ids/windDir";
import { nextMorningFalls } from "../nextMorning";
import { roundJma } from "../numbers";
import { digitsOf } from "../shownDigits";
import { hoursOf } from "../timeBands";
import type { WeatherRow } from "../types";
import { meets, TH } from "../weatherThresholds";
import { windSummary } from "../windDirection";
import { GROUNDS } from "./grounds";
import type { NextMorning } from "./todaySplit";

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
/** 「H:MM」の形の時刻。ほかの形は、時刻が無いのと同じに扱う。 */
const clock = (at: string | null | undefined): string | null => (at && /^\d{1,2}:\d{2}$/.test(at) ? at : null);

export interface DaySummaryInput {
  /** その日の行（表と同じ、getDay）。資料不足の値は外してある（品質の印は残る）。 */
  row: WeatherRow | null;
  /** その日の1時間ごと（今日は過ぎた時間が観測、これからが予報）。 */
  hours: WeatherRow[] | null;
  /** 日中の肌感の段（無ければ null）。 */
  feel: FeelStep | null;
  /** 明日の朝の最低（今日だけ、無ければ null）。 */
  nextMin: number | null;
  /**
   * 日中（太陽基準：昼前＋昼過ぎ＋夕方。shared/timeBands.ts の sunDaytime、その日の 0:00 からの分）。風の行の「日中」はこの範囲
   * （2026-11-30：「日中」は太陽基準。前の 6〜18時は時計の範囲で、気温の行の「日中」と食い違っていた）。
   */
  daytime: { from: number; to: number };
  /** 日の出・日の入り（「6:45」の形。無い日は null）。 */
  sun: { rise: string | null; set: string | null };
  /** 過ぎた日か（言い方：「降った」「降りそう」）。 */
  past: boolean;
  /**
   * 今日だけ：アメダスのいちばん新しい10分の観測（今の気温・この1時間の雨と、その時刻）。朝の確認で、今の気温と
   * 降り始めを先に読めるように（2026-11-24 渡辺さん）。今日でなければ null。
   */
  now?: { temp: number | null; rain: number | null; at: string | null } | null;
  /**
   * 今日か（今日の雨の行を使う）。今の観測がまだ無くても今日は今日（2026-11-24 渡辺さんの共有したレビュー：観測だけ
   * 取れていないと、1日の分の言い方になっていた）。
   */
  today?: boolean;
  /** 今日だけ：今の時（0〜23、日本時間）。「このあと」の時間を決める。 */
  hourNow?: number;
  /** 1時間ごとの値の様子：読み込み中・そろった・取れなかった・無い（雨なしと言ってよいかの判断に使う）。 */
  hoursState?: "loading" | "ready" | "error" | "none";
  /** 資料不足（「]」）の日の雨の量（見せる桁の数）。資料不足でない・量が無いなら null。比べ・雨の時間には使わない（12/15 渡辺さん (a)）。 */
  insufficientRain: number | null;
  /** 気圧のその日の最低・最高と、欠けた時間があるか。桁は表と同じ。 */
  pressure: { lo: number; hi: number; partial: boolean } | null;
  /** 視程のその日の最小と、欠けた時間があるか。 */
  visibility: { min: number; partial: boolean } | null;
  /** 湿度・気圧の、見せる桁。 */
  digits: { humidity: number; pressure: number };
}

// ---- 気温

export interface TempState {
  /** 今の気温の観測（今日だけ）。 */
  now: { v: number; at: string | null } | null;
  feel: FeelStep | null;
  /** 明日の朝の最低。falls：今の観測より低い（下がる向きで言ってよい。決め方は shared/nextMorning.ts）。 */
  next: NextMorning | null;
}
export function tempState({ now, feel, nextMin }: DaySummaryInput): TempState {
  // 今日は、いちばん先に今の気温を1つだけ（観測の時刻つき）。湿度・風などの今の値は項目の画面で（2026-11-24 渡辺さん）。
  return {
    now: now?.temp != null ? { v: now.temp, at: clock(now.at) } : null,
    feel,
    next: nextMin != null ? { v: nextMin, falls: nextMorningFalls(now?.temp, { v: nextMin }) } : null,
  };
}

// ---- 雨

/** 雨の値が無いわけ。 */
export type RainWait = "loading" | "error" | "none";
/** 日の雨の量。short：資料不足（「]」）の値。outlook：予報の日の量（「見込み」と言う。12/13 渡辺さん a、段2 完了審査 B 4 章の 1、12/14 おすすめで処理）。 */
export type RainAmount = { kind: "short"; mm: number } | { kind: "full"; mm: number; outlook: boolean };
/** known は「分かっている時間の数」。1 日（このあと）の時間がそろっていれば null。line は雨の時間とみなす線（mm）。 */
export type RainState =
  /** 雨の時間（線以上）がある。peak はいちばん多い時台。 */
  | { kind: "hours"; count: number; amount: RainAmount | null; known: number | null; peak: number }
  | { kind: "amount"; amount: RainAmount }
  /** 量はあるが、どの 1 時間も線に届かない。 */
  | { kind: "weak"; amount: RainAmount; known: number | null; line: number }
  /** 量は資料不足で、数も無い。 */
  | { kind: "insufficient" }
  | { kind: "wait"; why: RainWait }
  | { kind: "dryKnown"; known: number }
  /** 雨の無い日：none＝現象なし、under＝線に届かない、outlook＝予報に無い。 */
  | { kind: "dry"; how: "none" | "under" | "outlook" }
  /** 今日。seen は今降っている観測（時刻が無ければ at は null）。 */
  | { kind: "today"; seen: { at: string | null } | null; rest: RestRain };
export type RestRain =
  | { kind: "over" }
  | { kind: "wait"; why: RainWait }
  /** hour は最初に雨の見込みがある時台。sure：それより前の時間が全部分かっている（降り始めと言える）。partial：欠けた時間がある。 */
  | { kind: "rain"; mm: number; count: number; line: number; partial: boolean; hour: number; sure: boolean }
  | { kind: "weak"; mm: number; line: number; known: number | null }
  /** light：線に届かない雨の予報がある時台。 */
  | { kind: "dry"; known: number | null; light: number | null; line: number };

/** 「雨 N mm」と量で言う線（1 時間の雨の線と同じ 0.5mm。shared/weatherThresholds.ts の正本）。 */
const LIKELY = TH.hourRainLikely.value;
const isWet = (mm: number) => meets(TH.hourRainLikely, mm);
/** 予報の日（今日より先）か：1 日の行が予報。今日は観測と予報の時間を分けて言う（todayRain）ので入れない。 */
const isOutlook = (x: DaySummaryInput) => !x.today && !x.past && x.row?.type === "forecast";
/** 1日分そろったとみなす時間の数（DS-09、shared/availability.ts MIN_HOURS）。 */
const DAY_HOURS = MIN_HOURS.fullDay;
const waitOf = (x: DaySummaryInput): RainWait => (x.hoursState === "loading" ? "loading" : x.hoursState === "error" ? "error" : "none");

/**
 * 雨の行：雨のある時間（0.5mm 以上）の数と、いちばん多い時刻、日の量。
 * 「雨なし」と言うのは、1日の時間がそろって確かめられたとき、または日の量が 0 と分かっているときだけ（2026-11-24 渡辺さん、
 * docs/thread-rules.md「ゼロ・該当なし・変化なしは…確認できた場合に」）。読み込み中・取れなかった・一部だけは、そう言う。
 */
export function rainState(x: DaySummaryInput): RainState {
  if (x.today) return { kind: "today", ...todayRain(x) };
  // 過ぎた日の文は観測だけで言う（24 時の観測が届く前に残った予報の行を、その日の雨に数えない。12/16 外部の点検 B06・B15、段3 中の決まり①）。
  const hours = (x.hours ?? []).filter((r) => !x.past || r.type !== "forecast");
  // 資料不足（「]」）の時間雨量は、雨の時間にも時間の数にも入れない（DS-10、12/13 完了審査 R1-04）。
  const known = hours.filter((r) => !isInsufficient(r, "rain") && num(r.rain) != null);
  // 1 時間の雨の判定は shared/weatherThresholds.ts の正本（P4a、移すだけ）。
  const wet = known.filter((r) => isWet(num(r.rain) ?? 0));
  const total = num(x.row?.rain);
  const part = known.length < DAY_HOURS ? known.length : null;
  const full = (mm: number): RainAmount => ({ kind: "full", mm, outlook: isOutlook(x) });
  // 資料不足の日の量（まとめの文の材料からは外してある）：日の主張の値に「]」を添えて見せる。否定・比べには使わない（DS-10、12/15 (a)）。
  const short: RainAmount | null = x.insufficientRain == null ? null : { kind: "short", mm: x.insufficientRain };
  if (wet.length) {
    const top = wet.reduce((a, b) => ((num(b.rain) ?? 0) > (num(a.rain) ?? 0) ? b : a));
    return { kind: "hours", count: wet.length, amount: total != null ? full(total) : short, known: part, peak: top.n - 1 };
  }
  // 日の量が資料不足なら、時間の雨が 0.5mm に届かなくても「無し」とは言わない（日の量のほうが確かめられていない）。
  if (short) return { kind: "amount", amount: short };
  const dry = (rows: readonly (WeatherRow | null)[]): RainState => ({ kind: "dry", how: x.past ? pastDry(rows) : "outlook" });
  if (!known.length) {
    if (total != null) return isWet(total) ? { kind: "amount", amount: full(total) } : dry([x.row]);
    return isInsufficient(x.row, "rain") ? { kind: "insufficient" } : { kind: "wait", why: waitOf(x) };
  }
  // どの 1 時間も 0.5mm に届かなくても、日の量が 0.5mm 以上なら量で言う（表は同じ日に「雨 4.8mm」。否定は日の量も見てから。
  // 12/13 完了審査 F-04：Open-Meteo の予報は 0.1mm 刻みなので、弱い雨が長く続く予報の日に起きる）。
  // 欠けた時間があっても日の量は捨てず、分かっている時間の数を添える（12/13 再審査 A-R2-01、渡辺さん J6）。
  if (total != null && isWet(total)) return { kind: "weak", amount: full(total), known: part, line: LIKELY };
  return part != null ? { kind: "dryKnown", known: part } : dry(known);
}

/**
 * 過ぎた日で 0.5mm 以上の雨が無いとき（12/12 渡辺さん：「雨は降らなかった」ではない）。
 * 「降らなかった」と言えるのは、気象庁の表が「--」（現象なし、取り込みの品質 none）と書いたときだけ。
 * 「0.0」は最小の単位（0.5mm）に届かない雨を含み（数と単位の正本 N5）、アメダスはどちらも 0.0 なので、降らなかったとは言えない。
 */
const pastDry = (rows: readonly (WeatherRow | null)[]): "none" | "under" => (rows.every((r) => r?.quality?.rain === "none") ? "none" : "under");

/** 今の時（0〜23、日本時間）：渡されなければ観測の時刻から、それも無ければ観測の済んだ時間の最後から。 */
function hourNowOf(x: DaySummaryInput): number {
  if (x.hourNow != null) return x.hourNow;
  const at = x.now?.at?.match(/^(\d{1,2}):/);
  if (at) return Number(at[1]);
  const done = (x.hours ?? []).filter((r) => r.type !== "forecast").map((r) => r.n);
  return done.length ? Math.max(...done) : 0;
}

/**
 * 今日の雨の行：降り始めを先に（2026-11-24 渡辺さん）。観測と予報を読み分ける：
 *   - 今降っている（この1時間の観測が 0.5mm 以上）→「雨を観測（8:50時点）」、このあとの予報を添える
 *   - まだ降っていない → このあとの1時間ごとの予報で最初に 0.5mm 以上の時刻「9時ごろから雨の見込み」
 * 量と時間は「このあと」の予報の分だと書く（1日の分と混ぜない）。そろっていないときは雨なしと言わない。
 *
 * 「このあと」は今の時台から 24時までの時間（観測の済んだ時間を除く）。その時間ごとに、予報の雨が分かるか・欠けたかを見る
 * （2026-11-24 渡辺さんの共有したレビュー）：
 *   - 最初に雨の見込みがある時間より前に欠けた時間があれば、降り始めとは言わない（「9時台に雨の見込み。降り始めは不明」）
 *   - 欠けた時間があれば、時間の数と量に「取得できた範囲」と添える
 *   - このあとの予報が1時間も分からなければ、読み込み中・取れなかった・無い を言う（「0時間分」とは言わない）
 *   - 予報がまだ届いていないのと、今日の時間が終わったのとを分ける（後者は 24時を過ぎたときだけで、今日の画面には無い）
 *
 * #551（11/29 渡辺さん OK、エージェントの意見を入れた案）：行は 1 時間ごとの予報だけで言い、雨雲レーダーは横のチップに分ける。
 *   - 「無い」と言うときは、時刻によらずいつも範囲を付ける（「24時までに雨の見込みはなし」。夜に日付をまたぐ雨を言い落とさない）
 *   - 0.5mm 未満の時間は「弱い雨」と言わない（レーダーの段の言葉と分ける。予報の 0.1〜0.4mm は当たりにくい）。
 *     雨の見込みが無いときだけ「H時台に 0.5mm 未満の雨の予報」と添える
 */
function todayRain(x: DaySummaryInput): { seen: { at: string | null } | null; rest: RestRain } {
  const seen = isWet(x.now?.rain ?? 0) ? { at: clock(x.now?.at) } : null;
  return { seen, rest: restRain(x) };
}
function restRain(x: DaySummaryInput): RestRain {
  const at = new Map((x.hours ?? []).map((r) => [r.n, r]));
  // このあとの時間（n は 1〜24 の「その時間の終わり」：n = 9 は 8時台）。観測の済んだ時間は除く。
  const slots: { n: number; rain: number | null }[] = [];
  for (let n = hourNowOf(x) + 1; n <= DAY_HOURS; n++) {
    const r = at.get(n);
    if (r && r.type !== "forecast") continue;
    slots.push({ n, rain: r ? num(r.rain) : null });
  }
  if (!slots.length) return { kind: "over" };
  const known = slots.flatMap((s) => (s.rain == null ? [] : [{ n: s.n, rain: s.rain }]));
  if (!known.length) return { kind: "wait", why: waitOf(x) };
  const partial = known.length < slots.length;
  const first = known.find((s) => isWet(s.rain));
  // このあとの分かっている時間の全部の合計（12/13 再審査 A-R2-01）。量はいつも全部の合計で言い、0.5mm 以上の雨の時間の数は別に言う
  // （12/16 外部の点検 B05：「1時間・1.0mm」と、今日の分け方の「このあと雨 1.4mm」が同じ「このあと」で違う量を言っていた）。
  const mm = known.reduce((a, s) => a + s.rain, 0);
  if (first) return { kind: "rain", mm, count: known.filter((s) => isWet(s.rain)).length, line: LIKELY, partial, hour: first.n - 1, sure: slots.every((s) => s.n >= first.n || s.rain != null) };
  // どの 1 時間も 0.5mm に届かなくても、このあとの合計が 0.5mm 以上なら、合計と強さを言う（同じ画面の「このあと雨 2.4mm の予報」と
  // 食い違わない。12/13 再審査 A-R2-01、渡辺さん J5）。欠けた時間があれば、合計は分かっている時間の分なので「少なくとも」（J6 と同じ形）。
  // 見せる桁（0.1mm）に丸めてから線を当てる（12/13 完了審査 F-02 と同じ考え方。0.1mm 刻みの予報では、24 時間までの足し算で
  // 0.5mm の手前に誤差で落ちる組は見つからなかったので、守りのための丸め）。
  if (isWet(roundJma(mm, digitsOf("mm")))) return { kind: "weak", mm, line: LIKELY, known: partial ? known.length : null };
  const light = known.find((s) => meets(TH.hourRainAny, s.rain));
  return { kind: "dry", known: partial ? known.length : null, light: light ? light.n - 1 : null, line: LIKELY };
}

// ---- 風

export interface WindState {
  /** 主な風向。calm：風がほとんどない。決められなければ null。 */
  dir: WindDirId | "calm" | null;
  /** 日中の風速（整数に丸めた下と上。同じなら hi は null）。partial：日中の時間が欠けている（雨の行と同じ決まり、2026-11-24）。 */
  speed: { lo: number; hi: number | null; partial: boolean } | null;
}
export function windState(x: DaySummaryInput): WindState {
  const hours = x.hours ?? [];
  const w = hours.length ? windSummary(hours) : null;
  return { dir: w?.mode ?? (w?.calm && !w.n ? "calm" : null), speed: daytimeWind(hours, hoursOf(x.daytime)) };
}
function daytimeWind(hours: readonly WeatherRow[], want: readonly number[]): WindState["speed"] {
  const day = hours.flatMap((r) => (want.includes(r.n) ? (num(r.wind) ?? []) : []));
  if (!day.length) return null;
  // 丸めた上下が同じなら 1 つの値で（「2〜2 m/s」と言わない。11/29 レビュー）
  const [lo, hi] = [roundJma(Math.min(...day), 0), roundJma(Math.max(...day), 0)];
  return { lo, hi: lo === hi ? null : hi, partial: day.length < want.length };
}

// ---- 空と光

export interface SkyState {
  /**
   * 日照。little：ほとんど無い。outlook：予報の日（12/13 渡辺さん a。段2 完了審査 B 4 章の 1）と、日差しの予報が残る今日。
   * soFar：今日、ここまでの観測 seen（まだ照っていなければ null）と、このあとの予報 rest（12/25 渡辺さん、雨と同じ言い方）。
   */
  sun: { kind: "insufficient" } | { kind: "little"; outlook: boolean } | { kind: "hours"; v: number; outlook: boolean } | { kind: "soFar"; seen: number | null; rest: number } | null;
  /** 日の出・日の入り。計算の値なので「見込み」は付けない。無い日は null。 */
  rise: string | null;
  set: string | null;
}
export function skyState(x: DaySummaryInput): SkyState {
  const v = num(x.row?.sun);
  const split = x.today ? splitOf(x.row, "sun") : null;
  // 今日の行は予報：このあとの予報が 0.0 と分かったとき（日が暮れたあとなど）だけ、済んだこととして言う。
  const outlook = isOutlook(x) || (!!x.today && x.row?.type === "forecast" && split?.rest !== 0);
  // 言葉の境目は見せている数（0.1 時間の桁に丸めた値）で決める（12/9 統計の相談、12/13 完了審査 F-02：予報の日照は秒÷3600 で
  // 0.96 時間などになり、丸める前で比べると表の「1.0」と文の「ほとんどなし」が食い違う）。
  const sun: SkyState["sun"] = v == null ? (isInsufficient(x.row, "sun") ? { kind: "insufficient" } : null) : roundJma(v, digitsOf("h")) < GROUNDS["day.sun.little"].value.hours ? { kind: "little", outlook } : split && split.rest > 0 ? { kind: "soFar", seen: split.seen > 0 ? split.seen : null, rest: split.rest } : { kind: "hours", v, outlook };
  return { sun, rise: clock(x.sun.rise), set: clock(x.sun.set) };
}

// ---- 湿度と気圧・見通し

export interface AirState {
  humidity: { kind: "insufficient" } | { kind: "mean"; v: number; digits: number } | null;
  /** 見せる桁に丸めた最低と最高（同じなら hi は null）。 */
  pressure: { lo: number; hi: number | null; digits: number; partial: boolean } | null;
}
export function airState({ row, pressure: p, digits }: DaySummaryInput): AirState {
  const v = num(row?.humidity);
  const [lo, hi] = p ? [roundJma(p.lo, digits.pressure), roundJma(p.hi, digits.pressure)] : [0, 0];
  return {
    humidity: v != null ? { kind: "mean", v, digits: digits.humidity } : isInsufficient(row, "humidity") ? { kind: "insufficient" } : null,
    pressure: p && { lo, hi: lo === hi ? null : hi, digits: digits.pressure, partial: p.partial },
  };
}
export type VisibilityState = { min: number; partial: boolean } | null;
export const visibilityState = ({ visibility }: DaySummaryInput): VisibilityState => visibility;
