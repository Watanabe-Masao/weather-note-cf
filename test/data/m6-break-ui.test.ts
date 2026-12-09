// WPE M6 試験 D の Phase 7 分のうち、画面の部品のファイル（.tsx）にある関数の分（型の確かめが画面の設定で通るよう test/data に置く）。
// 対応表と進め方は test/wpe/m6-break.test.ts の冒頭。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../../src/data/store";
import { statsOf } from "../../src/ui/MonthReview";

const hour = (n: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date: "2026-11-10", n, type: "actual", provider: "JMA", raw: {}, quality: {}, ...o });

describe("D-P7-03 資料不足の値を月の集計に混ぜない（statsOf）", () => {
  const days = ["2026-11-01", "2026-11-02", "2026-11-03"];
  const rowOf = (date: string): WeatherRow =>
    hour(0, { date, max: date.endsWith("03") ? 40 : 20, min: 10, temp: 15, rain: date.endsWith("03") ? 99 : 2, sun: 5, quality: date.endsWith("03") ? { max: "insufficient", rain: "insufficient" } : {} });
  // 本物の getDay と同じく、確定か・取得時刻も返す（#890。集計の入口は取得時刻の分からない日を使わない）。
  const store = { getDay: (_s: string, d: string) => ({ row: rowOf(d), kind: "fixed", fetchedAt: Date.parse("2026-12-01T00:00:00Z") }), getHours: () => ({ state: "empty", rows: [] }) } as unknown as WeatherStore;
  it("資料不足の日の値は平均・合計・日数に入れず、資料不足として数える（守っている）", () => {
    const s = statsOf(store, "47893", days);
    expect([s.max, s.rain, s.rainDays, s.hot30]).toEqual([20, 4, 2, 0]);
    expect(s.insufficient).toEqual([
      { date: "2026-11-03", key: "max" },
      { date: "2026-11-03", key: "rain" },
    ]);
  });
});
