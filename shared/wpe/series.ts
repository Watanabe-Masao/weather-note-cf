// 日の値の系列を作る（WPE Phase 1）：WeatherRow の1つの欄を、日ごとの Val にする。
// 品質（資料不足など）と出どころはそのまま持つ。外すかどうかは演算の側（op.ts の usable）が決める。
import { isDoubtful } from "../availability";
import type { WeatherRow } from "../types";
import type { Series, Val } from "./types";
import { varOf } from "./vars";

export function valOf(row: WeatherRow | null | undefined, key: string, unit: string): Val {
  const raw = row?.[key];
  const v = typeof raw === "number" ? raw : typeof raw === "string" && raw !== "" ? Number(raw) : NaN;
  if (!row || !Number.isFinite(v)) return { none: "absent" };
  return { v, unit, q: row.quality?.[key] ?? "normal", src: row.provider ?? "", ...(isDoubtful(row, key) ? { doubt: true as const } : {}) };
}

/** 日々（古い順）の1つの欄の系列。varId は登録の id（"day.max"）、欄の名前はその後ろ。登録に無ければ投げる（呼ぶ側の誤り）。 */
export function seriesOfDays(varId: string, dates: readonly string[], rowOf: (d: string) => WeatherRow | null | undefined): Series {
  const def = varOf(varId);
  if (!def || def.grain !== "1d") throw new Error(`日の変数ではない：${varId}`);
  const key = varId.slice(4);
  return { var: varId, key, unit: def.unit, grain: "1d", points: dates.map((t) => ({ t, val: valOf(rowOf(t), key, def.unit) })) };
}
