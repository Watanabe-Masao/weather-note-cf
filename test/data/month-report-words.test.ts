// 月のレポートの文（12/12 意味修正、段1 月年 rd-1c）：寒暖差の日数の「少なくとも」と、同じ量の旬を「いちばん」と言わない。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { MonthReport } from "../../src/ui/MonthReview";
import type { WeatherStore } from "../../src/data/store";
import { sameWeekdayBack } from "../../shared/prevYear";

const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const row = (d: string, o: Partial<WeatherRow> = {}) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 20, min: 12, rain: 0, sun: 7, ...o }) as WeatherRow;
const text = (rows: (WeatherRow | null)[]) => {
  const daysB = days.map((d) => sameWeekdayBack(d));
  const by = new Map<string, WeatherRow | null>(days.map((d, i) => [d, rows[i]] as const));
  const store = { getDay: (_s: string, d: string) => ({ date: d, state: "ready", row: by.get(d) ?? null, kind: "fixed", fetchedAt: Date.parse("2026-12-05T00:00:00Z") }) } as unknown as WeatherStore;
  return renderToStaticMarkup(createElement(MonthReport, { station: "47893", days, daysB, parts: null, rows, rowsB: days.map(() => null), picked: false, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown: null, store }))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
};

/** 文の中の、head で始まる 1 文（。まで）。無ければ undefined（落ちたときに、出た文がそのまま見えるように）。 */
const sentence = (t: string, head: string) => t.match(new RegExp(`${head}[^。]*。`))?.[0];

describe("月のレポート：寒暖差 10℃ 以上の日数", () => {
  const wide = (d: string) => row(d, { max: 25, min: 10 });
  it("そろえば日数だけ", () => {
    expect(sentence(text(days.map((d, i) => (i < 3 ? wide(d) : row(d)))), "寒暖差")).toBe("寒暖差 10℃以上の日が 3日。");
  });
  it("最低が欠けた日があれば「少なくとも」（欠けた日を寒暖差の小さい日と数えない）", () => {
    expect(sentence(text(days.map((d, i) => (i < 3 ? wide(d) : i === 10 ? row(d, { min: null as unknown as number }) : row(d)))), "寒暖差")).toBe("寒暖差 10℃以上の日が 少なくとも 3日。");
  });
});

describe("月のレポート：いちばん雨の多かった旬", () => {
  it("1 つに決まれば言う（上旬 12 mm）", () => {
    const r = days.map((d, i) => row(d, { rain: i === 1 ? 12 : i === 15 ? 5 : 0 }));
    expect(sentence(text(r), "雨がいちばん多かったのは")).toBe("雨がいちばん多かったのは上旬（12mm）。");
  });
  it("見せる桁（mm の整数）で同じ量の旬が並べば言わない", () => {
    const r = days.map((d, i) => row(d, { rain: i === 1 ? 12.2 : i === 15 ? 11.9 : 0 }));
    expect(sentence(text(r), "雨がいちばん多かったのは")).toBeUndefined();
  });
});
