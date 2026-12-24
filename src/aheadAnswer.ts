// この先 3 日の答え（段3 の 2 つ目）を、画面が取った行から作る入口。ここは見る日と相手の日を並べ、読み込みを待つだけ：
// 比べと数えは状態（shared/claims/ahead.ts）、文は言葉（shared/words/ahead.ts）。4 つの問いの対応表（shared/claims/questions.ts）の「この先」。
import { aheadState } from "../shared/claims/ahead";
import { addDays } from "../shared/dates";
import { type CompareMode, dayOf } from "../shared/facts";
import { sameDateBack } from "../shared/prevYear";
import type { Said } from "../shared/said";
import type { WeatherRow } from "../shared/types";
import { aheadSaid } from "../shared/words/ahead";
import type { DayState } from "./todayAnswer";

/** この先の日の数（明日から）。 */
export const AHEAD_DAYS = 3;

/**
 * この先の日（明日から 3 日）と、それぞれの相手。相手は比べ方の画面と同じ（12/18 渡辺さん「比べ方に合わせてください」：App の partner を渡す）。
 * 渡さないときは前年の同じ日付（閏日は null）。
 */
export const aheadPairs = (today: string, partnerOf: (day: string) => string | null = sameDateBack): { day: string; partner: string | null }[] =>
  Array.from({ length: AHEAD_DAYS }, (_, i) => addDays(today, i + 1)).map((day) => ({ day, partner: partnerOf(day) }));

type Side = { row: WeatherRow | null; state: DayState };
const waiting = (x: Side | null) => x != null && x.state === "empty" && !x.row;

/**
 * この先 3 日の答え。days は aheadPairs の順に、その日（予報）と相手の行（store.getDay の row と state、相手の日が無ければ null）。
 * どれかがまだ読み込み中（empty）なら null（途中で数を言い切らない）。
 */
export function aheadAnswer(today: string, days: readonly { a: Side; b: Side | null }[], mode: CompareMode = "sameDate", partnerOfToday: string | null = null): Said | null {
  if (days.some(({ a, b }) => waiting(a) || waiting(b))) return null;
  return aheadSaid(aheadState(dayOf(today), { mode, partnerOfToday: partnerOfToday == null ? null : dayOf(partnerOfToday) }, days.map(({ a, b }) => ({ row: a.row, partnerRow: b?.row ?? null }))));
}
