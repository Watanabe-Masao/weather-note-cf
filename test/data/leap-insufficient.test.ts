// 年の概要の 2/29 の内訳（YearReview の leapBreakdown）：資料不足の 2/29 の値を「2/29 に Nmm」と言わないか（12/14 段3 条件 4 の登録で、読んで気づいた疑い）。
// 内訳は、組の差の相手の無い日のうち used（集計に使った日）だけを言う。資料不足の 2/29 が used にならないことを、画面と同じ入口（pairsWithOnlyOf）で確かめる。答えは手で書いた。
import { describe, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { pairsWithOnlyOf } from "../../src/ui/MonthReview";
import { fakeStore } from "../support/store";

const row = (d: string, o: Partial<WeatherRow> = {}) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 15, min: 5, rain: 1, sun: 5, ...o }) as WeatherRow;
const days = ["2024-02-27", "2024-02-28"];
const daysB = ["2023-02-27", "2023-02-28"];
const used = (leap: WeatherRow) => {
  const store = fakeStore({ days: Object.fromEntries([...[...days, ...daysB].map((d) => [d, row(d)]), ["2024-02-29", leap]]), other: "ready", kind: "fixed", fetchedAt: Date.parse("2025-01-01T00:00:00Z") });
  return pairsWithOnlyOf(store as never, "47893", days, daysB, ["2024-02-29"], []).rain?.only?.a.find((x) => x.date === "2024-02-29")?.used;
};

describe("2/29 の内訳は、資料不足の値を集計にも言葉にも使わない", () => {
  it("ふつうの 2/29 は使う（対照）", () => {
    if (used(row("2024-02-29", { rain: 19.54 })) !== true) throw new Error("ふつうの 2/29 を使っていない（試験の作りの誤り）");
  });
  it("雨が資料不足の 2/29 は使わない（内訳に「2/29 に 19.5mm」と出ない）", () => {
    const u = used(row("2024-02-29", { rain: 19.54, quality: { rain: "insufficient" } }));
    if (u !== false) throw new Error(`資料不足の 2/29 を使った：used=${String(u)}`);
  });
});
