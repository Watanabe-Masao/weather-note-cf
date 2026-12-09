// 時間帯で絞った月（全体レビュー S-01）：時間ごとの記録がまだ届いていない日があれば読み込み中。取得に失敗した日は欠けとして数え、日数を返す。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../../src/data/store";
import { statsOf } from "../../src/ui/MonthReview";

const days = Array.from({ length: 4 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const row = (d: string) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 20, min: 10, rain: 0, sun: 7 }) as WeatherRow;
const hours = (d: string) => Array.from({ length: 24 }, (_, i) => ({ ...row(d), n: i + 1, temp: 15, rain: 0, sun: 0.5 }));
type H = "ready" | "coming" | "error";
const storeOf = (h: Record<string, H>) =>
  ({
    getDay: (_s: string, d: string) => ({ state: "ready", row: row(d), kind: "fixed", fetchedAt: Date.parse("2026-11-05T00:00:00Z") }),
    getHours: (_s: string, d: string) => (h[d] === "ready" ? { state: "ready", rows: hours(d), kind: "fixed" } : { state: h[d] === "error" ? "error" : "empty", rows: [], kind: null }),
    hoursComing: (_s: string, d: string) => h[d] === "coming",
  }) as unknown as WeatherStore;
const noon = new Set(["noon"] as never[]);

describe("時間帯で絞った月の読み込み中（S-01）", () => {
  it("時間ごとの記録がまだ届いていない日があれば読み込み中：平均・合計・日数は出さない（「資料不足」「少なくとも」にしない）", () => {
    const s = statsOf(storeOf({ "2026-11-01": "ready", "2026-11-02": "ready", "2026-11-03": "coming", "2026-11-04": "coming" }), "47893", days, noon);
    expect(s.loading).toBe(true);
    expect([s.temp, s.rain]).toEqual([null, null]);
    expect(s.q.temp?.over).toBeUndefined();
  });
  it("全部届けば読み込み中でない", () => {
    const s = statsOf(storeOf(Object.fromEntries(days.map((d) => [d, "ready" as H]))), "47893", days, noon);
    expect([s.loading, s.failed]).toEqual([false, 0]);
  });
  it("取得に失敗した日は読み込み中にせず、欠けとして数え、日数を返す", () => {
    const s = statsOf(storeOf({ "2026-11-01": "ready", "2026-11-02": "ready", "2026-11-03": "ready", "2026-11-04": "error" }), "47893", days, noon);
    expect([s.loading, s.failed]).toEqual([false, 1]);
  });
  it("時間帯で絞っていなければ、時間ごとの記録の状態は見ない（日の記録だけ）", () => {
    const s = statsOf(storeOf(Object.fromEntries(days.map((d) => [d, "coming" as H]))), "47893", days);
    expect([s.loading, s.failed]).toEqual([false, 0]);
  });
});
