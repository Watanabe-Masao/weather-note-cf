// 主張：空気がよく乾いた日。2026-12-29 渡辺さん「この定義を参考に乾燥をWPEの型に使用できませんか？」（乾燥注意報の基準）。
// 最小湿度と実効湿度が、どちらも高知市の乾燥注意報の基準まで下がった日。注意報は予想で出るので、「注意報の日」とは言わない（README 7.9）。
import { valueOf } from "../feelHour";
import type { WeatherRow } from "../types";

export const DRY_LINES = {
  /** 最小湿度（%）と実効湿度（%）が、どちらもこれ以下。気象庁の警報・注意報発表基準一覧表（高知市、2026-05-28 現在）。 */
  minimum: 40,
  effective: 60,
  /** 実効湿度で、前の日までの分にかける割合。一般的な値（松山地方気象台の天候の資料、2026-11）。 */
  carry: 0.7,
  /** 実効湿度に要る、前の日までの日数（10 日前の重みは 3% より小さい）。 */
  days: 10,
} as const;

/** minimum・effective は丸めていない値。forecast＝その日の値が予報。 */
export interface DryDay { is: boolean; minimum: number; effective: number; forecast: boolean }

/** 実効湿度（%）：1 日ごとの平均湿度（古い順、終わりがその日）を、前の日までの分 carry・その日の分 1−carry で足していく。 */
export function effectiveHumidityOf(means: readonly number[]): number {
  return means.slice(1).reduce((e, h) => (1 - DRY_LINES.carry) * h + DRY_LINES.carry * e, means[0]!);
}

/** day はその日の行、past は前の日までの日ごとの行（古い順、続いた DRY_LINES.days 日）。1 つでも欠ければ決めない（埋めない）。 */
export function dryDayOf(day: WeatherRow | null, past: readonly (WeatherRow | null)[]): DryDay | null {
  const means = [...past, day].map((r) => (r ? valueOf(r, "humidity") : null));
  const minimum = day ? valueOf(day, "humidityMin") : null;
  if (!day || minimum === null || past.length < DRY_LINES.days || !means.every((v): v is number => v !== null)) return null;
  const effective = effectiveHumidityOf(means);
  return { is: minimum <= DRY_LINES.minimum && effective <= DRY_LINES.effective, minimum, effective, forecast: day.type === "forecast" };
}
