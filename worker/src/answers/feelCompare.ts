// 体感を比べる API の答え（2026-12-29、設計書「計算した値の台帳と表、体感を比べるAPI」の 6・7 章。12/28 渡辺さん「使い方を間違えてはいけないのでサーバーで計算すべき？」）。
// 聞かれた 2 つの時間の観測（今日なら予報も）を集め、状態の層（shared/claims/feelReason.ts の feelCompareOf）へ渡して、答えをそのまま返す。
// ここは計算も線も文も持たない。4 つに分けた数は、いつも「言えるか」（say）と一緒に返す。答えは保存しない。
// 開けているのは「違う日の同じ時間」だけ：言えるかの線は、昨日の同じ時間との比べで決めた物なので。
import { cozySunOf } from "../../../shared/claims/cozySun";
import { feelFlowsOf } from "../../../shared/claims/feelFlow";
import { FEEL_COMPARE_VERSION, feelCompareOf, type FeelHours, type FeelPair, feelPairOf, feelReasonOf, type FeelRefusal, type FeelSide, feelStepsOf, type FeelToday } from "../../../shared/claims/feelReason";
import { versionOf } from "../../../shared/computedItems";
import { addDays, FIRST_DAY } from "../../../shared/dates";
import { dayHoursOf } from "../../../shared/dayHours";
import { readFeelHour } from "../../../shared/feelHour";
import type { HourlyDay, WeatherRow } from "../../../shared/types";
import { STATION } from "../computedItems";
import { SourceError } from "../errors";

/** 予報の届く先（今日から何日先まで）。 */
const AHEAD_DAYS = 7;
/** 気象庁の表がまだ出ていないとき、速報で読める日（今日から何日前まで）。 */
const RECENT_DAYS = 2;

export interface FeelAsk {
  station: string;
  base: FeelHours;
  target: FeelHours;
}

/** 「2026-11-25T11-15」（11 時から 15 時まで）。実在しない日・逆の時間は null。 */
function spanOf(raw: string | null): FeelHours | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{1,2})-(\d{1,2})$/.exec(raw ?? "");
  if (!m) return null;
  const [date, from, to] = [m[1]!, Number(m[2]), Number(m[3])];
  const at = Date.parse(`${date}T00:00:00Z`);
  const real = Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === date;
  return real && from < to && to <= 24 ? { date, from, to } : null;
}

/** 聞かれたこと。断るときは、そのわけの文。 */
export function feelAskOf(q: URLSearchParams, today: string): FeelAsk | string {
  if (q.get("station") !== STATION) return "高知（47893）だけです。";
  const [base, target] = [spanOf(q.get("base")), spanOf(q.get("target"))];
  if (!base || !target) return "日付と時間の指定が正しくありません（例：2026-11-25T11-15）。";
  if ([base, target].some((s) => s.date < FIRST_DAY || s.date > addDays(today, AHEAD_DAYS))) return "日付が範囲の外です。";
  if (base.date === target.date || base.from !== target.from || base.to !== target.to) return "比べられるのは、違う日の同じ時間だけです。";
  return { station: STATION, base, target };
}

/** 選んだ 2 日の札が聞くこと（base＝比べる元の日、target＝この日）。断るときは、そのわけの文。 */
export function feelPairAskOf(q: URLSearchParams, today: string): { base: string; target: string } | string {
  const [base, target] = [q.get("base") ?? "", q.get("target") ?? ""];
  const ask = feelAskOf(new URLSearchParams({ station: q.get("station") ?? "", base: `${base}T0-24`, target: `${target}T0-24` }), today);
  return typeof ask === "string" ? ask : { base, target };
}
export const feelPairKey = (a: { base: string; target: string }) => `v${FEEL_COMPARE_VERSION}/${versionOf("utci.open")}/${a.base}/${a.target}`.replaceAll(" ", "_");
const spanKey = (s: FeelHours) => `${s.date}T${s.from}-${s.to}`;
export const feelAskKey = (a: FeelAsk) => `v${FEEL_COMPARE_VERSION}/${versionOf("utci.open")}/${spanKey(a.base)}/${spanKey(a.target)}`.replaceAll(" ", "_");

/** 材料の取り方（index.ts が、いつもの観測と予報の道をそのまま渡す）。 */
export interface FeelSources {
  table(day: string): Promise<HourlyDay>;
  recent(day: string): Promise<WeatherRow[]>;
  current(): Promise<WeatherRow[]>;
  forecast(): Promise<WeatherRow[]>;
}

/** 気象庁の表の行に、まだ値が出ていないか。 */
const unpublished = (r: WeatherRow | undefined) => !r || (r.unpublished ?? []).includes("temp");

