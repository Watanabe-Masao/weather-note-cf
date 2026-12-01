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
