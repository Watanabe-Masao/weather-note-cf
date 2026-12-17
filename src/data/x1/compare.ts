// X1 PR 2「問い・成立・演算」（Project『X1_引き渡し_01_構想書第4.1版』3・4 章）。画面はまだ読まない。
// 問い：見ている日と相手の日から、向き（いつも後の日 − 前の日）・知り方（日付で決める）・量（知り方と日と時計で決める）を決める。
// 在る値を探して量を選ばない。値は PR 1 の入口（values.ts）で、問いの量のとおりに両側を別々に作る。
// 成立：作った 2 つの値が問いのとおりか、入口でも確かめる（値の作り違いを止める）。違えば断る。
// 演算：差は丸める前の値で取り、分かっている程度を言い直しの表で決める。出すときに丸める（保証を強めない向き）。
import type { OfficialDay } from "../../../shared/jmaOfficial";
import { formatLower, formatUpper, roundJma } from "../../../shared/numbers";
import { forecastMax, type Got, type Miss, observedDayMax, type Quantity, type RawDay, type RawHours, tOf, upToTMax, type X1Value } from "./values";

/** 相手の日のずれ（構想書 3 章：1 日前・1 日後・7 日前・7 日後）。 */
export type Offset = -7 | -1 | 1 | 7;

/** 問いの量。観測は量を問いが決める。予報は「両側が同じ量」という条件だけを決め、どの量かは正本が決める（R6-11）。 */
export type AskedQuantity = { q: "upToT"; T: number } | { q: "day" } | { q: "sameForecast" };

export interface Question {
  station: string;
  /** 見ている日と相手の日。 */
  seen: string;
  partner: string;
  /** 向き：差は later − earlier。 */
  later: string;
  earlier: string;
  how: "observed" | "forecast";
  quantity: AskedQuantity;
}

const DAY = 86_400_000;
/** 日付（YYYY-MM-DD）を n 日ずらす。暦の日で数える（日本時間の日付をそのまま UTC の暦で動かす）。 */
export const shiftDate = (date: string, n: number): string => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/**
 * 問いを作る（C3）。知り方：両側が今日以前なら観測、片側でも明日以降なら予報。量：観測で片側が今日なら 1〜T 時（T は時計）、
 * 観測で両側とも過ぎた日なら日の最高、予報なら同じ量であることだけ。
 */
export function question(station: string, seen: string, offset: Offset, today: string, now: number): Question {
  const partner = shiftDate(seen, offset);
  const [earlier, later] = seen < partner ? [seen, partner] : [partner, seen];
  const how = later <= today ? "observed" : "forecast";
  const quantity: AskedQuantity = how === "forecast" ? { q: "sameForecast" } : later === today ? { q: "upToT", T: tOf(now) } : { q: "day" };
  return { station, seen, partner, later, earlier, how, quantity };
}

/** 1 つの日の材料（店の rawDay・officialDay・getHours と比べの側の頼み、今日の観測の取り直しの時刻）。 */
export interface SideStuff {
  raw: RawDay;
  official: OfficialDay | null;
  hours: RawHours;
  liveAt: number | null;
}

/** 問いの量のとおりに、片側の値を作る。相手は見ない。 */
export function sideValue(q: Question, date: string, today: string, s: SideStuff, readAt: number): Got {
  if (date !== q.later && date !== q.earlier) return { state: "refused", why: "問いの日でない" };
  if (q.how === "forecast") return forecastMax(q.station, date, today, s.official, s.raw, readAt);
  if (q.quantity.q === "upToT") return upToTMax(q.station, date, today, q.quantity.T, s.hours, s.liveAt, readAt);
  return observedDayMax(q.station, date, today, s.raw, readAt);
}

/** 予報の量（正本が決める）。 */
const FORECAST: readonly Quantity[] = ["daytime", "dayForecast", "dayOpenMeteo"];

/**
 * 成立の確かめ（C5、構想書 4 章の表）。意味の欄ごとに、問いのとおりか・両側で同じかを見る。値の意味の欄を足したら、ここにも足す
 * （試験が欄の一覧を数えて確かめる）。
 */
export const CHECKED_MEANING = ["station", "item", "quantity", "date", "T"] as const;

export type Checked = { state: "ok"; later: X1Value; earlier: X1Value } | { state: "refused"; why: string };

