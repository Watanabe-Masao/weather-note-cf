// 言葉：空気がよく乾いた日の一言（2026-12-29 渡辺さん）。状態（shared/claims/dryDay.ts）から文を選ぶだけで、数えない・比べない。
// 体感の一言の下に、別の文で置く（体感が変わったわけとは言わない）。注意報は予想で出るので、注意報のことは書かない。
import type { DryDay } from "../claims/dryDay";
import { type Said, say, sayNumber } from "../said";

export const drySaid = (d: DryDay): Said => (d.forecast ? say`空気はよく乾く見込み` : say`空気はよく乾いた`);
/** 根拠の値。 */
export const dryWhySaid = (d: DryDay): Said => say`最小湿度${sayNumber(d.minimum, 0)}%・実効湿度${sayNumber(d.effective, 0)}%`;
