// 段2 の 2 つの実例の入力（設計 第5版 柱3）。今の出力の記録（test/data/current-output.test.ts）と、主張との照らし（test/claims）が
// 同じ入力を使うためにここに置く（入力が食い違うと、照らしが別のものどうしを比べる）。
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";

export const STATION = "47893";
export const day = (d: string, type: "actual" | "forecast", max: number, min: number, rain: number, extra: Record<string, unknown> = {}) =>
  ({ date: d, n: +d.slice(8), type, provider: "JMA", raw: {}, quality: {}, max, min, temp: (max + min) / 2, rain, sun: 5.2, humidity: 62, ...extra }) as unknown as WeatherRow;

/** 実例 1 の場面：名前・日の行・今日・時間ごとの行。 */
export const DAY_SCENES: [string, WeatherRow, string, WeatherRow[]][] = [
  ["過ぎた日・そろった", day("2025-11-10", "actual", 19.7, 9.8, 4.5), "2026-12-13", []],
  ["過ぎた日・雨 0.0（品質 none でない）", day("2025-11-11", "actual", 18.2, 8.1, 0, { quality: { rain: "normal" } }), "2026-12-13", []],
  ["今日・予報を含む", day("2026-12-13", "forecast", 15.4, 6.2, 1.5), "2026-12-13", [14, 15, 16, 15].map((temp, i) => ({ ...day("2026-12-13", i < 2 ? "actual" : "forecast", 0, 0, 0), n: i + 1, temp }) as unknown as WeatherRow)],
];

/** 実例 2 の月の場面：名前と、雨を欠かす日（無ければそろった月）。 */
export const MONTH_SCENES: [string, string | null][] = [
  ["そろった月", null],
  ["11/14 の雨が欠けた月", "2025-11-14"],
];
export const MONTH = "2025-11";
export const MONTH_DAYS = Array.from({ length: 30 }, (_, i) => addDays("2025-11-01", i));
export const MONTH_DAYS_B = MONTH_DAYS.map((d) => addDays(d, -364));

/** 月の行：2025/11 と、前年同曜日の 2024/11/2〜12/1。 */
export function monthRows(gap: string | null): Record<string, WeatherRow> {
  const rows: Record<string, WeatherRow> = {};
  MONTH_DAYS.forEach((d, i) => (rows[d] = day(d, "actual", 18, 10, d === gap ? (null as never) : i % 7 === 0 ? 12.5 : 0)));
  MONTH_DAYS_B.forEach((d, i) => (rows[d] = day(d, "actual", 17.5, 9.5, i % 5 === 0 ? 8.0 : 0)));
  return rows;
}

/** 年の行：2023・2024 年。2024/2/29 だけ 20mm、2023/1/1 だけ 10mm（設計 R3-01 の例）。 */
export function yearRows(): Record<string, WeatherRow> {
  const rows: Record<string, WeatherRow> = {};
  for (let d = "2023-01-01"; d <= "2024-12-31"; d = addDays(d, 1)) rows[d] = day(d, "actual", 20, 12, d === "2024-02-29" ? 20 : d === "2023-01-01" ? 10 : 0);
  return rows;
}
