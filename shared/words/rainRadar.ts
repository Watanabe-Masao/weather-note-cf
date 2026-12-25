// 言葉：雨雲レーダーの短い言葉と、段の幅の字。状態（shared/claims/rainRadar.ts）の名前から選ぶだけで、数えない・比べない。
// 取れなかった・読み込み中・予報の無い所を、雨なしと分けて言う。
import type { RadarBrief, RainBand, RainStart } from "../claims/rainRadar";
import { type Said, say, sayClock } from "../said";

const dayWord = (tomorrow: boolean): Said => (tomorrow ? say`あす ` : say``);

function startSaid(s: RainStart): Said {
  switch (s.kind) {
    case "moment":
      return say`${sayClock(s.clock)}ごろ雨`;
    case "hour":
      return say`${s.hour}時台に雨`;
    case "span":
      return say`${sayClock(s.clock)}〜${sayClock(s.end)}に雨`;
  }
}
/** 雨なしの終わりの先のこと。 */
const BEYOND: Readonly<Record<NonNullable<Extract<RadarBrief, { kind: "dry" }>["beyond"]>, Said>> = { unknown: say`その先は分からない`, gap: say`その先は一部予報なし`, lost: say`一部取れず` };
/** 雨雲レーダーの短い言葉。雨の予報は「◯の見込み」。 */
export function radarSaid(b: RadarBrief): Said {
  switch (b.kind) {
    case "lost":
      return say`取れず`;
    case "old":
      return say`一覧が古い`;
    case "loading":
      return say`読み込み中`;
    case "raining":
      return say`いま雨`;
    case "rain":
      return say`${dayWord(b.tomorrow)}${startSaid(b.start)}の見込み`;
    case "dry": {
      // 結論（雨なし）を先に、どこまでかを後ろの括弧に（rd-25、12/18 渡辺さん「勧めで」：「あす 5:00まで雨なし」は 5 時から降るように読めた）。
      const until = say`${dayWord(b.tomorrow)}${sayClock(b.until)} まで`;
      return b.beyond ? say`雨なし（${until}。${BEYOND[b.beyond]}）` : say`雨なし（予測は ${until}）`;
    }
  }
}

/** 段の幅（凡例の字 shared/rainNow.ts RAIN_LEVELS の label と同じ形。同じかは試験が見る）。 */
export const bandSaid = (b: RainBand): Said => (b.from === null ? say`${b.to}未満` : b.to === null ? say`${b.from}以上` : say`${b.from}〜${b.to}`);
