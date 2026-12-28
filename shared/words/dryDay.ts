// 言葉：空気がよく乾いた日の一言（2026-12-29 渡辺さん）。状態（shared/claims/dryDay.ts）から文を選ぶだけで、数えない・比べない。
// 線は乾燥注意報の基準だが、注意報は予想で出るので、注意報のことは書かない。
import type { DryDay } from "../claims/dryDay";
import { type Said, say, sayNumber } from "../said";

export const drySaid = (d: DryDay): Said => say`空気がよく乾いた一日${d.forecast ? say`になりそう` : say`でした`}`;
/** わけ（値）。 */
export const dryWhySaid = (d: DryDay): Said => say`${d.forecast ? say`見込みは、` : say``}最小湿度${sayNumber(d.minimum, 0)}%、実効湿度${sayNumber(d.effective, 0)}%（木の乾き具合）`;
