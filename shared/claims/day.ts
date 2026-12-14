// 実例 1：今日（ある日）の最高・最低・雨の主張（段2 工程2、移すだけ）。日の行から作る。
// 最高・最低は日の行の値（dayHighLow：どの画面もここから。時間ごとの値から計算し直さない）。雨は日の行の量。
// 印は項目ごと（SA-03）：予報の行なら、その項目に「予報」。資料不足（気象庁の表の「]」）・現象なし（「--」）も項目ごと。
// 今日の行で観測に替えた最高・最低（src/data/observed.ts の observed）は、行が予報でも、その項目は観測（12/14 意味の鍵の審査 MK-06）。
import { whyMissing } from "../availability";
import type { WeatherRow } from "../types";
import { setOf } from "./period";
import { DAY_REV, type Claim, type ClaimMarks, type ClaimValue } from "./types";

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * 1 日の 1 項目の単独の値。鍵は地点・その日・時間帯（bands。時間ごとの値から作った帯の行なら、その帯）を持つ（12/14 意味の鍵の独立審査 MK-04）。
 * 帯の行と 1 日まるごとの行は、同じ日でも別の鍵。地点を空にして作らない（呼ぶ側が持っている地点を渡す）。
 */
export function dayValueClaim(row: WeatherRow, place: string, item: "max" | "min" | "rain", bands: Iterable<string> | null = null): Claim {
  if (!place) throw new Error("日の主張：地点が無い（鍵と無いわけの正本が地点を要る。MK-04）");
  const obs = item !== "rain" && row.observed && typeof row.observed === "object" ? ((row.observed as Record<string, { n?: number } | undefined>)[item] ?? null) : null;
  const seen = obs != null;
  const fc = row.type === "forecast" && !seen;
  const q = row.quality?.[item];
  const v = num(row[item]);
  const unit = item === "rain" ? "mm" : "℃";
  const value: ClaimValue =
    v != null
      ? // 今日ここまでの観測：最高は「少なくとも」、最低は「これ以下」（判断 4）。ほかは確定の値。
        { kind: seen ? (item === "max" ? "lower" : "upper") : "fixed", v, unit }
      : // 無いわけは値が無いわけの正本から（× は欠測、/// は観測値なし、空欄は判定できない。段3 の最初の条件 1）。資料不足だけは主張の側。
        { kind: "unknown", v: null, unit, why: q === "insufficient" ? "insufficient" : (whyMissing({ field: item, date: row.date, state: "ready", rows: [row], forecast: fc, station: place }) ?? "undetermined") };
  const marks: ClaimMarks = {
    ...(fc ? { forecast: true as const } : {}),
    ...(q === "insufficient" ? { insufficient: true as const } : {}),
    ...(!fc && q === "none" ? { noPhenomenon: true as const } : {}),
    ...(seen ? { soFar: true as const, ...(typeof obs.n === "number" ? { soFarUntil: obs.n } : {}) } : {}),
  };
  return {
    key: { place, item, grain: "day", span: setOf([row.date], bands), side: "value", def: `day.${item}`, rev: DAY_REV },
    value,
    marks,
    conds: {},
    guarantee: fc ? "forecast" : "observed",
    source: item === "rain" ? "日の行の雨（WeatherRow.rain）" : seen ? "今日ここまでの観測（src/data/observed.ts、予報を超えたので観測を優先）" : "日の行の最高・最低（src/sourceTag.ts dayHighLow と同じ値）",
  };
}

/** 今日（ある日）の最高・最低・雨の 3 つ。 */
export const dayClaims = (row: WeatherRow, place: string): Claim[] => (["max", "min", "rain"] as const).map((k) => dayValueClaim(row, place, k));
