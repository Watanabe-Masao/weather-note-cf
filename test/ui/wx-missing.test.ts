// 天気の印が無い時刻の理由（12/2 渡辺さん「— ではなくアイコン」）：昨日・今日は「まだ」、それより前は「欠測」。
import { describe, expect, it } from "vitest";
import { wxMissing } from "../../src/ui/wxMissing";
import type { WeatherRow } from "../../shared/types";

const row = (n: number, extra: Partial<WeatherRow> = {}) => ({ date: "2026-12-01", n, type: "actual", provider: "JMA", raw: {}, quality: {}, ...extra }) as unknown as WeatherRow;

describe("天気の印が無い理由", () => {
  it("昨日・今日は「まだ」（日をまたいだ直後の 24時など）", () => {
    expect(wxMissing([row(24)], [24], "2026-12-01", "2026-12-02")).toBe("pending");
    expect(wxMissing([], [3, 4], "2026-12-02", "2026-12-02")).toBe("pending");
  });
  it("それより前は「欠測」。公表前の印があれば古い日でも「まだ」", () => {
    expect(wxMissing([row(24)], [24], "2026-11-29", "2026-12-02")).toBe("absent");
    expect(wxMissing([row(3, { unpublished: ["weather"] } as Partial<WeatherRow>)], [3, 4], "2026-11-29", "2026-12-02")).toBe("pending");
  });
});

describe("確かめていない天気の番号（12/2 0〜1時）", () => {
  it("番号が届いていれば、今日でも「欠測」で、説明に番号を出す", async () => {
    const { wxMissingDetail } = await import("../../src/ui/wxMissing");
    const r = row(1, { date: "2026-12-02", raw: { weatherCode: "4" } } as Partial<WeatherRow>);
    expect(wxMissing([r], [1], "2026-12-02", "2026-12-02")).toBe("absent");
    expect(wxMissingDetail([r], [1], "absent")).toContain("番号 4");
    expect(wxMissingDetail([row(1)], [1], "absent")).toBe("この時刻の前後に気象庁の天気の記録が無い");
    expect(wxMissingDetail([row(1)], [1], "pending")).toBe("気象庁の天気の記録がまだ出ていない");
  });
});
