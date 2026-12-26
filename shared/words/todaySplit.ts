// 言葉：今日の「ここまで／このあと」の下の 1 行。状態（shared/claims/todaySplit.ts）の名前から文を選ぶだけで、数えない・比べない。
import type { RestRainState, RestTempState } from "../claims/todaySplit";
import { type Said, say, sayClock, sayNumber } from "../said";
import { nextMorningSaid } from "./nextMorning";

const only = (known: number | null): Said => (known === null ? say`` : say`（予報のある ${known} 時間分）`);

/**
 * 気温の行。「もう過ぎました」は言わない（観測と時間ごとの予報だけでは、このあとにもっと上がらないとは言い切れない）。
 * 主語は決定①の「今日ここまで」。言うことが無ければ null。
 */
export function restTempSaid({ high, rest, next }: RestTempState): Said | null {
  const highSaid = high && say`今日ここまでの最高は${high.at ? sayClock(high.at) : say`${high.n}時`}の ${sayNumber(high.v, 1)}℃。`;
  const restSaid = rest && say`このあと（${rest.from}〜${rest.to}時）は ${sayNumber(rest.lo, 1)}${rest.hi === null ? say`` : say`〜${sayNumber(rest.hi, 1)}`}℃ の見込み${only(rest.known)}。`;
  const nextSaid = next && say`${nextMorningSaid(next, say`まで下がりそう`)}。`;
  return highSaid || restSaid || nextSaid ? say`${highSaid ?? say``}${restSaid ?? say``}${nextSaid ?? say``}` : null;
}

/** 雨の行。このあとの合計は 0.5mm に届かない（0.4mm でもありうる）ので、過ぎた日とそろえて「0.5mm 以上の」と言う（12/13 完了審査 F-04、渡辺さん J3）。 */
export function restRainSaid(r: RestRainState): Said | null {
  if (r === null) return null;
  return r.kind === "dry" ? say`このあと 0.5mm 以上の雨の予報はありません。` : say`このあと雨 ${r.atLeast ? say`少なくとも ` : say``}${sayNumber(r.mm, 1)}mm の予報。`;
}

/** 雨の合計に添える言葉：そろっていなければ「（N時間分）」。 */
export const rainPartSaid = (known: number | null): Said | null => (known === null ? null : say`（${known}時間分）`);
