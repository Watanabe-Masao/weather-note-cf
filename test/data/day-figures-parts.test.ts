// @vitest-environment jsdom
// 同じ日の値を、ひと目（DayGlance）・1 日の画面（DayDetail）・1 日のまとめの札（DaySummaryCard）が、表と同じ桁で出す（1 日の台帳 D9）。
// 段2 の受け口 R2-D9 の RD18b・RD19b・RD20b（部品の側だけを壊す）。最高 19.7℃・最低 9.8℃ の日を描き、桁を落とすと狙った誤答で落ちる。答えは手で書いた。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { DayDetail } from "../../src/ui/DayDetail";
import { DayGlance } from "../../src/ui/DayGlance";
import { DaySummaryCard } from "../../src/ui/DaySummaryCard";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";

const DATE = "2025-11-10";
const row = { date: DATE, n: 10, type: "actual", provider: "JMA", raw: {}, quality: {}, max: 19.7, min: 9.8, rain: 0, sun: 5.2, wind: 2.3, windMax: 5.1, gust: 9.4, humidity: 62 } as unknown as WeatherRow;
const noop = () => undefined;
const PREV = "2025-11-03";
const prevRow = { ...row, date: PREV, n: 3, max: 18.4, min: 8.6 } as unknown as WeatherRow;
const NEXT = "2025-11-11";
const nextRow = { ...row, date: NEXT, n: 11, max: 15.2, min: 7.1 } as unknown as WeatherRow;
const store = storeWith(FIXED, { [DATE]: row, [PREV]: prevRow });

describe("同じ日の値は、どの部品でも表と同じ桁（D9）", () => {
  it("ひと目：最高 19.7（整数の 20 にしない）", () => {
    const t = renderPart(DayGlance, { store, station: "47893", date: DATE, kind: "確定" });
    expect(t.match(/最高 ([\d.]+)/)?.[1]).toBe("19.7");
  });
  it("1 日のまとめの札：最高 19.7", () => {
    const t = renderPart(DaySummaryCard, { store, station: "47893", ask: { date: DATE, other: PREV }, typhoons: [] as never, onClose: noop });
    expect(t.match(/最高℃ ([\d.]+)/)?.[1]).toBe("19.7");
  });
  it("1 日の画面：最高気温 19.7℃", () => {
    const t = renderPart(DayDetail, { store: storeWith(FIXED, { [DATE]: row, [NEXT]: nextRow }), station: "47893", date: DATE, today: "2026-12-13", metric: "temp" as never, summary: true, onPickItem: noop, onPickSummary: noop, onPickAirq: noop, onOpenFeel: noop, onToggleSun: noop }, (b) => (b.querySelector(".dg-lead-btn") as HTMLElement | null)?.click());
    expect(t.match(/最高気温 ([\d.]+)℃/)?.[1]).toBe("19.7");
  });
});
