// 日の記録の状態（全体レビュー S-02）：読み込み中は empty の日だけ。失敗・記録なしを読み込み中と言わない。
import { describe, expect, it } from "vitest";
import { dayStateCounts, dayStateNote } from "../../src/data/dayStates";
import type { WeatherStore } from "../../src/data/store";

const days = ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"];
const storeOf = (s: Record<string, "empty" | "error" | "none" | "ready">) =>
  ({ getDay: (_st: string, d: string) => ({ date: d, state: s[d] === "none" ? "ready" : s[d], row: s[d] === "ready" ? { date: d } : null, kind: null }) }) as unknown as WeatherStore;

describe("日の記録の状態の 1 行（S-02）", () => {
  it("読み込み中の日があれば、読み込み中だけを言う（読めた日数は、失敗・記録なしも含めた読み終わった日）", () => {
    const c = dayStateCounts(storeOf({ "2026-01-01": "ready", "2026-01-02": "empty", "2026-01-03": "error", "2026-01-04": "none" }), "47893", days);
    expect(c).toEqual({ loading: 1, failed: 1, none: 1, ready: 1 });
    expect(dayStateNote(c, 4)).toBe("記録を読み込んでいます（3/4日）。");
  });
  it("読み込みが終われば、取得できなかった日・記録の無い日を言う（読み込み中のままにしない）", () => {
    const c = dayStateCounts(storeOf({ "2026-01-01": "ready", "2026-01-02": "ready", "2026-01-03": "error", "2026-01-04": "none" }), "47893", days);
    expect(dayStateNote(c, 4)).toBe("取得できなかった日 1日・記録の無い日 1日があります（欠けとして数えています）。");
  });
  it("全部そろえば何も言わない", () => {
    const c = dayStateCounts(storeOf(Object.fromEntries(days.map((d) => [d, "ready" as const]))), "47893", days);
    expect(dayStateNote(c, 4)).toBeNull();
  });
});
