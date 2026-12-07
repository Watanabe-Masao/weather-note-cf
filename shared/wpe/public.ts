// 解析の公開の入口（WPE M3a、12/7）：利用者に結果を出す経路は、ここだけを呼ぶ。資産ごとの関数を1つずつ置く（汎用の実行の仕組みは作らない）。
// どれも、入口（gate.ts の checkUse：用途は入力から・公開の承認・段・状態・依存・確かめた範囲・構成資産の値）を通してから走らせ、
// 断ったら結果を返さない（気象の答えにしない）。由来は本番の日々のデータとして付ける（traceable。再現の証拠は作らない）。
import { checkUse, type UseAnswer, type UseRequest } from "./gate";
import type { FetchState, Traced } from "./provenance";
import { RAIN_COOL, rainCoolComponentParams, type RainCoolResult, runRainCoolTraced } from "./rainCool";
import type { WeatherRow } from "../types";
import { type HourDay, seriesOfHours } from "./series";
import type { Series } from "./types";

export const RAIN_COOL_NAME = `${RAIN_COOL.id}@${RAIN_COOL.version}`;

/**
 * 降水と気温の下がりの重なり（recipe.rainCool@1）を、公開の経路で走らせる。パラメータは登録の値だけ（画面からは変えない）。
 * rain：対象の期間の時別の降水量。temp：対象の期間の 2 時間前からの時別の気温（seriesOfHours で、実際の行から作ったもの）。
 */
export function rainCoolPublic(
  rain: Series,
  temp: Series,
  target: { from: string; to: string },
  req: Pick<UseRequest, "dataUse" | "claimUse" | "fetchedAt" | "now">,
  fetched: { rain?: FetchState[]; temp?: FetchState[] } = {},
): { answer: UseAnswer; traced?: Traced<RainCoolResult> } {
  const params = { rainAt: RAIN_COOL.params.rainAt.value, lag: RAIN_COOL.params.lag.value };
  const answer = checkUse(RAIN_COOL_NAME, { ...req, channel: "public", inputs: [rain, temp], params, componentParams: rainCoolComponentParams() });
  if (!answer.ok) return { answer };
  return { answer, traced: runRainCoolTraced(rain, temp, target, { kind: "production" }, {}, fetched) };
}

/** 1日の時別の値（画面の store の getHours）。fetchedAt は取得の時刻（ms）。 */
export interface DayHours {
  rows: readonly WeatherRow[];
  fetchedAt?: number;
}

const nextDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * その日（確定した過去の観測）の、降水と気温の下がりの重なり。画面は時別の行を渡すだけで、系列は実際の行から作る（seriesOfHours）。
 * 前の日は、2時間の下がりを求めるために借りる（前の日の 22時〜）。取得の時刻は、2日のうちの早い方（遅い時刻で確定日に広げない）。
 */
export function rainCoolOfDay(
  where: string,
  date: string,
  hours: { prev: DayHours; day: DayHours },
  req: Pick<UseRequest, "now"> = {},
): { answer: UseAnswer; traced?: Traced<RainCoolResult>; fetchedAt?: string } {
  const prevDate = nextDay(date, -1);
  const times = [hours.prev.fetchedAt, hours.day.fetchedAt].filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  const fetchedAt = times.length ? new Date(Math.min(...times) + 9 * 3_600_000).toISOString().slice(0, 16) : undefined;
  const target = { from: `${date}T00:00`, to: `${nextDay(date, 1)}T00:00` };
  const days: HourDay[] = [
    { date: prevDate, rows: hours.prev.rows },
    { date, rows: hours.day.rows },
  ];
  const opts = { where, ...(fetchedAt ? { fetchedAt } : {}) };
  const rain = seriesOfHours("hour.rain", days, target, opts);
  const temp = seriesOfHours("hour.temp", days, { from: `${prevDate}T22:00`, to: target.to }, opts);
  return { ...rainCoolPublic(rain, temp, target, { dataUse: "past-observed", claimUse: "fact", ...(fetchedAt ? { fetchedAt } : {}), ...req }), ...(fetchedAt ? { fetchedAt } : {}) };
}
