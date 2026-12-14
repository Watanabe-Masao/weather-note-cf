// 段2 の 2 つの実例の入力（設計 第5版 柱3）。主張の独立の答え（test/data/claims-vs-record.test.ts）と、部品を描く試験
// （test/data/rain-tile-claims.test.ts・day-detail-claims.test.ts）が同じ入力を使うためにここに置く。
// 前は移す前の出力の記録（current-output）とも共有していた。記録は段2 の移し替えのあと消した（12/14 渡辺さん、試験の見直し D）。
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";

export const STATION = "47893";
export const day = (d: string, type: "actual" | "forecast", max: number, min: number, rain: number, extra: Record<string, unknown> = {}) =>
  ({ date: d, n: +d.slice(8), type, provider: "JMA", raw: {}, quality: {}, max, min, temp: (max + min) / 2, rain, sun: 5.2, humidity: 62, ...extra }) as unknown as WeatherRow;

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