/** 聞かれた時間の行。読めなかったときは、欠けにせず投げる（「値が足りない」と「取れなかった」を分ける）。 */
async function rowsFor(ask: FeelHours, station: string, src: FeelSources, today: string, now: number): Promise<{ rows: WeatherRow[]; fixed: boolean }> {
  const hours = Array.from({ length: ask.to - ask.from }, (_, i) => ask.from + 1 + i);
  if (ask.date < today) {
    const day = await src.table(ask.date);
    const late = hours.filter((n) => unpublished(day.rows.find((r) => r.n === n)));
    if (late.length && ask.date >= addDays(today, -RECENT_DAYS)) {
      const quick = await src.recent(ask.date);
      return { rows: [...day.rows.filter((r) => !late.includes(r.n)), ...quick.filter((r) => late.includes(r.n))], fixed: false };
    }
    if (day.error) throw new SourceError(day.error);
    return { rows: day.rows, fixed: day.fixed };
  }
  const ends = Date.parse(`${ask.date}T00:00:00+09:00`) + ask.to * 3_600_000;
  const [observed, forecast] = await Promise.all([ask.date === today ? src.current() : [], now < ends ? src.forecast() : []]);
  const day = dayHoursOf(ask.date, observed, forecast, now, (r) => typeof readFeelHour(r, station) === "object");
  return { rows: day.flatMap((h) => h.row ?? []), fixed: false };
}

const pair = (v: { before: number; after: number }) => [v.before, v.after] as const;
const sideOf = ({ total, parts, say }: FeelSide) => ({ total, parts, say });

export type FeelCompareBody = {
  version: number;
  /** 使った式と係数の版（shared/computedItems.ts の台帳と同じ書き方）。 */
  formula: string;
  station: string;
  base: { date: string; hours: readonly [number, number] };
  target: { date: string; hours: readonly [number, number] };
} & (
  | { refused: FeelRefusal }
  | {
      used: readonly number[];
      forecast: boolean;
      usedForecast: boolean;
      open: Pick<FeelSide, "total" | "parts" | "say">;
      shade: Pick<FeelSide, "total" | "parts" | "say">;
      values: Record<"temp" | "wind" | "humidity" | "sunHours", readonly [number, number]>;
    }
);

/** 答えと、もう変わらないか（両日とも確定した観測）。 */
export async function feelCompareAnswer(ask: FeelAsk, src: FeelSources, today: string, now: number): Promise<{ body: FeelCompareBody; fixed: boolean }> {
  const [before, after] = await Promise.all([rowsFor(ask.base, ask.station, src, today, now), rowsFor(ask.target, ask.station, src, today, now)]);
  const span = (s: FeelHours) => ({ date: s.date, hours: [s.from, s.to] as const });
  const head = { version: FEEL_COMPARE_VERSION, formula: versionOf("utci.open"), station: ask.station, base: span(ask.base), target: span(ask.target) };
  const fixed = before.fixed && after.fixed;
  const r = feelCompareOf(ask.station, ask.base, ask.target, before.rows, after.rows);
  if ("refused" in r) return { body: { ...head, refused: r.refused }, fixed };
  const { used, forecast, usedForecast, values: v } = r;
  return {
    body: { ...head, used, forecast, usedForecast, open: sideOf(r.sun), shade: sideOf(r.shade), values: { temp: pair(v.temp), wind: pair(v.wind), humidity: pair(v.humidity), sunHours: pair(v.sun) } },
    fixed,
  };
}

/** 札「体感が変わったわけ」の答え：昨日と今日の 1 日分から、昨日の同じ時間・1 つ前の時間との比べを、状態の層が作ったまま返す。 */
export async function feelTodayAnswer(src: FeelSources, today: string, now: number): Promise<FeelToday> {
  const day = (date: string) => rowsFor({ date, from: 0, to: 24 }, STATION, src, today, now);
  const [before, after] = await Promise.all([day(addDays(today, -1)), day(today)]);
  const rows = [STATION, today, before.rows, after.rows] as const;
  const yesterday = feelReasonOf(...rows);
  const flow = yesterday && feelFlowsOf({ station: STATION, base: addDays(today, -1), target: today, before: before.rows, after: after.rows }, yesterday);
  const cozy = yesterday && cozySunOf(STATION, after.rows, yesterday);
  return { version: FEEL_COMPARE_VERSION, station: STATION, today, yesterday, flow, cozy, previous: feelStepsOf(...rows) };
}

/** 「比べる」と「日ごと」の札の答え：選んだ 2 日の、同じ時間帯どうしの比べを、1 回で返す。fixed＝両日とも確定した観測。 */
export async function feelPairAnswer(ask: { base: string; target: string }, src: FeelSources, today: string, now: number): Promise<{ body: FeelPair; fixed: boolean }> {
  const day = (date: string) => rowsFor({ date, from: 0, to: 24 }, STATION, src, today, now);
  const [before, after] = await Promise.all([day(ask.base), day(ask.target)]);
  const r = feelPairOf(STATION, ask.base, ask.target, before.rows, after.rows);
  const said = "refused" in r ? { reason: null, refused: r.refused } : { reason: r, refused: null };
  // 1 つ前の時間との比べ（夜明け前は前の日の夜遅くと）は、前の日の行がある、前日との比べのときだけ作れる
  const dayBefore = ask.base === addDays(ask.target, -1);
  const previous = dayBefore ? feelStepsOf(STATION, ask.target, before.rows, after.rows) : null;
  // 一日の流れの線は、前の日との比べで数えて決めたので、それだけ
  const flow = dayBefore && said.reason ? feelFlowsOf({ station: STATION, base: ask.base, target: ask.target, before: before.rows, after: after.rows }, said.reason) : null;
  const cozy = dayBefore && said.reason ? cozySunOf(STATION, after.rows, said.reason) : null;
  return { body: { version: FEEL_COMPARE_VERSION, station: STATION, base: ask.base, target: ask.target, ...said, previous, flow, cozy }, fixed: before.fixed && after.fixed };
}
