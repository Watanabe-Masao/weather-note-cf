// 今日の分け方（src/ui/TodaySplit.tsx）の降水：欠けた時間があれば、合計は分かっている時間の分だと添える（そろった合計に見せない）。
// 12/13 試験の在り方の外の審査 T1-01（P0）：欠測を含む 3 時間（1・×・2）と、そろった 3 時間（1・0・2）が、どちらも「降水 3.0 mm」だった。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { restWord, splitToday, withDay } from "../../src/todaySplit";
import { TodaySplit } from "../../src/ui/TodaySplit";

const D = "2026-12-13";
const h = (n: number, rain: number | null, type: "actual" | "forecast" = "actual"): WeatherRow =>
  ({ date: D, n, type, provider: type === "actual" ? "JMA" : "Open-Meteo", raw: {}, quality: {}, rain, temp: 10, wind: 2 }) as WeatherRow;
const fc = (from: number, rain = 0) => Array.from({ length: 25 - from }, (_, i) => h(from + i, rain, "forecast"));
/** 「観測」と「予報」の区切りの、降水の値の欄（値と添え書き）。 */
const rainCell = (rows: WeatherRow[], kind: "obs" | "fc") => {
  const html = renderToStaticMarkup(createElement(TodaySplit, { rows, station: "47893", day: { max: null, min: null }, group: "rainwind", nextMin: null }));
  const cell = html.split('class="ts-cell ')[kind === "obs" ? 1 : 2] ?? "";
  return cell.match(/<dt>降水<\/dt><dd>(.*?)<\/dd>/)?.[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() ?? "（欄が無い）";
};

describe("今日の分け方：降水の合計と、そろった時間", () => {
  it("観測の 2 時が欠測（1・×・2）：「3.0 mm（2時間分）」", () => {
    expect(rainCell([h(1, 1), h(2, null), h(3, 2), ...fc(4)], "obs")).toBe("3.0 mm（2時間分）");
  });
  it("観測がそろった（1・0・2）：「3.0 mm」だけ", () => {
    expect(rainCell([h(1, 1), h(2, 0), h(3, 2), ...fc(4)], "obs")).toBe("3.0 mm");
  });
  it("観測の 2 時の行そのものが無い：「3.0 mm（2時間分）」", () => {
    expect(rainCell([h(1, 1), h(3, 2), ...fc(4)], "obs")).toBe("3.0 mm（2時間分）");
  });
  it("このあとの 1 時間が欠けた：予報の側に「（20時間分）」", () => {
    const rows = [h(1, 0), h(2, 0), h(3, 0), ...fc(4, 0.1).map((r) => (r.n === 10 ? { ...r, rain: null } : r))];
    expect(rainCell(rows, "fc")).toBe("2.0 mm（20時間分）");
  });
  it("このあとの合計の 1 文：欠けていれば「少なくとも」（同じ型、今日のまとめの雨の行と同じ）", () => {
    const rows = [h(1, 0), h(2, 0), h(3, 0), ...fc(4, 1).map((r) => (r.n === 10 ? { ...r, rain: null } : r))];
    expect(restWord(withDay(splitToday(rows)!, { max: null, min: null }), "rainwind")).toBe("このあと雨 少なくとも 20.0mm の予報。");
    expect(restWord(withDay(splitToday([h(1, 0), ...fc(2, 1)])!, { max: null, min: null }), "rainwind")).toBe("このあと雨 23.0mm の予報。");
  });
});
