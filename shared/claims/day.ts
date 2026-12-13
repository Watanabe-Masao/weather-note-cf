// 実例 1：今日（ある日）の最高・最低・雨の主張（段2 工程2、移すだけ）。日の行から作る。
// 最高・最低は日の行の値（dayHighLow：どの画面もここから。時間ごとの値から計算し直さない）。雨は日の行の量。
// 印は項目ごと（SA-03）：予報の行なら、その項目に「予報」。資料不足（気象庁の表の「]」）・現象なし（「--」）も項目ごと。
import type { WeatherRow } from "../types";
import type { Claim, ClaimMarks, ClaimValue } from "./types";

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** 1 日の 1 項目の単独の値（side a）。 */
export function dayValueClaim(row: WeatherRow, place: string, item: "max" | "min" | "rain"): Claim {
  const fc = row.type === "forecast";
  const q = row.quality?.[item];
  const v = num(row[item]);
  const unit = item === "rain" ? "mm" : "℃";
  const value: ClaimValue =
    v != null ? { kind: "fixed", v, unit } : { kind: "unknown", v: null, unit, why: q === "insufficient" ? "insufficient" : "missing" };
  const marks: ClaimMarks = {
    ...(fc ? { forecast: true as const } : {}),
    ...(q === "insufficient" ? { insufficient: true as const } : {}),
    ...(!fc && q === "none" ? { noPhenomenon: true as const } : {}),
  };
  return {
    key: { place, item, grain: "day", span: { from: row.date, to: row.date }, side: "a", def: `day.${item}` },
    value,
    marks,
    conds: {},
    guarantee: fc ? "forecast" : "observed",
    source: item === "rain" ? "日の行の雨（WeatherRow.rain）" : "日の行の最高・最低（src/sourceTag.ts dayHighLow と同じ値）",
  };
}

/** 今日（ある日）の最高・最低・雨の 3 つ。 */
export const dayClaims = (row: WeatherRow, place: string): Claim[] => (["max", "min", "rain"] as const).map((k) => dayValueClaim(row, place, k));
