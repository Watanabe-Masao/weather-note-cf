// 「明日の朝は ◯℃ まで下がる」と下がる向きで言ってよいかの決め方（正本はここ 1 か所）。
// 12/16 23:32 の実機（「いま 11.7℃。…明日の朝は 12.0℃ まで」と、いまより高い値に下がる向きの言葉）から、段3 中の決まり①。
// 向きの言葉は、比べる 2 つの値の差の符号と合うときだけ（見せる桁 0.1℃ で比べる）。比べのもとが無ければ言わない（下がるとは分からない）。
// 読む所：まとめの気温の行・今日の分け方（文は shared/words/nextMorning.ts）と、1 日の気づき（shared/insights/day.ts の day.nextMorning）。
import { roundJma } from "./numbers";

/** from（今日なら今の観測、今日でない日はその日の最低）が、明日の最低 next より高いか。見せる桁で比べる。from が無ければ false。 */
export function nextMorningFalls(from: number | null | undefined, next: { v: number }): boolean {
  return from != null && Number.isFinite(from) && roundJma(from, 1) > roundJma(next.v, 1);
}
