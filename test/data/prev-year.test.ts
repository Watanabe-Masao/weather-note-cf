// 前年の対応の正本（shared/prevYear.ts、全体レビュー L-01、12/9 渡辺さん 案B）。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { prevYearCompare, sameDateBack, sameDatePairs, sameWeekdayBack, yearsBack } from "../../shared/prevYear";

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
    // 2 つの関数どうしの比べだけでは、両方が 365 日前でも通る（12/12 rd-1e 弱い試験の仕分け 1）。固定の答え：364 日前で同じ曜日
    expect([prevYearCompare("2026-11-10", "sameWeekday"), sameWeekdayBack("2026-11-10")]).toEqual(["2025-11-11", "2025-11-11"]);
    expect(sameWeekdayBack("2026-03-01")).toBe("2025-03-02");
  });
  it("2/29（案B）：同じ曜日はいつも 364 日前で相手あり、同じ日付は相手なし。ここ5年は同じ月日", () => {
    expect(prevYearCompare("2028-02-29", "sameWeekday")).toBe("2027-03-02");
    expect(sameWeekdayBack("2028-02-29")).toBe("2027-03-02");
    expect(prevYearCompare("2028-02-29", "sameDate")).toBeNull();
    expect(sameDateBack("2024-02-29")).toBeNull();
    expect(yearsBack("2026-11-10", 2)).toBe("2024-11-10");
  });
  it("年の組（L-01）：うるう年（2024）も、前年がうるう年（2025）も、a と b が同じ数になり、2/29 を外したと言う", () => {
    const year = (y: string) => days(`${y}-01-01`, `${y}-12-31`);
    const p24 = sameDatePairs(year("2024"));
    expect([p24.a.length, p24.b.length, p24.leap, p24.a.includes("2024-02-29")]).toEqual([365, 365, true, false]);
    const p25 = sameDatePairs(year("2025"));
    expect([p25.a.length, p25.b.length, p25.leap, p25.b.includes("2024-02-29")]).toEqual([365, 365, true, false]);
    const p26 = sameDatePairs(year("2026"));
    expect([p26.a.length, p26.b.length, p26.leap]).toEqual([365, 365, false]);
    // 2025 年の 1 月だけ（前年の 2/29 をまたがない）なら、外したとは言わない
    expect(sameDatePairs(days("2025-01-01", "2025-01-31")).leap).toBe(false);
  });
  it("同じ日付：前年の同じ月日", () => {
    expect(prevYearCompare("2026-11-10", "sameDate")).toBe("2025-11-10");
    expect(prevYearCompare("2025-03-01", "sameDate")).toBe("2024-03-01");
  });
});
