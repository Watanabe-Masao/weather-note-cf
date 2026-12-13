// 今日の分け方の部品（TodaySplit.tsx）：値と言葉は日の値にそろえる（withDay）。段2 の受け口 R2-TS の RD14（部品の側だけを壊す）。
// 日の最高 23.0℃ と、時間の最高 18.0℃ を分けた入力で、部品が日の値で言うことを確かめる。答えは手で書いた。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TodaySplit } from "../../src/ui/TodaySplit";
import type { WeatherRow } from "../../shared/types";

const base = { date: "2026-11-10", provider: "JMA", raw: {}, quality: {}, rain: 0 };
const rows = [14, 16, 18, 17].map((temp, i) => ({ ...base, type: i < 2 ? "actual" : "forecast", n: i + 1, temp }) as unknown as WeatherRow);
const text = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const render = () => text(renderToStaticMarkup(createElement(TodaySplit, { rows, station: "47893", day: { max: 23, min: 14 }, group: "temp", nextMin: null })));

describe("今日の分け方の部品は日の値で言う（RD14）", () => {
  it("このあとの欄の最高は、時間の最高 18.0 でなく日の最高 23.0", () => {
    expect(render().match(/予報 このあと [^最]*最高 ([\d.]+)/)?.[1]).toBe("23.0");
  });
  it("言葉も日の最高で言う（時刻は言わない）", () => {
    expect(render().match(/最高はこのあと[^℃]*℃/)?.[0]).toBe("最高はこのあと 23.0℃");
  });
});
