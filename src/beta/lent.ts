import type { WeatherRow } from "../../shared/types";

/**
 * 観測の時間に、予報から借りた値（欄 `k`）が入っているか（正本管理が `origin` に予報と記した欄）。DS-01・計画 3.7「今の推定・
 * 表示」：借りた値だと分かる印を出すため（帯の地図の「実績＊」、根拠の表の日射の「＊」）。
 */
export const hasLent = (rows: readonly WeatherRow[], k: string): boolean =>
  rows.some((r) => r.type !== "forecast" && (r.origin as Record<string, string> | undefined)?.[k] === "forecast");
