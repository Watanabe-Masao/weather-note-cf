// 日の日射量（src/chartMetrics.ts の dailyRadiation。グラフと比較の欄）：実績の日は、24 時間の観測の日射だけで合計する。
// 予報から借りた日射・予報の時間・欠測・未公表が1時間でも入れば出さない（DS-01、計画 3.7「観測の統計」。12/4 渡辺さんが案1を決定）。
import { describe, expect, it } from "vitest";
import { dailyRadiation } from "../src/chartMetrics";
import type { WeatherRow } from "../shared/types";

const D = "2026-11-10";
/** 気象庁の1時間ごとの表の行：昼（9〜15時）は測った日射、ほかは夜の空欄。 */
const jmaHour = (n: number, over: Partial<WeatherRow> = {}): WeatherRow => {
  const day = n >= 9 && n <= 15;
  return { date: D, n, type: "actual", provider: "JMA", raw: { radiation: day ? "1.0" : "" }, quality: {}, unpublished: [], temp: 15, radiation: day ? 1.0 : null, ...over };
};
const day = (rows: (n: number) => WeatherRow) => Array.from({ length: 24 }, (_, i) => rows(i + 1));
const actualDay = { date: D, type: "actual", provider: "JMA", raw: {}, quality: {} } as unknown as WeatherRow;

describe("日の日射量：実績の日は観測だけで", () => {
  it("24 時間の観測がそろえば合計を出す（夜の空欄は日射が無い）", () => {
    expect(dailyRadiation(actualDay, day((n) => jmaHour(n)))).toBe(7);
  });

  it("予報から借りた日射が1時間でもあれば出さない（借りた値が 0 でも）", () => {
    expect(dailyRadiation(actualDay, day((n) => (n === 12 ? jmaHour(n, { radiation: null, raw: { radiation: "" }, solar: 300, origin: { solar: "forecast" } }) : jmaHour(n))))).toBeNull();
    expect(dailyRadiation(actualDay, day((n) => (n === 2 ? jmaHour(n, { solar: 0, origin: { solar: "forecast" } }) : jmaHour(n))))).toBeNull();
  });

  it("まだ来ていない時間の予報の行が混ざれば出さない", () => {
    expect(dailyRadiation(actualDay, day((n) => (n >= 20 ? { date: D, n, type: "forecast", provider: "OM", raw: {}, quality: {}, solar: 0 } : jmaHour(n))))).toBeNull();
  });

  it("欠測（×・///）・未公表・日射の項目が無い時間があれば出さない（0 に置き換えない）", () => {
    expect(dailyRadiation(actualDay, day((n) => (n === 12 ? jmaHour(n, { radiation: null, raw: { radiation: "×" } }) : jmaHour(n))))).toBeNull();
    expect(dailyRadiation(actualDay, day((n) => (n === 12 ? jmaHour(n, { radiation: null, raw: { radiation: "///" } }) : jmaHour(n))))).toBeNull();
    expect(dailyRadiation(actualDay, day((n) => (n === 12 ? jmaHour(n, { radiation: null, raw: { radiation: "" }, unpublished: ["radiation"] }) : jmaHour(n))))).toBeNull();
    // 速報の行（日射を測っていない）
    expect(dailyRadiation(actualDay, day((n) => (n === 12 ? { date: D, n, type: "actual", provider: "AMeDAS", raw: {}, quality: {}, temp: 15 } : jmaHour(n))))).toBeNull();
  });

  it("24 時間そろわなければ出さない", () => {
    expect(dailyRadiation(actualDay, day((n) => jmaHour(n)).slice(0, 23))).toBeNull();
  });

  it("予報の日は、予報としての日射量を出す（今までどおり）", () => {
    const fcDay = { date: D, type: "forecast", provider: "OM", raw: {}, quality: {}, radiation: 9.5 } as unknown as WeatherRow;
    expect(dailyRadiation(fcDay, null)).toBe(9.5);
  });
});
