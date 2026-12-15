// 暦の決まり 段 4（設計審査 L-04、12/10 渡辺さん「月ごとの棒グラフに注 1 行」）：2 月の日数が違う年は、日数と 2/29 の値を添える。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { febNoteText } from "../../src/ui/YearReview";

const row = { date: "2024-02-29", n: 29, type: "actual", raw: {}, quality: {}, max: 14.2, min: 5.1, rain: 15.5, sun: 0 } as unknown as WeatherRow;

describe("月ごとの 2 月の注（段 4）", () => {
  it("うるう年を見るとき：見ている年の 2/29 の値（項目ごと）", () => {
    const f = { a: 29, b: 28, leap: { side: "a" as const, row } };
    expect(febNoteText(f, "rain", "2024", "2023")).toBe("2 月は 2024年 29日・2023年 28日（2/29 の雨 15.5mm）。");
    expect(febNoteText(f, "sun", "2024", "2023")).toBe("2 月は 2024年 29日・2023年 28日（2/29 の日照 0.0時間）。");
    expect(febNoteText(f, "temp", "2024", "2023")).toBe("2 月は 2024年 29日・2023年 28日（2/29 は最高 14.2℃・最低 5.1℃）。");
  });
  it("前年がうるう年：前年の 2/29 と言う", () => {
    expect(febNoteText({ a: 28, b: 29, leap: { side: "b", row } }, "rain", "2025", "2024")).toBe("2 月は 2025年 28日・2024年 29日（2024年の 2/29 の雨 15.5mm）。");
  });
  it("2/29 が資料不足：値に「]」を添えて資料不足と言う（12/15 決定 (a)、再審査 3 回目 K4-05。前は「値が無い」）。値が無ければ値が無い。日数が同じなら注は出さない", () => {
    const bad = { ...row, quality: { rain: "insufficient" } } as unknown as WeatherRow;
    expect(febNoteText({ a: 29, b: 28, leap: { side: "a", row: bad } }, "rain", "2024", "2023")).toBe("2 月は 2024年 29日・2023年 28日（2/29 の雨 15.5]mm（資料不足））。");
    expect(febNoteText({ a: 29, b: 28, leap: { side: "a", row: { ...row, rain: null } as unknown as WeatherRow } }, "rain", "2024", "2023")).toBe("2 月は 2024年 29日・2023年 28日（2/29 は値が無い）。");
    expect(febNoteText({ a: 28, b: 28, leap: null }, "rain", "2026", "2025")).toBeNull();
    expect(febNoteText(null, "rain", "2026", "2025")).toBeNull();
  });
});
