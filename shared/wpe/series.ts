// 日の値の系列を作る（WPE Phase 1）：WeatherRow の1つの欄を、日ごとの Val にする。
// 品質（資料不足など）と出どころはそのまま持つ。外すかどうかは演算の側（op.ts の usable）が決める。
import type { WeatherRow } from "../types";
import type { Series, Val } from "./types";

export function valOf(row: WeatherRow | null | undefined, key: string, unit: string): Val {
  const raw = row?.[key];
  const v = typeof raw === "number" ? raw : typeof raw === "string" && raw !== "" ? Number(raw) : NaN;
  if (!row || !Number.isFinite(v)) return { none: "absent" };
  return { v, unit, q: row.quality?.[key] ?? "normal", src: row.provider ?? "" };
}

/** 日々（古い順）の1つの欄の系列。 */
export function seriesOfDays(key: string, unit: string, dates: readonly string[], rowOf: (d: string) => WeatherRow | null | undefined): Series {
  return { key, unit, grain: "1d", points: dates.map((t) => ({ t, val: valOf(rowOf(t), key, unit) })) };
}
