// 天気の印が無い時刻の理由（12/2 渡辺さん「— ではなくアイコン」）。12/4：日付（昨日・今日か）で「まだ」「欠測」に寄せない。
// 元の表に × ・/// があれば「欠測」、空欄・行なしは「判定できない」（くわしくは test/no-value-undetermined.test.ts）。
import { describe, expect, it } from "vitest";
import { wxMissing, wxMissingDetail } from "../../src/ui/wxMissing";
import type { WeatherRow } from "../../shared/types";

const row = (n: number, extra: Partial<WeatherRow> = {}) => ({ date: "2026-12-01", n, type: "actual", provider: "JMA", raw: {}, quality: {}, ...extra }) as unknown as WeatherRow;

describe("天気の印が無い理由", () => {
  it("日をまたいだ直後の 24時も、古い日も、空欄なら同じ「判定できない」", () => {
    expect(wxMissing([row(24)], [24])).toBe("undetermined");
    expect(wxMissing([], [3, 4])).toBe("undetermined");
    expect(wxMissing([row(3, { unpublished: ["weather"] } as Partial<WeatherRow>)], [3, 4])).toBe("undetermined");
  });
  it("元の表の × は「欠測」", () => {
    expect(wxMissing([row(24, { raw: { weather: "×" } } as Partial<WeatherRow>)], [24])).toBe("absent");
  });
});

describe("確かめていない天気の番号（12/2 0〜1時）", () => {
  it("番号が届いていれば「判定できない」で、説明に番号と、文字に変換できないことを出す", () => {
    const r = row(1, { date: "2026-12-02", raw: { weatherCode: "4" } } as Partial<WeatherRow>);
    expect(wxMissing([r], [1])).toBe("undetermined");
    expect(wxMissingDetail([r], [1], "undetermined")).toContain("番号 4");
    expect(wxMissingDetail([r], [1], "undetermined")).toContain("変換できない");
  });
});
