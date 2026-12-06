// 日の値の系列を作る（WPE Phase 1）：WeatherRow の1つの欄を、日ごとの Val にする。
// 品質（資料不足など）と出どころはそのまま持つ。外すかどうかは演算の側（op.ts の usable）が決める。
import { isDoubtful } from "../availability";
import type { WeatherRow } from "../types";
import type { Series, Val } from "./types";
import { sourceOf, varOf } from "./vars";

export function valOf(row: WeatherRow | null | undefined, key: string, unit: string): Val {
  const raw = row?.[key];
  const v = typeof raw === "number" ? raw : typeof raw === "string" && raw !== "" ? Number(raw) : NaN;
  if (!row || !Number.isFinite(v)) return { none: "absent" };
  return { v, unit, q: row.quality?.[key] ?? "normal", src: row.provider ?? "", ...(isDoubtful(row, key) ? { doubt: true as const } : {}) };
}

/**
 * 取得の契約の項目どおりに、行の1つの値を変数の Val にする（docs/engineering-principles.md「解析の取得の決まり」）。
 * 系列に入れるときの換算（convert.at が "series"）は、行の提供元の値（row の欄）に factor を1回だけ掛けて、変数の単位にする。
 * その換算はここだけで行う。換算の無い項目と、行に直すときにもう換算した項目（at が "row"）は、変数の名前の後ろの欄をそのまま読む（valOf）。契約に無い変数・取得元なら投げる（呼ぶ側の誤り）。
 */
export function valOfItem(row: WeatherRow | null | undefined, source: string, varId: string): Val {
  const def = varOf(varId);
  const item = sourceOf(source)?.items.find((i) => i.var === varId);
  if (!def || !item) throw new Error(`取得の契約に無い：${source} の ${varId}`);
  const key = varId.slice(varId.indexOf(".") + 1);
  // 換算の無い項目・行に直すときにもう換算した項目（at: "row"）は、変数の名前の後ろの欄をそのまま読む。
  if (!item.convert || item.convert.at === "row") return valOf(row, key, def.unit);
  const c = item.convert;
  const raw = valOf(row, c.row, c.unit);
  if (!("v" in raw)) return raw;
  // 品質・疑問値は提供元の欄のもの。換算は掛け算1回（丸めない、数の正本 N2）。
  return { ...raw, v: raw.v * c.factor, unit: def.unit };
}

/** 日々（古い順）の1つの欄の系列。varId は登録の id（"day.max"）、欄の名前はその後ろ。登録に無ければ投げる（呼ぶ側の誤り）。 */
export function seriesOfDays(varId: string, dates: readonly string[], rowOf: (d: string) => WeatherRow | null | undefined): Series {
  const def = varOf(varId);
  if (!def || def.grain !== "1d") throw new Error(`日の変数ではない：${varId}`);
  const key = varId.slice(4);
  return { var: varId, key, unit: def.unit, grain: "1d", points: dates.map((t) => ({ t, val: valOf(rowOf(t), key, def.unit) })) };
}
