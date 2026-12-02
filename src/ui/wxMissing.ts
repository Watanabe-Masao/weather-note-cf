import { addDays } from "../../shared/dates";
import type { NoValueWhy } from "../../shared/availability";
import type { WeatherRow } from "../../shared/types";

/**
 * 天気の印が無い時刻の理由（12/2 渡辺さん「— ではなくアイコンありませんでしたっけ」：値が無いときの印、11/25 の決まり）。
 * 昨日・今日は、気象庁の時間別の表の天気が遅れて入る（日をまたいだ直後の 24時など）ので「まだ」。行が公表前の印を持つときも「まだ」。
 * それより前は、記録が無い「欠測」（天気は 3 時間おきの記録で、夜は日照も無いので推定もしない）。
 */
export function wxMissing(rows: readonly WeatherRow[], hours: readonly number[], day: string, today: string): NoValueWhy {
  // 番号は届いたが、まだ確かめていない番号（shared/amedasWeather.ts）：待っても文字にならないので「欠測」。
  if (wxCodes(rows, hours).length) return "absent";
  if (rows.some((r) => hours.includes(r.n) && r.unpublished?.includes("weather"))) return "pending";
  return day >= addDays(today, -1) ? "pending" : "absent";
}

/**
 * アメダスから届いたが、まだ確かめていない天気の番号（worker/src/amedas.ts が raw.weatherCode に残す。12/2 0〜1時の天気が無かった件）。
 * 推測で文字にはせず、印の説明に番号を出す。
 */
export function wxCodes(rows: readonly WeatherRow[], hours: readonly number[]): string[] {
  return [...new Set(rows.filter((r) => hours.includes(r.n) && r.raw?.weatherCode).map((r) => r.raw.weatherCode))];
}

/** 印の説明（読み上げ・押したとき）。 */
export function wxMissingDetail(rows: readonly WeatherRow[], hours: readonly number[], why: NoValueWhy): string {
  const codes = wxCodes(rows, hours);
  if (codes.length) return `気象庁の天気の番号 ${codes.join("・")}（まだ確かめていない番号のため、文字にしていません）`;
  return why === "pending" ? "気象庁の天気の記録がまだ出ていない" : "この時刻の前後に気象庁の天気の記録が無い";
}
