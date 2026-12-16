// 数の丸めの共通関数（2026-12-06。設計は Project の「claude/数と単位の扱いの正本_設計」、外部審査 12/6 の N1・N4）。
//
// ここは「どう丸めるか」だけを持つ。「どの量を・どこで・何桁に丸めるか（丸めないか）」は量の定義が持つ（審査 N0：
//   丸めの境目は、関数の return や JSON への書き出しではなく、名前と定義を持つ量を確定するところ）。
//   取得値の刻み（取得の契約）・演算の結果の規約（演算・特徴量・基準の定義）・表示の桁（表示の規約）は、別々の正本に置く。
//
// 丸め方（roundJma）は、気象庁「気象観測統計指針」第1部 第2章 2.3.8 の地上気象の規則：
//   - 四捨五入。ちょうど半分は大きい方（正の向き）へ：5.35 → 5.4、−5.35 → −5.3、−5.351 → −5.4。
//   - 高層の合成風の例外（負の半分を絶対値の大きい方へ）は対象にしない。
// 入力の解釈（審査 N4・C02・C03）：Number を、有効数字 15 桁で表した 10 進数として丸める（倍精度は 10 進 15 桁を必ず往復できる）。
//   1.005 は 10 進の 1.005（2 進では 1.00499…）として 1.01、−1.225 は −1.22。倍率を掛けて Math.round する方法は、それぞれ 1.00・−1.23 になる。
//   対象は気象の値の範囲（絶対値が 1e9 未満、小数 10 桁まで）。それより細かい 10 進の意図は扱わない。
// −0 は 0 にする（「−0.0」と出さない）。有限でない数は投げる（欠測を 0 にしない）。

const MAX_ABS = 1e9;

/** 有効数字 15 桁の 10 進の値（2 進数の表現の誤差を落とす）。 */
const decimal = (v: number): number => Number(v.toPrecision(15));

/** 気象庁の四捨五入（地上気象）で、小数 digits 桁に丸めた数。digits は 0〜10 の整数。 */
export function roundJma(v: number, digits: number): number {
  if (!Number.isFinite(v)) throw new Error(`roundJma：有限の数だけ（${v}）`);
  if (Math.abs(v) >= MAX_ABS) throw new Error(`roundJma：絶対値 ${MAX_ABS} 未満の数だけ（${v}）`);
  if (!Number.isInteger(digits) || digits < 0 || digits > 10) throw new Error(`roundJma：桁は 0〜10 の整数（${digits}）`);
  const k = 10 ** digits;
  const r = Math.floor(decimal(decimal(v) * k) + 0.5) / k;
  return r === 0 ? 0 : decimal(r);
}

/** 表示で、値が無いことの書き方（src/design/format.ts の formatValue と同じ）。 */
export const NO_VALUE = "—";

/**
 * 表示の文字：roundJma で丸め、小数 digits 桁で書く（"19.7"・"-2.4"・"0.0"。−0 は出さない）。桁は表示の規約から渡す。
 * 有限でない数（NaN・Infinity）は "—"（値が無い）と書く。表示で投げると画面が止まるため（12/6、第2段の置き換えで分かった：
 *   前の toFixed は "NaN" と出していた）。0 にはしない。計算の roundJma は投げる（欠測を計算に混ぜない）。
 */
export function formatNumber(v: number, digits: number): string {
  if (!Number.isFinite(v)) return NO_VALUE;
  return roundJma(v, digits).toFixed(digits);
}

/**
 * 上限の表示の文字：小数 digits 桁で切り上げて書く（下限の切り捨てと向きが逆。12/16 締めの前の最低「8.1℃以下」）。上限を四捨五入すると、
 * 上限より小さく言ってしまう（8.14 以下を「8.1 以下」と言うと、8.12 の日を外す）。有限でない数は "—"。
 */
export function formatUpper(v: number, digits: number): string {
  if (!Number.isFinite(v)) return NO_VALUE;
  if (!Number.isInteger(digits) || digits < 0 || digits > 10) throw new Error(`formatUpper：桁は 0〜10 の整数（${digits}）`);
  const k = 10 ** digits;
  const r = Math.ceil(decimal(decimal(v) * k)) / k;
  return (r === 0 ? 0 : decimal(r)).toFixed(digits);
}

/**
 * 下限の表示の文字：小数 digits 桁で切り捨てて書く（12/13 段2 の審査 SA-01、本番の誤り）。下限を四捨五入すると、
 * 下限より大きく言ってしまう（判明分 82.5mm を整数の桁で「少なくとも 83mm」と言っていた）。有限でない数は "—"。
 */
export function formatLower(v: number, digits: number): string {
  if (!Number.isFinite(v)) return NO_VALUE;
  if (!Number.isInteger(digits) || digits < 0 || digits > 10) throw new Error(`formatLower：桁は 0〜10 の整数（${digits}）`);
  const k = 10 ** digits;
  const r = Math.floor(decimal(decimal(v) * k)) / k;
  return (r === 0 ? 0 : decimal(r)).toFixed(digits);
}
