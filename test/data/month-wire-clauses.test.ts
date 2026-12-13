// AI に渡す数（reviewWireOf）の「渡さない」の句を 1 つずつ（12/13 段1 の再審査 B-R2-01。板 B の試験 r2-wire.test.ts を移した）。
// 期待は src/monthWire.ts の決まりの文（札のある平均・下限 0・下限の日数・冬日は渡さない）から。台帳 Y9-e〜h。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { sameWeekdayBack } from "../../shared/prevYear";
import { reviewWireOf } from "../../src/monthWire";
import { standoutsOf } from "../../src/monthReport";
import { pairsOf, statsOf } from "../../src/ui/MonthReview";
import { fakeStore } from "../support/store";

const S = "47893";
const days = Array.from({ length: 10 }, (_, i) => `2026-01-${String(i + 1).padStart(2, "0")}`);
const daysB = days.map((d) => sameWeekdayBack(d));
const row = (d: string, o: Partial<WeatherRow> = {}) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 5, max: 26, min: -1, rain: 0, sun: 6, ...o }) as WeatherRow;
const stats = (rowsA: (WeatherRow | null)[]) => {
  const store = fakeStore({ days: Object.fromEntries([...days.map((d, i) => [d, rowsA[i]]), ...daysB.map((d) => [d, row(d)])]), other: "ready", kind: "fixed", fetchedAt: Date.parse("2026-02-05T00:00:00Z") });
  const a = statsOf(store, S, days);
  return { a, w: reviewWireOf({ month: "2026-01", sel: days, a, b: statsOf(store, S, daysB), pr: pairsOf(store, S, days, daysB), recent: undefined, standouts: standoutsOf(a.rows, days) }) };
};

describe("AI に渡す数：渡さない句", () => {
  const gap1 = days.map((d, i) => (i === 5 ? null : row(d)));
  it("資料不足の雨だけの月は、雨の合計が無い（下限 0 の枝ではなく、値が無いので渡さない）", () => {
    const ins = days.map((d) => ({ ...row(d, { rain: 5 }), quality: { rain: "insufficient" } }) as WeatherRow);
    expect(stats(ins).a.rain).toBeNull();
  });
  it("1 日欠け・ほかは雨 0：雨の量は下限 0 なので渡さない", () => {
    const { a, w } = stats(gap1);
    expect([a.rain, a.q.rain?.lower]).toEqual([0, true]);
    expect(JSON.stringify(w!.rain) ?? "渡さない").toBe("渡さない");
  });
  it("1 日欠け：冬日（最低 -1℃）と夏日（最高 26℃）は、そろっていないので渡さない", () => {
    const { w } = stats(gap1);
    expect([w!.frost, w!.hot25]).toEqual([undefined, undefined]);
  });
  it("2 日欠け（10 日中 8 日、欠けが 10% 超）：札のある平均は渡さない", () => {
    const { a, w } = stats(days.map((d, i) => (i === 5 || i === 6 ? null : row(d))));
    expect(a.q.max?.over).toBeTruthy();
    expect(w?.max).toBeUndefined();
  });
});
