import { describe, expect, it } from "vitest";
import { addDays, isDay } from "../shared/dates";

// 監査 C：無い日付（2026-02-29・2026-04-31 など）を日付として通さない。
// ある日付のふるまいは変えない。
describe("isDay：無い日付を通さない", () => {
  it("うるう年の 2/29 は日付、うるう年でない年の 2/29 は日付でない", () => {
    expect(isDay("2024-02-29")).toBe(true);
    expect(isDay("2026-02-29")).toBe(false);
  });

  it("30日までの月の 31 日は日付でない", () => {
    expect(isDay("2026-04-30")).toBe(true);
    expect(isDay("2026-04-31")).toBe(false);
  });

  it("年末は日付", () => {
    expect(isDay("2026-12-31")).toBe(true);
  });

  it("月・日の 00 や範囲外は日付でない", () => {
    expect(isDay("2026-00-10")).toBe(false);
    expect(isDay("2026-13-01")).toBe(false);
    expect(isDay("2026-01-00")).toBe(false);
    expect(isDay("2026-01-32")).toBe(false);
  });

  it("形が違うもの・文字列でないものは日付でない（今までどおり）", () => {
    expect(isDay("2026-1-01")).toBe(false);
    expect(isDay("20260101")).toBe(false);
    expect(isDay("")).toBe(false);
    expect(isDay(undefined)).toBe(false);
    expect(isDay(20260101)).toBe(false);
  });
});

describe("addDays：ある日付のふるまいは変えない", () => {
  it("月末・年末・うるう日をまたぐ", () => {
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2024-02-29", 1)).toBe("2024-03-01");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2026-04-30", 1)).toBe("2026-05-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2026-12-31", 0)).toBe("2026-12-31");
  });
});
