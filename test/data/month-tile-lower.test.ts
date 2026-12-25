// 月・年の概要のタイルと試しの文（AI）の下限（12/13 段2 の審査 SA-01、本番の誤り）：判明分 82.5mm を「少なくとも 83mm」と、
// 下限より大きく言っていた（整数の桁で四捨五入）。下限は見せる桁で切り捨てる。タイルの桁は表と同じ 0.1。答えは手で書いた。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { lowerText, shownOf, TILE_DIGITS, type MonthStats } from "../../src/monthStats";
import { Tile } from "../../src/ui/month/MonthTile";
import { readReviewWire, reviewFacts } from "../../shared/reviewText";

const text = (s: string) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const a = { rain: 82.5, sun: 120.45, q: { rain: { lower: true }, sun: { lower: true } } } as unknown as MonthStats;
const b = { rain: 83, sun: 130, q: {} } as unknown as MonthStats;

describe("下限は切り上げない（月・年の概要）", () => {
  it("タイルの桁は表と同じ 0.1（雨・日照）", () => {
    expect(TILE_DIGITS.rain).toBe(1);
    expect(TILE_DIGITS.sun).toBe(1);
  });
  it("雨のタイル：判明分 82.5mm は「少なくとも 82.5」。前年との組の差は −0.5（27日で）", () => {
    const html = renderToStaticMarkup(createElement(Tile, { name: "雨", a, b, k: "rain", pair: { a: 82.5, b: 83, d: -0.5, pairs: 27, expected: 28 } as never, unit: "mm", digits: TILE_DIGITS.rain, color: "blue" }));
    expect(text(html)).toContain("少なくとも 82.5mm");
    expect(text(html)).toContain("前年 −0.5（27日で）");
  });
  it("桁を 0 にしても切り上げない：82.5 は「少なくとも 82」、120.45 時間は 0.1 の桁で「少なくとも 120.4」", () => {
    expect(lowerText(82.5, 0)).toBe("82");
    expect(shownOf(a, "sun", 1, "h")).toBe("少なくとも 120.4h");
  });
  it("試しの文（AI に渡す事実）も同じ：少なくとも 82.5mm、前年同曜日より 0.5mm 少ない（27日で）", () => {
    const f = reviewFacts(readReviewWire({ month: "2026-11", days: 27, upTo: "2026-11-28", rain: { v: 82.5, lower: true, pair: { a: 82.5, b: 83, days: 27, of: 28 } } }));
    expect(f.find((x) => x.startsWith("雨の量"))).toBe("雨の量は少なくとも82.5mm。前年同曜日より0.5mm少ない（両方の年に値のある27日で比べて）。");
  });
});
