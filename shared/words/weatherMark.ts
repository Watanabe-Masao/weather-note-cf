// 言葉：天気の合成の絵に添える小さな字の印。大雨などを伴うか（shared/ids/weather.ts の compoundOf）は、描く側が受けた答えで決める。
import { type Said, say } from "../said";

/** 大雨などを伴う天気の印。 */
export const HEAVY_SIGN: Said = say`大`;

/** 天気の概況がまだ無い日の、推定した天気の説明（title）と読み上げの名前。文字で受ける欄なので、文字で返す。 */
export const estimatedTitle = (weather: string): string => `${weather}（推定：日照と降水から。気象庁の天気概況はまだ）`;
export const estimatedName = (weather: string): string => `${weather}（推定）`;
