// 1 mm 以上の雨が無い日の続き（streak.dryDays、agg.streak@1）の材料：公開の入口 aggregateOf の答えと、呼んだ引数の組。
// Finding は地点と期間を持たないので、ここで組にする（W2-02。呼ぶ側が別の期間と組にしないように）。
import { aggregateOf, type AggDay } from "../wpe/publicPeriod";
import type { Finding } from "../wpe/types";

/** 入口（aggregateOf）を呼んだときの引数と、返ってきた Finding。 */
export interface StreakInput {
  finding: Finding;
  meaning: string;
  where: string;
  frame: { from: string; to: string };
  /** 入口（aggregateOf）が返した facts.provisional：確定前（速報）の日。 */
  provisional: readonly string[];
}

/** 渡された日（古い順、今日を含まない）から作る。日が無い・入口が断ったら null。 */
export function rainDryOf(station: string, today: string, days: readonly AggDay[]): StreakInput | null {
  if (!days.length) return null;
  const frame = { from: days[0]!.date, to: today };
  const a = aggregateOf("streak.dryDays", station, [...days], frame);
  const finding = a.result && "finding" in a.result ? a.result.finding : undefined;
  if (!a.answer.ok || !finding || !a.facts) return null;
  return { finding, meaning: "streak.dryDays", where: station, frame, provisional: a.facts.provisional };
}
