// 年の概要の冬日・嵐の日（全体レビュー M-03、継-1）：欠けた日を「冬日でない」「嵐でない」と数えない。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../../src/data/store";
import { countDiff, countShown, statsOf } from "../../src/ui/MonthReview";

const days = ["2026-01-01", "2026-01-02", "2026-01-03"];
const row = (d: string, o: Record<string, number | null>, q: Record<string, string> = {}) =>
  ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: q, ...o }) as unknown as WeatherRow;
const storeOf = (rows: Record<string, WeatherRow | null>, empty: string[] = []) =>
  ({
    getDay: (_s: string, d: string) => ({ state: empty.includes(d) ? "empty" : "ready", row: rows[d] ?? null, kind: "fixed", fetchedAt: Date.parse("2026-11-05T00:00:00Z") }),
    getHours: () => ({ state: "empty", rows: [] }),
  }) as unknown as WeatherStore;
const full = (min: number[], wind: number[]): Record<string, WeatherRow | null> => Object.fromEntries(days.map((d, i) => [d, row(d, { min: min[i], windMax: wind[i], gust: wind[i] * 1.5 })]));

describe("冬日・嵐の日の 3 値（M-03）", () => {
  it("全部の日がそろえば、0 日も言い切り、差も出す", () => {
    const a = statsOf(storeOf(full([-1, -2, 3], [13, 5, 5])), "47893", days);
    const b = statsOf(storeOf(full([1, 2, 3], [5, 5, 5])), "47893", days);
    expect([countShown(a, "frost"), countShown(b, "frost"), countDiff(a, b, "frost")]).toEqual(["2日", "0日", "+2"]);
    expect([countShown(a, "storm"), countShown(b, "storm"), countDiff(a, b, "storm")]).toEqual(["1日", "0日", "+1"]);
  });
  it("最低気温の欠け（行の無い日・値の無い日・資料不足）があれば「少なくとも」、0 なら「—」、差は「—」", () => {
    const rows = full([-1, 2, 3], [5, 5, 5]);
    rows[days[2]] = null;
    const a = statsOf(storeOf(rows), "47893", days);
    expect([countShown(a, "frost"), a.whole.frost]).toEqual(["少なくとも 1日", false]);
    const z = statsOf(storeOf({ ...full([1, 2, 3], [5, 5, 5]), [days[1]]: row(days[1], { min: -3, windMax: 5, gust: 8 }, { min: "insufficient" }) }), "47893", days);
    expect(countShown(z, "frost")).toBe("—");
    const b = statsOf(storeOf(full([1, 2, 3], [5, 5, 5])), "47893", days);
    expect(countDiff(a, b, "frost")).toBe("—");
    expect(countDiff(b, a, "frost")).toBe("—");
  });
  it("風が両方とも無い日があれば、嵐の日は下限。片方あれば数える（月のレポートと同じ）", () => {
    const rows = full([1, 2, 3], [5, 5, 5]);
    rows[days[0]] = row(days[0], { min: 1, windMax: null, gust: null });
    rows[days[1]] = row(days[1], { min: 1, windMax: null, gust: 25 });
    const a = statsOf(storeOf(rows), "47893", days);
    expect([a.whole.storm, countShown(a, "storm")]).toEqual([false, "少なくとも 1日"]);
  });
  it("読み込み中の日があれば、日数も差も「—」", () => {
    const a = statsOf(storeOf(full([-1, -2, 3], [13, 5, 5]), [days[2]]), "47893", days);
    const b = statsOf(storeOf(full([1, 2, 3], [5, 5, 5])), "47893", days);
    expect([countShown(a, "frost"), countShown(a, "storm"), countDiff(a, b, "frost")]).toEqual(["—", "—", "—"]);
  });
});
