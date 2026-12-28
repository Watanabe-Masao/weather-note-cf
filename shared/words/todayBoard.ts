// 今日のページの札の、いつも出す言葉（見出し・線の読み方・条件の添え書き）。差と向きを言う文は todayPair.ts・ahead.ts。
// どれを出すかは、値があるか・相手の日があるかだけで決まる。読むのは src/ui/today/TodayBoard.tsx だけ。
import { type Said, say, sayNumber } from "../said";

/** 今日の答えの文が無い間の、気温の流れの札の答えの段。 */
export const FLOW_HEAD: Said = say`今日の気温の流れ`;
/** 図のものさしの「いま」（図の字の幅を測るので、ただの文字）。 */
export const NOW_NAME = "いま";
/** 気温の流れの線の読み方。partner は比べる日の名前（時間ごとの値が無ければ null）。 */
export const flowLinesSaid = (partner: Said | null): Said => (partner === null ? say`●＝今日` : say`実線・●＝今日　破線・○＝${partner}`);

/** 6 つの値をまとめた札の見出し。 */
export const DECK_HEAD: Said = say`今日の値`;
/** 日ごとの値の名前。 */
export const DAY_LABEL: Readonly<Record<"sun" | "wind" | "humidity", Said>> = { sun: say`日照`, wind: say`風`, humidity: say`湿度` };
/** 日照の札の条件：昼の長さ（時間）。 */
export const dayLengthSaid = (hours: number): Said => say`昼の長さ ${sayNumber(hours, 1)}h`;
/** 風・湿度の札の条件。 */
export const DAY_MEAN: Said = say`1日の平均`;

/** この先 3 日の答えを待つ間。 */
export const AHEAD_WAIT: Said = say`この先の予報を読み込んでいます`;
