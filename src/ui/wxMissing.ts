import type { NoValueWhy } from "../../shared/availability";
import type { WeatherRow } from "../../shared/types";
import { wxMissText } from "../fetchedSaid";

/**
 * 天気の印が無い時刻の理由（12/2 渡辺さん「— ではなくアイコンありませんでしたっけ」：値が無いときの印、11/25 の決まり）。
 * 12/4（R3-04・R3-11、渡辺さん）：日付（昨日・今日か）で「まだ」「欠測」に寄せない。値の欄と同じ基準（shared/availability.ts whyMissing）。
 * - 元の表に × がある → 欠測。/// → 観測値なし（気象庁の凡例で「欠測、または観測していない」。12/4 訂正）
 * - 空欄・行なし・空欄から立てた未公表の印 → 判定できない（まだ出ていないのか、観測していないのかを記録から決められない）
 * - アメダスから番号は届いたが、まだ確かめていない番号 → 判定できない（観測の欠測ではない。説明に番号を出す）
 */
export function wxMissing(rows: readonly WeatherRow[], hours: readonly number[]): NoValueWhy {
  if (wxCodes(rows, hours).length) return "undetermined";
  const here = rows.filter((r) => hours.includes(r.n));
  if (here.some((r) => (r.raw?.weather ?? "").includes("×"))) return "absent";
  if (here.some((r) => (r.raw?.weather ?? "").includes("///"))) return "unobserved";
  return "undetermined";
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
  return wxMissText(codes.length ? { kind: "codes", codes } : { kind: why === "absent" || why === "unobserved" ? why : "blank" });
}
