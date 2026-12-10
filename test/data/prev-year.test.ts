// 前年の対応の正本（shared/prevYear.ts、全体レビュー L-01、案B の前段：移すだけ）。今までの動きを固定する。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { prevYearCompare, sameWeekdayBack, yearBackDate, yearsBack } from "../../shared/prevYear";

const days = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};

describe("前年の対応（移すだけの段の動き）", () => {
  it("比べる画面の「前年の同じ曜日」は、2/29 を除くどの日も 364 日前（月の概要の前年同曜日と同じ日）", () => {
    for (const d of days("2020-01-01", "2030-12-31")) {
      if (d.endsWith("02-29")) continue;
      expect(prevYearCompare(d, "sameWeekday")).toBe(sameWeekdayBack(d));
    }
  });
  it("2/29：比べる画面は同じ日付・同じ曜日とも相手なし、月の概要は 364 日前、年の概要は前年の 2/28、ここ5年は同じ月日", () => {
    expect(prevYearCompare("2028-02-29", "sameDate")).toBeNull();
    expect(prevYearCompare("2028-02-29", "sameWeekday")).toBeNull();
    expect(sameWeekdayBack("2028-02-29")).toBe("2027-03-02");
    expect(yearBackDate("2024-02-29")).toBe("2023-02-28");
    expect(yearsBack("2026-11-10", 2)).toBe("2024-11-10");
  });
  it("同じ日付：前年の同じ月日", () => {
    expect(prevYearCompare("2026-11-10", "sameDate")).toBe("2025-11-10");
    expect(prevYearCompare("2025-03-01", "sameDate")).toBe("2024-03-01");
  });
});
