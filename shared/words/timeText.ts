// 言葉：時間の長さと、時間の添え書き。数は状態の側・書式の側が決めた物をそのまま受け取る。文につなぐ所が受けるので、文字で返す。

/** 日の出・日の入りが無い日。 */
export const NO_CLOCK = "なし";
/** 1 時間の日照。分は書式の済んだ字。 */
export const minutesText = (minutes: string): string => `${minutes}分`;
/** 昼の長さ（「10時間41分」）。minutes は 2 桁にそろえた字。 */
export const hoursMinutesText = (hours: number, minutes: string): string => `${hours}時間${minutes}分`;
/** 時間から出す日の最高・最低の添え書き（12/4 16:30 渡辺さん）。 */
const EXTREME: Readonly<Record<"pressure" | "visibility" | "other", string>> = { pressure: "気圧の最高・最低", visibility: "視程の最小・最大", other: "最高・最低" };
export const extremeWaitText = (item: keyof typeof EXTREME, need: number): string => `${EXTREME[item]}は、観測が${need}時間分そろってから表示します。`;
export const SEEN_RANGE = "観測できた範囲";
/** 予報から借りた値の注記（BandMap・根拠のシートと同じ言い方）。日差しの値は日射（item は null）。 */
export const lentText = (item: string | null): string => `＊${item ?? "日射"}は予報の値で補った値`;
