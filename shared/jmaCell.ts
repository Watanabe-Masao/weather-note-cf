import type { WeatherRow } from "./types";

// 気象庁の表（過去の気象データ）の数のマスの書き方（M6 試験 B-06、2026-12-08）。
// 知っている書き方：数に品質の印（) 準正常・] 資料不足・# 疑問値）が付いたもの、または記号だけ（空欄・×・///・--。
// 印が付くこともある：日別の表の --)）。それ以外の文字が付いたマス（例：11.6&）は、表の書き方が変わった合図なので、
// 取得（worker/src/jma-tables.ts の numericCell）は値として使わない（engineering-principles 8章「知らないものは既定で通さない」）。
// shared/availability.ts に置かないのは、そこを変えると WPE の演算の指紋（ファイル全体）と保存した証拠が変わるため（#872 で記録）。
export const isKnownCell = (raw: string): boolean => /^(?:|×|\/\/\/|--|-?\d+(?:\.\d+)?)[)\]#]*$/u.test(raw);

/** 日別の表で、読めたかを確かめる項目：月の概要の数が使う5つ（欠けの点検と、確定の判定）。 */
export const OBS_GAP_FIELDS = ["temp", "max", "min", "rain", "sun"] as const;
export type ObsGapField = (typeof OBS_GAP_FIELDS)[number];

/** こちらが読めなかった欄か：表にその列が見つからなかった、または知らない書き方のマス。空欄（列はある）は読めた。 */
export function isUnreadable(row: WeatherRow, field: string): boolean {
  if (row[field] != null) return false;
  if (Array.isArray(row.columns) && !row.columns.includes(field)) return true;
  const raw = row.raw?.[field];
  return typeof raw === "string" && !isKnownCell(raw);
}
