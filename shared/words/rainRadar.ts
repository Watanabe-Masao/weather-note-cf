// 言葉：雨雲レーダーの短い言葉と、段の幅の字。状態（shared/claims/rainRadar.ts）の名前から選ぶだけで、数えない・比べない。
// 取れなかった・読み込み中・予報の無い所を、雨なしと分けて言う。
import type { FrameGap, RadarBrief, RainBand, RainStart, Span } from "../claims/rainRadar";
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

const spanText = ({ h, m }: Span): string => (h && m ? `${h}時間${m}分` : h ? `${h}時間` : `${m}分`);
/** 今からの隔たり（「40分前」「1時間後」「2〜3時間後」「30分〜1時間30分後」）。読み上げと文につなぐので、文字で返す。 */
export function frameGapText(g: FrameGap): string {
  switch (g.kind) {
    case "now":
      return "今";
    case "ago":
      return `${spanText(g.at)}前`;
    case "ahead":
      return `${spanText(g.at)}後`;
    case "across":
      return `${spanText(g.from)}前〜${spanText(g.to)}後`;
    case "hours":
      return `${g.from}〜${g.to}時間後`;
    case "between":
      return `${spanText(g.from)}〜${spanText(g.to)}後`;
  }
}
