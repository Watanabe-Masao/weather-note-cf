// @vitest-environment jsdom
// 月・年の概要の本体が、正本（目立った日・日のカード・2/29 の入口・読み込み中）に正しい側・行を渡すか（月年の台帳、段2 の受け口 R2-M）。
// 部品の側だけを壊して、狙った誤答で落ちる。値は作りもので、今年と前年で違う日・違う値にしてある。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { MonthReview } from "../../src/ui/MonthReview";
import { YearReview } from "../../src/ui/YearReview";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";

const TODAY = "2026-12-13";
const noop = () => undefined;
const mk = (d: string, max: number, rain = 0) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, max, min: max - 8, temp: max - 4, rain, sun: 6 }) as unknown as WeatherRow;

// 2025 年 11 月と、前年同曜日（364 日前：2024/11/2〜12/1）。今年の最暑は 11/5 の 25.0、前年の最暑は 2024/11/12 の 28.0。最後の日は今年 18.0・前年 17.5。
const monthRows: Record<string, WeatherRow> = {};
for (let i = 0; i < 30; i++) {
  const d = addDays("2025-11-01", i);
  monthRows[d] = mk(d, i === 4 ? 25 : 18);
}
for (let i = 0; i < 30; i++) {
  const d = addDays("2024-11-02", i);
  monthRows[d] = mk(d, i === 10 ? 28 : 17.5);
}
const month = (then?: (b: HTMLElement) => void) => renderPart(MonthReview, { store: storeWith(FIXED, monthRows), station: "47893", month: "2025-11", today: TODAY, onClose: noop }, then ?? null);

describe("月の概要の本体が渡す行（RM11・N14）", () => {
  it("目立った日のいちばん暑い日は、今年の行から（RM11：前年同曜日の行から選ばない）", () => {
    expect(month().match(/いちばん暑い日は (\S+)（最高 ([\d.]+)℃）/)?.slice(1).join(" ")).toBe("11/5 25.0");
  });
  it("日ごとの面の日のカード：前年同曜日の欄は前年の値（N14：今年の行を両側に渡さない）", () => {
    const t = month((b) => [...b.querySelectorAll("button")].find((x) => x.textContent?.trim() === "日ごと")?.click());
    // 選んだ日は月の最後の日（11/30）。カードの「最高」の行：今年 18.0・前年同曜日 17.5・差 +0.5。
    expect(t.match(/最高℃ ([\d.]+) ([\d.]+)/)?.slice(1).join(" ")).toBe("18.0 17.5");
  });
});

// 2024 年（うるう年）と 2023 年。雨は 2024/2/29 だけ 20.0mm、2023/1/1 だけ 10.0mm。暦の差は +10.0（両年に共通の日の差は −10.0）。
const yearRows: Record<string, WeatherRow> = {};
for (let d = "2023-01-01"; d <= "2024-12-31"; d = addDays(d, 1)) yearRows[d] = mk(d, 20, d === "2024-02-29" ? 20 : d === "2023-01-01" ? 10 : 0);
const year = (store: unknown, read?: (b: HTMLElement) => string) => renderPart(YearReview, { store: store as never, station: "47893", year: "2024", today: TODAY, onClose: noop, onMonth: noop }, null, read);

describe("年の概要の本体が渡す物（RM16・N10）", () => {
  it("年の雨の前年との差は、2/29 を足した暦の差 +10.0（RM16：2/29 を足さない入口を呼ばない）", () => {
    expect(year(storeWith(FIXED, yearRows)).match(/雨 [\d.]+mm .*?前年 ([+−±][\d.]+)/)?.[1]).toBe("+10.0");
  });
  it("読み込みがそろうまで目立った日を出さない（N10：読み込み中を目立った日に渡す）", () => {
    // 2024/12/31 だけ、まだ届いていない。
    // 目立った日の欄の 1 行目を読む（読み込み中ならその断り、出してしまえば最初の目立った日）。
    const first = year(storeWith(FIXED, yearRows, {}, { days: { "2024-12-31": "empty" } }), (b) => (b.querySelector(".year-standouts li")?.textContent ?? "").replace(/\s+/g, " ").trim());
    expect(first).toBe("目立った日は、読み込みがそろってから出します。");
  });
});
