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

describe("ここまでの観測と、このあとの予報が等しい境目（12/15 意味の鍵の再審査 修正 4 の最後、渡辺さんが順 3 に足した）", () => {
  // ここまでの観測の最高 16.0（2 時）、このあとの予報の最高も 16.0（4 時）。日の最高も 16.0（観測に替えていない：超えていないので）。
  // 1 日の最高は 16.0 で、どちらでも同じ値。時刻は観測の 2 時（もう起きた事実）を言い、「このあと 16.0 の見込み」とは言わない。
  const tie = [15, 16, 15, 16].map((temp, i) => ({ ...base, type: i < 2 ? "actual" : "forecast", n: i + 1, temp }) as unknown as WeatherRow);
  const said = (day: { max: number; min: number }) => text(renderToStaticMarkup(createElement(TodaySplit, { rows: tie, station: "47893", day, group: "temp", nextMin: null })));
  it("等しければ「最高は 2 時の 16.0℃ で、もう過ぎました」", () => expect(said({ max: 16, min: 15 }).match(/今日の最高は[^。]*/)?.[0]).toBe("今日の最高は2時の 16.0℃ で、もう過ぎました"));
  it("このあとの欄の最高も 16.0（日の最高は観測を超えていないので、時間の予報の値のまま）", () => expect(said({ max: 16, min: 15 }).match(/予報 このあと [^最]*最高 ([\d.]+)/)?.[1]).toBe("16.0"));
  it("日の最高が 0.1 だけ上なら、このあとの最高は日の最高で「このあと 16.1℃ の見込み」", () => expect(said({ max: 16.1, min: 15 }).match(/最高はこのあと[^℃]*℃/)?.[0]).toBe("最高はこのあと 16.1℃"));
});
