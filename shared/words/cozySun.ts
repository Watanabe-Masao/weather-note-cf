// 言葉：風をよけられる日なたの一言（2026-12-30 渡辺さん「暖かくを避けるならポカポカとか」）。状態（shared/claims/cozySun.ts）から文を選ぶだけで、数えない・比べない。
// 「暖かく」は前の日と比べる言葉（./feelReason.ts）なので、ここでは使わない。場所によって違うので「かも」で止める。
import type { CozySun } from "../claims/cozySun";
import { type Said, say, sayNumber } from "../said";
import { FORECAST_MARK, PART_NAME } from "./feelReason";

export const cozySaid = (c: CozySun): readonly [Said, Said] => [say`風をよけられる日なたなら、`, c.over ? say`ポカポカしたかも` : say`ポカポカするかも`];
/** いつの話か。 */
export const cozyWhenSaid = (c: CozySun): Said => say`${PART_NAME.noon}（${sayNumber(c.from, 0)}〜${sayNumber(c.to, 0)}時）${c.forecast ? say`の${FORECAST_MARK}` : say``}`;
