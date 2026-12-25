// 言葉：天気の合成の絵に添える小さな字の印。大雨などを伴うか（shared/ids/weather.ts の compoundOf）は、描く側が受けた答えで決める。
import { type Said, say } from "../said";

/** 大雨などを伴う天気の印。 */
export const HEAVY_SIGN: Said = say`大`;
