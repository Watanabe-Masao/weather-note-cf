// 気温と湿度から、水蒸気圧と露点を計算する式（この 1 か所だけ。12/28）。
// 1 時間ごとの露点と蒸気圧は気象庁の発表値があるので、計算しない。使うのは、発表値の無い 10 分ごとの観測と上空の観測だけ。
// 係数は 7.5／237.3（水の上のテテンスの式）。高知の 1 時間ごとの発表値と 984 回比べて、892 回は 0.1℃ の桁まで同じ、ほかも 0.1℃ の差。
// 係数を 17.62／243.12 にすると同じになるのは 794 回だった。湿度は整数の % で発表されるので、低い湿度ほど露点の誤差は大きくなる。
const A = 7.5;
const B = 237.3;
const E0 = 6.1078;

/** 水蒸気圧（hPa）。t は℃、h は %。丸めていない値。 */
export const vaporPressureOf = (t: number, h: number): number => ((E0 * h) / 100) * 10 ** ((A * t) / (B + t));

/** 露点（℃）。湿度が 0% 以下・100% より上なら null（計算できない）。丸めていない値。 */
export function dewPointOf(t: number, h: number): number | null {
  if (!(h > 0 && h <= 100)) return null;
  const x = Math.log10(vaporPressureOf(t, h) / E0);
  return (B * x) / (A - x);
}
