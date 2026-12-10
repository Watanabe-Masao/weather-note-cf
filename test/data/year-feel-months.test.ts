// 年の概要の肌感の帯（全体レビュー L-02）：前年の側の月は、前年の日付の月で分ける。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { monthDaysOf, yearBackDays } from "../../src/ui/YearReview";

const yearDays = (y: string) => {
  const out: string[] = [];
  for (let d = `${y}-01-01`; d.startsWith(y); d = addDays(d, 1)) out.push(d);
  return out;
};

describe("年の肌感：前年の側の月（L-02）", () => {
  it("うるう年（2024）を見ても、前年の 2 月は 2023-02-01〜28、3 月は 03-01〜31、12 月は 31 日", () => {
    const b = yearBackDays(yearDays("2024"));
    const feb = monthDaysOf(b, "02");
    const mar = monthDaysOf(b, "03");
    expect([feb[0], feb.at(-1), feb.length]).toEqual(["2023-02-01", "2023-02-28", 28]);
    expect([mar[0], mar.at(-1), mar.length]).toEqual(["2023-03-01", "2023-03-31", 31]);
    expect(monthDaysOf(b, "12").length).toBe(31);
  });
  it("うるう年の翌年（2025）を見るとき、前年の 2 月は 2/29 まで（暦の決まり 段 2：記録は暦で。前は 2/29 を外していた）", () => {
    const feb = monthDaysOf(yearBackDays(yearDays("2025")), "02");
    expect(feb.at(-1)).toBe("2024-02-29");
    expect(feb.length).toBe(29);
    expect(yearBackDays(yearDays("2025")).length).toBe(366);
  });
  it("前年の同じ期間：途中まで（2025-03-10 まで）は前年も 3/10 まで。平年の 2 月末まで見るときは、前年のうるう年の 2/29 まで", () => {
    const upTo = (y: string, last: string) => yearDays(y).filter((d) => d <= last);
    expect(yearBackDays(upTo("2025", "2025-03-10")).at(-1)).toBe("2024-03-10");
    expect(yearBackDays(upTo("2025", "2025-02-28")).at(-1)).toBe("2024-02-29");
    expect(yearBackDays(upTo("2024", "2024-02-29")).at(-1)).toBe("2023-02-28");
    expect(yearBackDays(upTo("2024", "2024-02-28")).at(-1)).toBe("2023-02-28");
  });
});
