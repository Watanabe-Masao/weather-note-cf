// 状態の見せ方 S7（12/12）：月・年の期間の値は、日の記録が読み込み中（empty）の日が残る間は出さない（欠けと取り違えない、P5c-1）。
// 取れなかった日（error）は読み込み中にせず欠けに数え、値は「少なくとも」（下限）。期待値は固定の答え。
import { describe, expect, it } from "vitest";
import type { WeatherStore } from "../../src/data/store";
import { countShown, shownOf, statsOf } from "../../src/ui/MonthReview";
import { row } from "../support/weather";

const days = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04"];
const rain = [1.5, 0, 2.5, 4];
const storeOf = (state: Record<string, "ready" | "empty" | "error">) =>
  ({
    getDay: (_s: string, d: string) => {
      const st = state[d] ?? "ready";
      const i = days.indexOf(d);
      return st === "ready" ? { state: "ready", row: row({ date: d, n: i + 1, type: "actual", provider: "JMA", temp: 15, max: 20, min: 10, rain: rain[i], sun: 5 }), kind: "fixed", fetchedAt: Date.parse("2026-11-05T00:00:00Z") } : { state: st, row: null, kind: null };
    },
    getHours: () => ({ state: "empty", rows: [], kind: null }),
    hoursComing: () => false,
  }) as unknown as WeatherStore;

describe("期間の値は読み込み中の日が残る間は出さない（S7）", () => {
  it("1 日でも読み込み中なら、平均・合計・日数は「—」", () => {
    const s = statsOf(storeOf({ "2026-11-03": "empty" }), "47893", days);
    expect([s.loading, shownOf(s, "temp", 1), shownOf(s, "rain", 1), shownOf(s, "rainDays", 0), countShown(s, "frost")].join(" ")).toBe("true — — — —");
  });
  it("取れなかった日は読み込み中にせず欠け：雨の合計は取れた 3 日で「少なくとも 5.5」", () => {
    const s = statsOf(storeOf({ "2026-11-03": "error" }), "47893", days);
    expect(`${s.loading} ${s.failed} ${shownOf(s, "rain", 1)}`).toBe("false 1 少なくとも 5.5");
  });
  it("全部そろえば雨の合計 8.0", () => {
    const s = statsOf(storeOf({}), "47893", days);
    expect(`${s.loading} ${shownOf(s, "rain", 1)}`).toBe("false 8.0");
  });
});
