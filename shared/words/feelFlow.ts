// 言葉：体感の一日の流れの札（2026-12-29 渡辺さん）。状態（shared/claims/feelFlow.ts）の名前から文を選ぶだけで、数えない・比べない。
// 暖かい・寒いと要因の言い方は、すぐ下の札「体感が変わったわけ」（./feelReason.ts）と同じ物を使う。
import type { FeelFlow, FeelRun } from "../claims/feelFlow";
import type { Exposure, FeelBaseDay, FeelPart } from "../claims/feelReason";
import { type Said, say, sayNumber } from "../said";
import { become, beforeName, contrastSaid, feltJoin, feltSaid, FORECAST_MARK, PART_NAME, REASON } from "./feelReason";

export const FEEL_FLOW_HEAD: Said = say`体感の一日の流れ`;
/** 図の題：数の単位と、比べる元。 */
export const flowSpanSaid = (pair: FeelBaseDay | null): Said => say`${beforeName(pair)}の同じ時間との体感の差（℃）`;
/** 図の下の字：時間帯の名前、区切りの時刻、予報の印。 */
export const flowPart = (id: FeelPart): Said => PART_NAME[id];
export const flowHour = (n: number, last: boolean): Said => say`${sayNumber(n, 0)}${last ? say`時` : say``}`;
export const FLOW_AHEAD: Said = FORECAST_MARK;

/** 区間の言い方：「夕方までは」「朝から昼過ぎまでは」「夜は」。 */
const spanOf = (r: FeelRun): Said =>
  r.alone ? say`${PART_NAME[r.first]}は` : r.first === "predawn" ? say`${PART_NAME[r.last]}までは` : say`${PART_NAME[r.first]}から${PART_NAME[r.last]}までは`;
/** 後の区間：一日の終わりまで続けば「昼前からは」。夜から始まれば「夜にかけては」（渡辺さんの例文）。 */
const thenOf = (r: FeelRun): Said => (r.last !== "late" || r.first === "late" ? spanOf(r) : r.first === "night" ? say`夜にかけては` : say`${PART_NAME[r.first]}からは`);
const joinSaid = (r: FeelRun): Said => say`${r.by ? REASON[r.by][r.way] : say``}${feltJoin(r.felt, r.slight)}`;

/** 一日の流れの文。1 つ目と 2 つ目の間で折れる。apart＝2 つの文なので、行を必ず分ける。 */
export function flowSaid(f: FeelFlow, exposure: Exposure, pair: FeelBaseDay | null): { lines: readonly Said[]; apart: boolean } {
  const shade = exposure === "shade";
  const at = shade ? say`日かげでは、` : say``;
  const base = beforeName(pair);
  switch (f.kind) {
    case "turn": {
      const [a, b] = f.runs;
      const first = say`${at}${spanOf(a)}${base}より`;
      // 観測の区間と、予報の入る区間は、文を分ける
      return b.forecast
        ? { lines: [say`${first}${feltSaid(a, true)}。`, say`${thenOf(b)}${feltSaid(b, false)}`], apart: true }
        : { lines: [say`${first}${joinSaid(a)}、`, say`${thenOf(b)}${feltSaid(b, true)}`], apart: false };
    }
    case "contrast":
      return { lines: contrastSaid(f.contrast, f.band, shade, f.over, pair), apart: f.contrast.other.later };
    case "same":
      return { lines: [say`${at}一日を通して${base}と`, say`ほぼ同じ体感${become(f.over)}`], apart: false };
    case "top": {
      const s = f.say;
      return { lines: [say`${at}${f.ahead ? say`見込みも入れると、` : say``}${base}といちばん違うのは${PART_NAME[f.band]}で、`, "felt" in s ? feltSaid({ ...s, by: "by" in s ? s.by : null }, f.over) : say`暖かいか寒いかは、はっきりしません`], apart: true };
    }
    case "gap":
      return { lines: [say`値のそろわない時間があるので、`, say`一日の流れは言えません`], apart: false };
  }
}
