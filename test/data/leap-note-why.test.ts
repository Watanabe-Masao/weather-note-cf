// @vitest-environment jsdom
// 年の注記の 2/29（12/15 再審査 3 回目 K4-05）：入れなかったわけは演算の答えから。資料不足は値があるので「値が無く」と言わない。
// 入力：2024 年（うるう年）。どの日も雨 1mm、2/29 は資料不足の 20mm（または値なし）。前年 2023 は 365 日とも 1mm。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { addDays } from "../../shared/dates";
import { sameDatePairs } from "../../shared/prevYear";
import type { WeatherRow } from "../../shared/types";
import { PairNote } from "../../src/ui/month/MonthTile";
import { pairsWithOnlyOf } from "../../src/monthStats";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";

const span = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
const row = (d: string, leap: Partial<WeatherRow>) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 14, min: 6, rain: 1, sun: 5, ...(d.endsWith("-02-29") ? leap : {}) }) as unknown as WeatherRow;
const noteOf = (leap: Partial<WeatherRow>) => {
  const days = span("2024-01-01", "2024-12-31");
  const store = storeWith(FIXED, Object.fromEntries([...span("2023-01-01", "2023-12-31"), ...days].map((d) => [d, row(d, leap)])));
  const p = sameDatePairs(days);
  const pr = pairsWithOnlyOf(store, "47893", p.a, p.b, p.onlyA, p.onlyB);
  return { pr, text: renderPart(() => createElement(PairNote, { pairs: pr, keys: ["rain"] }), {}) };
};

describe("年の注記の 2/29：入れなかったわけ（K4-05）", () => {
  it("資料不足の 20mm：わけは insufficient、注記は「資料不足のため」", () => {
    const { pr, text } = noteOf({ rain: 20, quality: { rain: "insufficient" } } as never);
    expect([pr.rain?.only?.a[0]?.why, text]).toEqual(["insufficient", "2/29 は降水の合計が資料不足のため、入れていません。"]);
  });
  it("値が無い：わけは absent、注記は今までどおり「値が無く」", () => {
    const { pr, text } = noteOf({ rain: null } as never);
    expect([pr.rain?.only?.a[0]?.why, text]).toEqual(["absent", "2/29 は降水の合計の値が無く、入れていません。"]);
  });
});
