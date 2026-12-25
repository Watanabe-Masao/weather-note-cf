// 空気質の読み方（2026-11-25 渡辺さん「大気質の UI」）。数字はモデルの値（CAMS）か、実測（そらまめくん、管理者だけ）。
//
// 決まり（design-system 4.0a）：どれが誰の値かを文に書く。CAMS は「予測」（今日と先の日）または「モデルの値」（過ぎた日）。
// 環境省の基準（PM2.5 の環境基準 1日平均 35 µg/m³ 以下、注意喚起の暫定的な指針 1日平均 70 µg/m³ を超えるとき）は日平均の値なので、
// 日平均とだけ並べる（1時間ごとの値とは比べない）。黄砂には気象庁の µg/m³ の目安が無いので、多い・少ないは言わず、
// いちばん多い時刻と値だけを言う。1日の時間がそろっていなければ「取得できた範囲」と添える（thread-rules）。
// PM2.5 の時間がそろっていない日は「日平均」と言わず「取得できた N時間の平均」と書き、基準の内側・外側も言わない
// （基準は参考として並べるだけ。11/25 レビュー）。
//
// 入口：状態（shared/claims/airSummary.ts）を作り、言葉（shared/words/airSummary.ts）で書く。
import type { AirHour, MeasuredHour } from "../shared/airQuality";
import { AIR_STANDARDS } from "../shared/airStandards";
import { type AirDay, type AirHours, airSummaryOf, type AirKind, dustDayOf, measuredMissingOf, measuredSpanOf, outHourOf, pmDayOf } from "../shared/claims/airSummary";
import type { Said } from "../shared/said";
import * as words from "../shared/words/airSummary";

export { type AirDay, airDay, measuredMean, overShown } from "../shared/claims/airSummary";
export { AIR_STEPS, airStepOf } from "../shared/claims/airSummary";
export { airStepSaid, camsWord } from "../shared/words/airSummary";

/** 環境省の PM2.5 の環境基準（1日平均、µg/m³ 以下）と、注意喚起の暫定的な指針（1日平均がこれを超えるとき）。正本は shared/airStandards.ts（P1c-1）。 */
export const PM25_STANDARD = AIR_STANDARDS.pm25.dayMean;
export const PM25_ALERT = AIR_STANDARDS.pm25.alertDayMean;

/** まとめの大気の行に足す1文（数字・基準・目安を並べる）。値が1時間も無い・読み込み中なら null（無いことを「少ない」とは言わない）。 */
export function airSummaryText(r: AirHours | null): string | null {
  const s = airSummaryOf(r);
  return s && words.airSummaryText(s);
}

/**
 * まとめ（概要）の空気の欄の1行（11/30 渡辺さん）：数字・基準・出どころの細かい所は空気の面に任せ、ここは要点だけ。
 *   黄砂がふだんの目安を超える時間がある → 「黄砂は13時ごろ、ふだんの目安を超える見込み（CAMS の予測）」
 *   PM2.5 の日平均（24時間そろった日だけ）が環境基準を超える → そう言う
 *   どちらも内側と確かめられた → 「PM2.5 は環境基準の内側、黄砂はふだんの目安の内側」
 * 確かめられない（時間がそろわない・ふだんの目安が無い）ときは、数字を並べる文（airSummaryText）：無いことを「少ない」と言わない。
 * 誰の値かは必ず添える（design-system 4.0a）。
 */
export function airGistText(r: AirHours | null): string | null {
  const s = airSummaryOf(r);
  return s && words.airGistText(s);
}

/** その時刻の値（無ければ null）。 */
export const airAt = (hours: AirHour[], h: number): AirHour | null => hours.find((x) => x.h === h) ?? null;

/** PM2.5 の日平均の読み方（環境省の基準と並べる）。 */
export function pmReading(d: AirDay, kind: AirKind): string | null {
  const pm = pmDayOf(d);
  return pm && words.pmReadingText(pm, kind);
}

/** 黄砂の読み方：いちばん多い時刻と値だけ。 */
export function dustReading(d: AirDay, kind: AirKind): string | null {
  const dust = dustDayOf(d);
  return dust && words.dustReadingText(dust, kind);
}

/** 実測：いちばん新しい PM2.5 のある時間（その1時間の終わりの時）と値。 */
export function latestMeasured(hours: MeasuredHour[]): MeasuredHour | null {
  return [...hours].reverse().find((x) => typeof x.pm2_5 === "number" && Number.isFinite(x.pm2_5)) ?? null;
}

/** 実測の PM2.5 の平均のラベル。done は終わった日か。 */
export const measuredLabel = (m: { n: number } | null, done: boolean): Said => words.measuredLabelSaid(measuredSpanOf(m, done));
/** 実測の無い日の言い方（まだ出ていない・途中・無いを分ける）。 */
export const measuredMissing = (date: string, newestOut: string | null | undefined): Said => words.measuredMissingSaid(measuredMissingOf(date, newestOut));
/** 止まっているとき：どこまで出ているか。 */
export const measuredUntil = (newestOut: string): Said => words.measuredUntilSaid(outHourOf(newestOut));
