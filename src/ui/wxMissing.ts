import { addDays } from "../../shared/dates";
import type { NoValueWhy } from "../../shared/availability";
import type { WeatherRow } from "../../shared/types";

/**
 * 天気の印が無い時刻の理由（12/2 渡辺さん「— ではなくアイコンありませんでしたっけ」：値が無いときの印、11/25 の決まり）。
 * 昨日・今日は、気象庁の時間別の表の天気が遅れて入る（日をまたいだ直後の 24時など）ので「まだ」。行が公表前の印を持つときも「まだ」。
 * それより前は、記録が無い「欠測」（天気は 3 時間おきの記録で、夜は日照も無いので推定もしない）。
 */
export function wxMissing(rows: readonly WeatherRow[], hours: readonly number[], day: string, today: string): NoValueWhy {
  if (rows.some((r) => hours.includes(r.n) && r.unpublished?.includes("weather"))) return "pending";
  return day >= addDays(today, -1) ? "pending" : "absent";
}
