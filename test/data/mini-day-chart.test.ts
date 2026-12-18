// その日の要約の小さなグラフ（MiniDayChart）：欠け・予報・頭打ちを「ない」「同じ」に見せない（design-system 4.1・4.12c）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { MiniDayChart } from "../../src/ui/MiniDayChart";

const day = (o: { miss?: number[]; fcFrom?: number; rain?: Record<number, number> } = {}): WeatherRow[] =>
  Array.from({ length: 24 }, (_, i) => i + 1)
    .filter((n) => !o.miss?.includes(n))
    .map((n) => ({ date: "2026-12-10", n, temp: 5 + n / 4, rain: o.rain?.[n] ?? 0, type: o.fcFrom && n >= o.fcFrom ? "forecast" : "actual" }) as unknown as WeatherRow);
const draw = (rows: WeatherRow[], otherRows: WeatherRow[] | null) => renderToStaticMarkup(createElement(MiniDayChart, { rows, otherRows, label: "x" }));
const count = (html: string, attr: string) => html.split(attr).length - 1;

describe("MiniDayChart", () => {
  it("前後が欠けた 1 時間だけの値は、点で残す（対象日は塗り、比較日は枠）。線ではつながない", () => {
    const html = draw(day({ miss: [5, 6, 8, 9] }), day({ miss: [18, 20] }));
    expect(count(html, 'data-lone="target"')).toBe(1);
    expect(count(html, 'data-lone="compare"')).toBe(1);
    expect(html).toMatch(/data-lone="compare"[^>]*fill="none"/);
    // 対象日：1〜4時・10〜24時の 2 本、比較日：1〜17時・21〜24時の 2 本
    expect(count(html, 'fill="none" stroke-width=') + count(html, "stroke-linejoin")).toBeGreaterThanOrEqual(4);
  });
  it("欠けの無い日には点を足さない", () => {
    expect(count(draw(day(), day()), "data-lone")).toBe(0);
  });
  it("予報の時間（どちらかの日）は網かけにし、最初の時間に「予報」と書く。観測だけの日には網かけが無い", () => {
    const html = draw(day({ fcFrom: 14 }), day());
    expect(count(html, 'data-hatch="forecast"')).toBe(11);
    expect(count(html, ">予報<")).toBe(1);
    expect(count(draw(day(), day()), "data-hatch")).toBe(0);
    expect(count(draw(day(), day({ fcFrom: 20 })), 'data-hatch="forecast"')).toBe(5);
  });
  it("棒の頭打ち（5mm）を超えた時間だけに「上に続く」印。ちょうど 5mm と 0 には付けない", () => {
    const html = draw(day({ rain: { 15: 3, 16: 12, 17: 5 } }), day({ rain: { 3: 30 } }));
    expect(count(html, "data-rain-over")).toBe(1);
    expect(html).toContain('data-rain-over="16"');
  });
});
