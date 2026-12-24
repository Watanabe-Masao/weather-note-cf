// 今日の答え（段3 の 1 つ目、12/17 渡辺さん「よろしくお願いします」：案 A）を、画面が取った行から作る入口。ここは相手の日を決め、読み込みを待つだけ：
// 比べは状態（shared/claims/todayPair.ts）、文と札の言葉は言葉（shared/words/todayPair.ts）。4 つの問いの対応表（shared/claims/questions.ts）の「今日」。
// 相手は比べ方の画面と同じ（12/18 渡辺さん「比べ方に合わせてください」）。はじめは前年の同じ日付で、閏日は相手なし（shared/prevYear.ts sameDateBack）。
import { pairVersus, todayPair, type TodayPairAnswer } from "../shared/claims/todayPair";
import { type ChosenCompare, clockOf, type CompareMode, dayOf, type FetchedDay } from "../shared/facts";
import { sameDateBack } from "../shared/prevYear";
import type { WeatherRow } from "../shared/types";
import { pairVersusSaid, type PairVersusSaid, todayPairSaid, type TodayPairSaid } from "../shared/words/todayPair";

/** 何と比べたか（vs）と答え。読み込み中は答えが無い（途中で「記録が無い」と言わない）。 */
export interface TodayAnswer {
  vs: PairVersusSaid;
  answer: { said: TodayPairSaid; figures: Pick<TodayPairAnswer, "max" | "min" | "rain"> } | null;
}

/** 今日の答えの相手のはじめ（比べ方を渡さないとき）：前年の同じ日付（閏日は null）。 */
export const todayPartner = (today: string): string | null => sameDateBack(today);

/** 今日の答えが言う項目。 */
const ANSWERED: readonly string[] = ["max", "min", "rain"];
/**
 * 今日の答えがもう言っている比べか（見ている日が今日、相手が前年の同じ日付、項目が最高・最低・降水のどれか）。
 * 比較の画面のシートの差の 1 文は、これが真のとき出さない（同じ差を 2 か所で言わない：結論は上の今日の答え、数は奥の表。12/17 段3）。
 */
export const todayAnswerSays = (today: string, day: string, partner: string | null | undefined, key: string, answerPartner: string | null = todayPartner(today)): boolean =>
  day === today && partner != null && partner === answerPartner && ANSWERED.includes(key);

const waiting = (x: FetchedDay | null) => !x || (x.state === "empty" && !x.row);

/** a は今日、b は相手の日（store.getDay の row と state）。hours は今日の時間の行（まだ無ければ null）。now は今の時刻（ミリ秒）。 */
export function todayAnswer(today: string, a: FetchedDay, b: FetchedDay | null, hours: readonly WeatherRow[] | null, now: number, mode: CompareMode = "sameDate", partner: string | null = todayPartner(today)): TodayAnswer {
  const day = dayOf(today);
  const chosen: ChosenCompare = { mode, partnerOfToday: partner == null ? null : dayOf(partner) };
  const vs = pairVersusSaid(pairVersus(day, chosen));
  if (partner != null && (waiting(a) || waiting(b))) return { vs, answer: null };
  const { state, ...figures } = todayPair(day, chosen, a, b, hours, clockOf(now));
  return { vs, answer: { said: todayPairSaid(state), figures } };
}
