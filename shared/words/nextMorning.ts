// 言葉：明日の朝の最低（まとめの気温の行と、今日の分け方が同じ文を使う）。
// 12/16 23:32 の実機：「いま 11.7℃（23:20観測）。…明日の朝は 12.0℃ まで」と、いまより高い値に下がる向きの言葉を付けていた（段3 中の決まり①）。
//   - 今の観測が明日の最低より高い → 下がる向きで言う（「明日の朝は ◯℃ まで」）
//   - 同じか低い、または今の観測が無い → 予報の値だけ言う（「明日の最低の予報は ◯℃」）。下がると言い切らない
// どちらかの決め方は shared/nextMorning.ts（1 日の気づき shared/insights/day.ts も同じ）。
import type { NextMorning } from "../claims/todaySplit";
import { type Said, say, sayNumber } from "../said";

/** falling は下がる向きの言い方（まとめの行は「まで」、今日の分け方は「まで下がりそう」）。 */
export const nextMorningSaid = ({ v, falls }: NextMorning, falling: Said): Said =>
  falls ? say`明日の朝は ${sayNumber(v, 1)}℃ ${falling}` : say`明日の最低の予報は ${sayNumber(v, 1)}℃`;
