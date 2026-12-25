// 言葉：台風の日の印（日の絵の横の「台」）と、その名前。印の種類の名前（決めるのは shared/typhoonForecast.ts）から選ぶだけで、数えない・比べない。
// 名前だけは文字で返す：受け取るのが title と aria-label の属性のため。
import { type Said, say } from "../said";

export const TYPHOON_SIGN: Said = say`台`;
type TyphoonArea = "storm" | "gale" | "warning";
const AREA: Readonly<Record<TyphoonArea, string>> = { storm: "暴風域", gale: "強風域", warning: "暴風警戒域（予報）" };
/** 「台風14号 強風域」。 */
export const typhoonTagText = ({ number, area }: { number: number; area: TyphoonArea }): string => `台風${number}号 ${AREA[area]}`;
