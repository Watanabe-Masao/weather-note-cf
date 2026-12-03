// 比べた期間（ER-11、2026-12-03 渡辺さん 案C）：上の数字と「ここ5年」の比べの日が違うときだけ、※ と1行。
import { describe, expect, it } from "vitest";
import { recentScope } from "../../src/ui/MonthReview";
import type { RecentCompare } from "../../shared/recent";

const rcOf = (days: string[]) => ({ days }) as unknown as RecentCompare;

describe("recentScope", () => {
  it("今月の途中：今日は比べに入らないので、昨日までと言う", () => {
    expect(recentScope(["2026-12-01", "2026-12-02", "2026-12-03"], rcOf(["2026-12-01", "2026-12-02"]), "2026-12-03")).toBe("※ ここ5年との比べは昨日まで（12/1〜12/2 の2日）。上の数字は今日の途中まで入っています。");
  });
  it("1日目の途中（比べた日が1日）", () => {
    expect(recentScope(["2026-12-01", "2026-12-02"], rcOf(["2026-12-01"]), "2026-12-02")).toBe("※ ここ5年との比べは昨日まで（12/1 の1日）。上の数字は今日の途中まで入っています。");
  });
  it("終わった月・年は何も足さない", () => {
    const nov = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
    expect(recentScope(nov, rcOf(nov), "2026-12-03")).toBeNull();
  });
  it("2/29 を含むとき（うるう年）", () => {
    const feb = Array.from({ length: 29 }, (_, i) => `2028-02-${String(i + 1).padStart(2, "0")}`);
    expect(recentScope(feb, rcOf(feb.slice(0, 28)), "2028-03-10")).toBe("※ ここ5年との比べは 2/1〜2/28 の28日。2/29 は比べに入れていません。");
  });
  it("比べが無ければ何も出さない", () => {
    expect(recentScope(["2026-12-01"], null, "2026-12-01")).toBeNull();
  });
});
