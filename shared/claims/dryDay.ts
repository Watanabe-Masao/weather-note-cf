// 主張：空気がよく乾いた日。2026-12-29 渡辺さん「この定義を参考に乾燥をWPEの型に使用できませんか？」（乾燥注意報の基準）。
// 最小湿度と実効湿度が、どちらも高知市の乾燥注意報の基準まで下がった日。注意報は予想で出るので、「注意報の日」とは言わない（README 7.9）。
import { type DryAir, dryAirOf } from "../dryAir";
import type { WeatherRow } from "../types";

/** forecast＝その日の値が予報。 */
export interface DryDay extends DryAir { forecast: boolean }

/** 乾いた日でない・決められない日は null。引数は dryAirOf と同じ。 */
export function dryDayOf(day: WeatherRow | null, past: readonly (WeatherRow | null)[]): DryDay | null {
  const air = dryAirOf(day, past);
  return day && air?.reached ? { ...air, forecast: day.type === "forecast" } : null;
}
