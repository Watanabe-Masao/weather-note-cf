// 日の記録の状態（全体レビュー S-02）：読み込み中は empty の日だけ。失敗・記録なしを読み込み中と言わない。
import { describe, expect, it } from "vitest";
import { dayStateCounts } from "../../src/data/dayStateCounts";
import { dayStateOf, hoursStateOf } from "../../src/data/dayStates";
import type { WeatherStore } from "../../src/data/store";
import { dayStateNote, missingText } from "../support/fetchedText";

const days = ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"];
const storeOf = (s: Record<string, "empty" | "error" | "none" | "ready">) =>
  ({ getDay: (_st: string, d: string) => ({ date: d, state: s[d] === "none" ? "ready" : s[d], row: s[d] === "ready" ? { date: d } : null, kind: null }) }) as unknown as WeatherStore;

describe("日の記録の状態の 1 行（S-02）", () => {
  it("読み込み中の日があれば、読み込み中だけを言う（読めた日数は、失敗・記録なしも含めた読み終わった日）", () => {
    const c = dayStateCounts(storeOf({ "2026-01-01": "ready", "2026-01-02": "empty", "2026-01-03": "error", "2026-01-04": "none" }), "47893", days);
    expect(c).toEqual({ loading: 1, failed: 1, none: 1, ready: 1 });
    expect(dayStateNote(c, 4)).toBe("記録を読み込んでいます（3/4日）。");
  });
  it("読み込みが終われば、取れなかった日・記録が見つからない日を言う（読み込み中のままにしない。言い方は 12/12 渡辺さん）", () => {
    const c = dayStateCounts(storeOf({ "2026-01-01": "ready", "2026-01-02": "ready", "2026-01-03": "error", "2026-01-04": "none" }), "47893", days);
    expect(dayStateNote(c, 4)).toBe("取れなかった日 1日・記録が見つからない日 1日があります（欠けとして数えています）。");
  });
  it("全部そろえば何も言わない", () => {
    const c = dayStateCounts(storeOf(Object.fromEntries(days.map((d) => [d, "ready" as const]))), "47893", days);
    expect(dayStateNote(c, 4)).toBeNull();
  });
});

describe("1 日の状態と言い方（S-03）", () => {
  const one = (day: string, hours: string, coming: boolean) =>
    ({
      getDay: () => ({ state: day === "none" ? "ready" : day, row: day === "ready" ? {} : null }),
      getHours: () => ({ state: hours === "none" ? "ready" : hours, rows: hours === "ready" ? [{}] : [] }),
      hoursComing: () => coming,
    }) as unknown as WeatherStore;
  it("日：読み込み中は言わない（骨組み・「…」のまま）。失敗は「取れませんでした」、行の無い過ぎた日は無いと言い切らず「見つかりません」（判定できない）。先の日は予報の範囲の外", () => {
    expect(missingText(dayStateOf(one("empty", "empty", true), "s", "d"), "day", false)).toBeNull();
    expect(missingText(dayStateOf(one("error", "empty", true), "s", "d"), "day", false)).toBe("この日の記録を取れませんでした");
    expect(missingText(dayStateOf(one("none", "empty", true), "s", "d"), "day", false)).toBe("この日の記録が見つかりません（まだ出ていないのか、観測していないのかは分かりません）");
    expect(missingText(dayStateOf(one("outside", "empty", true), "s", "d"), "day", true)).toBe("この日の予報はありません");
  });
  it("時間ごと：まだ届かなくても、この先も届かない日は読み込み中にしない", () => {
    expect(hoursStateOf(one("ready", "empty", true), "s", "d")).toBe("loading");
    expect(hoursStateOf(one("ready", "empty", false), "s", "d")).toBe("none");
    expect(missingText(hoursStateOf(one("ready", "empty", false), "s", "d"), "hours", false)).toBe("時間ごとの値が見つかりません（まだ出ていないのか、観測していないのかは分かりません）");
    expect(missingText(hoursStateOf(one("ready", "error", false), "s", "d"), "hours", false)).toBe("時間ごとの値を取れませんでした");
    expect(hoursStateOf(one("ready", "ready", false), "s", "d")).toBe("ready");
  });
});