export function check(q: Question, later: X1Value, earlier: X1Value): Checked {
  const no = (why: string): Checked => ({ state: "refused", why });
  const [a, b] = [later.meaning, earlier.meaning];
  if (a.station !== q.station || b.station !== q.station) return no("地点が問いと違う");
  if (a.item !== b.item) return no("項目が違う");
  if (a.date !== q.later || b.date !== q.earlier) return no("日が問いと違う");
  if (later.knowing.how !== q.how || earlier.knowing.how !== q.how) return no("知り方が問いと違う");
  if (a.quantity !== b.quantity) return no("量が違う");
  if (a.T !== b.T) return no("T が違う");
  const asked = q.quantity;
  if (asked.q === "sameForecast") {
    if (!FORECAST.includes(a.quantity)) return no("予報の量でない");
  } else if (a.quantity !== asked.q || (asked.q === "upToT" && a.T !== asked.T)) return no("量が問いと違う");
  for (const v of [later, earlier]) {
    if (!Number.isFinite(v.knowing.v)) return no("値が数でない");
    if (v.knowing.kind !== "fixed" && v.knowing.kind !== "lower") return no("分かっている程度が受けられない");
    if (v.knowing.how === "forecast" && v.knowing.kind !== "fixed") return no("予報が幅なしでない");
  }
  return { state: "ok", later, earlier };
}

/** 差の分かっている程度。fixed 幅なし、lower 下限（これ以上）、upper 上限（これ以下）、unknown 不明。 */
export type DiffKind = "fixed" | "lower" | "upper" | "unknown";

export interface Diff {
  /** 丸める前の差（later − earlier）。不明のときも、両側の値から引いた数を持つ（出さないが、根拠として残す）。 */
  d: number;
  kind: DiffKind;
  /** 細かさは粗いほうにそろえる。 */
  digits: 0 | 1;
}

/**
 * 言い直しの表（構想書 4 章、C6）。a − b の程度を、a と b の程度から決める。行が a、列が b。片側でも不明なら不明。
 * 例：b が下限（b ≥ b.v）なら a − b ≤ a.v − b.v なので、幅なし − 下限 = 上限。
 */
export function diffKind(a: DiffKind, b: DiffKind): DiffKind {
  if (a === "unknown" || b === "unknown") return "unknown";
  if (b === "fixed") return a;
  if (a === "fixed") return b === "lower" ? "upper" : "lower";
  return a === b ? "unknown" : a;
}

export function diff(later: X1Value, earlier: X1Value): Diff {
  return {
    d: later.knowing.v - earlier.knowing.v,
    kind: diffKind(later.knowing.kind, earlier.knowing.kind),
    digits: Math.min(later.knowing.digits, earlier.knowing.digits) as 0 | 1,
  };
}

/** 裏返す（earlier − later）：符号が逆になり、下限と上限が入れ替わる。 */
export function flip(x: Diff): Diff {
  const kind: DiffKind = x.kind === "lower" ? "upper" : x.kind === "upper" ? "lower" : x.kind;
  return { d: -x.d, kind, digits: x.digits };
}

/**
 * 出すときの丸め（数の丸めの正本 shared/numbers.ts を使う）。下限は切り下げ、上限は切り上げ（保証を強めない）。幅なしは気象庁の四捨五入
 * （ちょうど半分は正の向き）。正本は有効数字 15 桁の 10 進として丸めるので、引き算の誤差（18.9 − 17.5 = 1.3999…）で 1 桁落ちない。
 * 不明は数を出さないので null。
 */
export function roundDiff(x: Diff): number | null {
  if (x.kind === "unknown") return null;
  if (x.kind === "lower") return Number(formatLower(x.d, x.digits));
  if (x.kind === "upper") return Number(formatUpper(x.d, x.digits));
  return roundJma(x.d, x.digits);
}

/** 比べの答え（演算まで）。差が作れないときは、わけと、片側ずつの答え（相手の値を出すため、D3・D4）。 */
export type Compared =
  | { state: "ok"; q: Question; later: X1Value; earlier: X1Value; diff: Diff }
  | { state: "no"; q: Question; why: Miss | { state: "refused"; why: string }; later: Got; earlier: Got };

/** 問いから両側を作り、確かめて、差を取る。まだ・無い・断るは、片側の答えのわけをそのまま返す（断る ＞ 無い ＞ まだ の順）。 */
export function compare(q: Question, today: string, later: SideStuff, earlier: SideStuff, readAt: number): Compared {
  const L = sideValue(q, q.later, today, later, readAt);
  const E = sideValue(q, q.earlier, today, earlier, readAt);
  if (L.state !== "ok" || E.state !== "ok") {
    const misses = [L, E].filter((g): g is Miss => g.state !== "ok");
    const why = misses.find((m) => m.state === "refused") ?? misses.find((m) => m.state === "none") ?? misses[0]!;
    return { state: "no", q, why, later: L, earlier: E };
  }
  const c = check(q, L.value, E.value);
  if (c.state !== "ok") return { state: "no", q, why: c, later: L, earlier: E };
  return { state: "ok", q, later: L.value, earlier: E.value, diff: diff(L.value, E.value) };
}
