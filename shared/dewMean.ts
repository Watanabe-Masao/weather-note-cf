// 露点の一日の平均の出し方（この 1 か所だけ）。使う所：計算して保存する値の dew.day（今日の札「空気の湿り」）と、毎日の記事の材料。
// 比べる表（shared/seasonSpread.ts）と同じ丸めなので、変えるときは表も作り直す。
import { r1 } from "./wpe/ops/standing";

/** 露点の一日の平均（℃）。24 時間そろわなければ null。0.1℃ の刻みの整数で足す（小数の誤差で、ちょうど半分の丸めが変わらないように）。 */
export function dewMeanOf(dew: readonly (number | null | undefined)[]): number | null {
  const v = dew.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return dew.length === 24 && v.length === 24 ? r1(v.reduce((a, b) => a + r1(b * 10), 0) / 240) : null;
}
