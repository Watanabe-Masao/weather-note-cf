// 数の丸めの正本（2026-12-06。設計は Project の「claude/数と単位の扱いの正本_設計（案）.md」）。
// 気象の値（気温・雨・風 …）を丸めるときは、ここの関数だけを使う。toFixed・Math.round を直に使わない
//   （新しく増えると test/numbers/rounding.test.ts が落とす。今ある場所は、決まった分から順に置き換える）。
//
// 丸め方は、気象庁の地上気象観測統計指針 第2部 2.3.8 に合わせる：
//   - 四捨五入。ちょうど半分は大きい方（正の向き）へ：5.35 → 5.4、−5.35 → −5.3、−5.351 → −5.4。
//   - 10 進で正しく丸める。2 進数の誤差で半分の手前に見える値（0.35 は 2 進数で 0.34999…）も、10 進の値として扱う。
//   - −0 は 0 にする（「−0.0」と出さない）。
// toFixed は 0.35 を 0.3、−2.5 を −3 にし、Math.round は −2.5 を −2・0.35×10 を 4 にする（どちらも上の決まりと一部が違う）。

/** 2 進数の誤差を落とした 10 進の値（有効数字 15 桁。倍精度で 10 進の 15 桁は必ず往復できる）。 */
const decimal = (v: number): number => Number(v.toPrecision(15));

/** 気象庁の四捨五入で、小数 digits 桁に丸めた数（digits は 0 以上の整数）。有限でない数は投げる。 */
export function roundJma(v: number, digits: number): number {
  if (!Number.isFinite(v)) throw new Error(`roundJma：有限の数だけ（${v}）`);
  if (!Number.isInteger(digits) || digits < 0 || digits > 10) throw new Error(`roundJma：桁は 0〜10 の整数（${digits}）`);
  const k = 10 ** digits;
  const r = Math.floor(decimal(decimal(v) * k) + 0.5) / k;
  return r === 0 ? 0 : decimal(r);
}

/** 表示の文字：気象庁の四捨五入で丸め、小数 digits 桁で書く（"19.7"・"-2.4"・"0.0"。−0 は出さない）。 */
export function formatNumber(v: number, digits: number): string {
  return roundJma(v, digits).toFixed(digits);
}
