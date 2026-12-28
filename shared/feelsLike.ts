// 体感温度（一般の式）：オーストラリア気象局の、日かげの体感温度（Steadman 1994、日差しを入れない式）。
//   体感温度 = 気温 + 0.33 × 水蒸気圧(hPa) − 0.70 × 10 m の風速(m/s) − 4.00
// 2026-12-28 渡辺さん：「体感温度は一般的な式があるのねサーバーで計算しますが、肌感はまだβ版なのでアプリ側で計算します」。
// 肌感（shared/feel.ts）とは別の物：肌感は温度ではない指数で、℃ を付けず、端末で計算する。ここの値を肌感に混ぜない・肌感から作らない。
// 計算するのはサーバーだけ（worker/src/computedItems.ts が保存する）。画面・札・記事は、保存した値を読む。
//
// 風：式は 10 m の風が前提。高知の風速計は、2023-03-02 から 58.8 m、それまでは 15.5 m ほど（shared/availability.ts）。
// べき乗の式で 10 m の値に直す。指数 0.3 は、2023 年の移設の前後で毎時の風速の平均が 1.70 → 2.51 m/s と変わった幅
// （research/black-globe-estimate の wconv、4〜10 月）が、高さ 15.5 → 58.8 m の指数で 0.29 に当たることから。
// 移設では場所も変わったので、高さだけの差ではない：目安の値で、前後の体感温度を 0.1℃ の細かさで比べない。
import { roundJma } from "./numbers";
import { digitsOf } from "./shownDigits";
import { vaporPressureOf } from "./vapor";

/** 式・係数・風の直し方の版。変えたら上げる（保存した値を計算し直す合図）。 */
export const FEELS_LIKE_VERSION = 1;
export const WIND_EXPONENT = 0.3;
const FORMULA_WIND_HEIGHT = 10;

/** 風速計の高さ（m）の風を、10 m の風に直すときの割合。 */
export const windTo10 = (height: number): number => (FORMULA_WIND_HEIGHT / height) ** WIND_EXPONENT;

/** 体感温度（℃、0.1℃ の桁）。t は気温℃、h は湿度%、v10 は 10 m の風速 m/s。 */
export const feelsLikeOf = (t: number, h: number, v10: number): number => roundJma(t + 0.33 * vaporPressureOf(t, h) - 0.7 * v10 - 4, digitsOf("℃"));
