// 空気質（PM2.5・黄砂）の 1 日の状態：まとめの 1 行・読み方・実測の名前が使う。文は shared/words/airSummary.ts。
// - 1 日の値は shared/airDay.ts の正本で。黄砂の最大の同点は早い時刻（P1c-2、12/9 渡辺さん）。
// - そろった日（whole）は 24 時間分の値がある日（DS-09、shared/availability.ts MIN_HOURS）。環境省の基準は日平均の値なので、
//   PM2.5 を基準と比べる（level）のは、そろった日だけ。途中の平均は比べない（thread-rules）。
// - 黄砂には環境省・気象庁の µg/m³ の基準が無いので、ふだんの目安（ふだんの 90% の値、Weather Note の集計）を超えた時だけを持つ。
import { AIR_DAY_HOURS, airDayStats } from "../airDay";
import type { AirHour, MeasuredHour } from "../airQuality";
import { AIR_STANDARDS } from "../airStandards";
import { type Usual, type UsualItem, usualLevel } from "../airUsual";
import { MIN_HOURS } from "../availability";
import { roundJma } from "../numbers";

const DAY_HOURS = MIN_HOURS.fullDay;
/** ふだんと比べた段の「多い」（shared/airUsual.ts usualLevel。ふだんの 90% を超える）。 */
const MANY = 3;

/** 誰の値か：過ぎた日のモデルの値か、予測か。 */
export type AirKind = "past" | "forecast";
/** 空気質の答え（/api/air）のうち、1 日の状態に要る物。 */
export interface AirHours {
  kind: AirKind;
  hours: AirHour[];
  usual?: Usual;
}

/**
 * 日平均を基準と比べる：見せる桁（整数、気象庁の四捨五入 roundJma）に丸めてから比べる（P1c-2、12/9 渡辺さん。DS-11「比べは表示の桁で」）。
 * 35.3 は「35・内側」、35.5 は「36・超える」。数字と言葉が食い違わない。
 */
export const overShown = (v: number, limit: number, digits = 0) => roundJma(v, digits) > limit;

export interface AirDay {
  /** PM2.5 の日平均（値のある時間の平均、無ければ null）と、その時間の数。 */
  pmMean: number | null;
  pmHours: number;
  /** 黄砂のいちばん多い時刻と値（値が無ければ null）。 */
  dustMax: { h: number; v: number } | null;
  dustHours: number;
}
export function airDay(hours: AirHour[]): AirDay {
  const pm = airDayStats(hours.map((x) => x.pm2_5));
  const dust = airDayStats(hours.map((x) => x.dust), 0, hours.map((x) => x.h));
  return {
    pmMean: pm.mean,
    pmHours: pm.n,
    dustMax: dust.max == null ? null : { h: hours[dust.maxAt]!.h, v: dust.max },
    dustHours: dust.n,
  };
}

/** 続いた時のまとまり（1 時間だけなら to は null）。 */
export interface HourSpan {
  from: number;
  to: number | null;
}
export function hourSpansOf(hours: readonly number[]): HourSpan[] {
  const spans: HourSpan[] = [];
  for (const h of [...new Set(hours)].sort((a, b) => a - b)) {
    const last = spans.at(-1);
    if (last && h === (last.to ?? last.from) + 1) last.to = h;
    else spans.push({ from: h, to: null });
  }
  return spans;
}
/** ふだんと比べた 5 段の名前（usualLevel の 0〜4 の順）。 */
export const AIR_STEPS = ["few", "usual", "bitMany", "many", "veryMany"] as const;
/** 1 マスの段：5 段か、値が無い（noValue）・ふだんが無くて比べられない（noBasis）。 */
export type AirStep = (typeof AIR_STEPS)[number] | "noValue" | "noBasis";
export const airStepOf = (level: number | null): AirStep => (level == null ? "noBasis" : (AIR_STEPS[level] ?? "noValue"));
/** ふだんより多い（ふだんの 90% を超える＝段 3 以上）か。ふだんが無ければ false。 */
export const isMany = (v: number | null | undefined, usual: UsualItem | null | undefined): boolean => (usualLevel(v, usual) ?? 0) >= MANY;
/** 黄砂がふだんより多い時。 */
export const dustHighHours = (hours: AirHour[], usual?: Usual): number[] => hours.filter((h) => isMany(h.dust, usual?.items?.dust)).map((h) => h.h);

