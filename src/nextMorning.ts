// 今日の「明日の朝」の言い方（12/16 23:32 の実機：「いま 11.7℃（23:20観測）。…明日の朝は 12.0℃ まで」と、いまより高い値に
// 「まで」と下がる向きの言葉を付けていた。段3 中の決まり①）。
// まとめの気温の行（src/daySummaryLines.ts tempLine）と、今日の分け方（src/todaySplit.ts restWord）は、この 1 つの決め方を使う。
// 決め手は 2 つだけ：今の観測（アメダスのいちばん新しい 10 分の気温）と、明日の最低の予報。
//   - 今の観測が明日の最低より高い（見せる桁で比べる）→ 下がる向きで言う（「明日の朝は ◯℃ まで」）
//   - 同じか低い、または今の観測が無い → 予報の値だけ言う（「明日の最低の予報は ◯℃」）。下がると言い切らない
import { roundJma } from "../shared/numbers";

/** 明日の最低：値（比べに使う）と、表と同じ書き方の文字（見せる）。 */
export type NextLow = { v: number; text: string };

/** 下がる向きで言ってよいか。今の観測が無ければ言わない（下がるとは分からない）。見せる桁（0.1℃）で比べる。 */
export function nextMorningFalls(nowTemp: number | null | undefined, next: NextLow): boolean {
  return nowTemp != null && Number.isFinite(nowTemp) && roundJma(nowTemp, 1) > roundJma(next.v, 1);
}

/** 明日の朝の文。falls の言い方（まとめの行は「まで」、今日の分け方は「まで下がりそう」）は呼ぶ側の形、決め方は 1 つ。 */
export function nextMorningWord(nowTemp: number | null | undefined, next: NextLow, falling: "まで" | "まで下がりそう"): string {
  return nextMorningFalls(nowTemp, next) ? `明日の朝は ${next.text}℃ ${falling}` : `明日の最低の予報は ${next.text}℃`;
}
