// @vitest-environment jsdom
// 月の概要の本体が、試しの文（AI）に渡す数の今年と前年を取り違えないか（月年の台帳 Y9、段2 の受け口 R2-M の N22）。
// 試しの文の部品（管理者だけに出る）を置き換えて、本体が渡した数から作る事実の文を読む。答えは手で書いた。
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { readReviewWire, reviewFacts } from "../../shared/reviewText";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";

vi.mock("../../src/ui/ReviewTrial", () => ({
  ReviewTrial: ({ wire }: { wire: unknown }) => createElement("p", { className: "wire-facts" }, wire ? reviewFacts(readReviewWire(wire)).join(" ") : "なし"),
}));
const { MonthReview } = await import("../../src/ui/MonthReview");

// 今年の平均気温は 14.0℃（毎日）、前年同曜日は 13.0℃（毎日）。
const rows: Record<string, WeatherRow> = {};
const mk = (d: string, temp: number) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, max: temp + 4, min: temp - 4, temp, rain: 0, sun: 6 }) as unknown as WeatherRow;
for (let i = 0; i < 30; i++) rows[addDays("2025-11-01", i)] = mk(addDays("2025-11-01", i), 14);
for (let i = 0; i < 30; i++) rows[addDays("2024-11-02", i)] = mk(addDays("2024-11-02", i), 13);

describe("試しの文に渡す数（N22）", () => {
  it("平均気温は今年の 14.0℃、前年同曜日より 1.0℃ 高い（今年と前年を逆に渡さない）", () => {
    const facts = renderPart(MonthReview, { store: storeWith(FIXED, rows), station: "47893", month: "2025-11", today: "2026-12-13", onClose: () => undefined }, null, (b) => b.querySelector(".wire-facts")?.textContent ?? "部品なし");
    expect(facts.match(/平均気温は[^。]*。[^。]*。/)?.[0]).toBe("平均気温は14.0℃。前年同曜日より1.0℃高い。");
  });
});