/** PM2.5 の 1 日：平均と、環境省の基準（日平均）との比べ。そろっていない日は level が null（比べない）。 */
export interface PmDay {
  mean: number;
  hours: number;
  standard: number;
  alert: number;
  level: "inside" | "over" | "alert" | null;
}
export function pmDayOf({ pmMean: mean, pmHours: hours }: AirDay): PmDay | null {
  if (mean == null) return null;
  const { dayMean: standard, alertDayMean: alert } = AIR_STANDARDS.pm25;
  const level = hours < DAY_HOURS ? null : overShown(mean, alert) ? "alert" : overShown(mean, standard) ? "over" : "inside";
  return { mean, hours, standard, alert, level };
}
/** 黄砂の 1 日：いちばん多い時刻と値。 */
export interface DustDay {
  h: number;
  v: number;
  whole: boolean;
}
export const dustDayOf = ({ dustMax, dustHours }: AirDay): DustDay | null => dustMax && { ...dustMax, whole: dustHours >= DAY_HOURS };

export interface AirSummary {
  kind: AirKind;
  /** PM2.5・黄砂の、値のある方がどちらも 1 日分そろっている。 */
  whole: boolean;
  pm: PmDay | null;
  /** usual はふだんの目安と、それを超えた時（ふだんが無ければ null）。 */
  dust: (DustDay & { usual: { line: number; high: HourSpan[] } | null }) | null;
  /** 要点：どちらかが目安・基準を超える・どちらも内側と確かめられた・確かめられない（数字を並べる）。 */
  gist: "over" | "inside" | "figures";
}
/** まとめの空気の状態。値が 1 時間も無い・読み込み中なら null（無いことを「少ない」とは言わない）。 */
export function airSummaryOf(r: AirHours | null): AirSummary | null {
  if (!r) return null;
  const d = airDay(r.hours);
  const pm = pmDayOf(d);
  const dustDay = dustDayOf(d);
  if (!pm && !dustDay) return null;
  const item = r.usual?.items?.dust;
  const usual = item ? { line: item.q[2], high: hourSpansOf(dustHighHours(r.hours, r.usual)) } : null;
  const over = pm?.level === "over" || pm?.level === "alert" || !!usual?.high.length;
  const inside = pm?.level === "inside" && !!dustDay?.whole && usual != null;
  return {
    kind: r.kind,
    whole: pm?.level !== null && dustDay?.whole !== false,
    pm,
    dust: dustDay && { ...dustDay, usual },
    gist: over ? "over" : inside ? "inside" : "figures",
  };
}

/** 実測の PM2.5 の日平均（値のある時間）と、その時間の数。 */
export function measuredMean(hours: MeasuredHour[]): { mean: number; n: number } | null {
  const s = airDayStats(hours.map((x) => x.pm2_5));
  return s.mean == null ? null : { mean: s.mean, n: s.n };
}
/**
 * 実測の PM2.5 の平均を何と呼べるか（P1c-2、集計の契約 Q5）：終わった日で延べ 20 時間以上なら日平均（24 時間に満たなければ short）。
 * 今日（途中）と 20 時間に満たない日は、N 時間の平均（part）。値が無いときは日平均（値は —）。
 */
export type MeasuredSpan = { kind: "day" } | { kind: "short"; n: number } | { kind: "part"; n: number };
export function measuredSpanOf(m: { n: number } | null, done: boolean): MeasuredSpan {
  if (!m) return { kind: "day" };
  if (!done || m.n < AIR_DAY_HOURS.measuredDone) return { kind: "part", n: m.n };
  return m.n < DAY_HOURS ? { kind: "short", n: m.n } : { kind: "day" };
}

/** 実測の出ている最後の 1 時間（hour はその 1 時間の始まり、「h時台」）。 */
export interface OutHour {
  month: number;
  day: number;
  hour: number;
}
/**
 * 実測の無い日のわけ（11/25 ルールの見直し：「まだ出ていない」と「無い」を分ける）。速報値は遅れて出るので、値の
 * 出ている最後の時（newestOut、"YYYY-MM-DD HH"、HH はその 1 時間の終わり）がその日より前なら notYet、その日なら partway、ほかは none。
 */
export type MeasuredMissing = { kind: "notYet" | "partway"; out: OutHour } | { kind: "none" };
export function measuredMissingOf(date: string, newestOut: string | null | undefined): MeasuredMissing {
  if (!newestOut) return { kind: "none" };
  const d = newestOut.slice(0, 10);
  if (d > date) return { kind: "none" };
  return { kind: d < date ? "notYet" : "partway", out: outHourOf(newestOut) };
}
/** newestOut（その 1 時間の終わり）を「N時台」の N に。 */
export const outHourOf = (newestOut: string): OutHour => ({ month: Number(newestOut.slice(5, 7)), day: Number(newestOut.slice(8, 10)), hour: Number(newestOut.slice(11)) - 1 });
