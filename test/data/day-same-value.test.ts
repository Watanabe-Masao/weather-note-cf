// 1 日の所 D9（12/12）：同じ値（その日の気圧の幅）は、ひと目の札と 1 日のまとめの文で同じ計算・同じ桁（#952 の 1 つの表）。
// 期待値は固定の答え（手で書いた時間の値から：最低 1009.95 → 1010.0、最高 1021.54 → 1021.5）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { summaryLines } from "../support/daySummaryText";
import { row } from "../support/weather";

vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: false }) }));
// 概要の札（DayTiles）は平年値を読む（ふつうの幅の帯）。ここでは帯を見ないので、平年値は無いものとして描く。
vi.mock("../../src/data/normals", () => ({ useNormals: () => null }));
const { DayGlance } = await import("../../src/ui/DayGlance");

const D = "2026-11-10";
const day = row({ date: D, n: 10, type: "actual", provider: "JMA", max: 20, min: 10, temp: 15, rain: 0, humidity: 60, sun: 3, wind: 3.2 });
const pressures = Array.from({ length: 24 }, (_, i) => (i === 3 ? 1009.95 : i === 14 ? 1021.54 : 1015 + (i % 5) * 0.3));
const hours: WeatherRow[] = pressures.map((p, i) => row({ date: D, n: i + 1, type: "actual", provider: "JMA", temp: 15, pressure: p, wind: 2, windDir: "北", visibility: 20, humidity: 60 }));

const glanceText = () => {
  const store = {
    getDay: () => ({ state: "ready", row: day }),
    getLatest: () => null, getHours: () => ({ state: "ready", rows: hours }),
    hoursComing: () => false,
    // 前後の日の比べ（X1、12/17）が読む口。この試験では比べの材料は無い。
    rawDay: () => ({ state: "ready", rec: null, liveAt: null }), officialDay: () => null, hoursAskedBy: () => false,
    wantHours: () => {},
    subscribe: () => () => {},
  } as unknown as Parameters<typeof DayGlance>[0]["store"];
  return renderToStaticMarkup(createElement(DayGlance, { store, station: "47893", date: D, kind: "fixed" })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/,/g, "");
};

describe("同じ値はひと目とまとめで同じ（D9）", () => {
  it("気圧の幅：ひと目の札もまとめの文も 1010.0〜1021.5", () => {
    const glance = glanceText().match(/1\d{3}\.\d〜1\d{3}\.\d/)?.[0];
    const summary = summaryLines({ row: day, hours, feelWord: "", nextMin: null, sun: { rise: "6:45", set: "16:59" }, daytime: { from: 516, to: 1045 }, past: true })
      .find((l) => l.label === "湿度・気圧")!
      .text.replace(/,/g, "")
      .match(/1\d{3}\.\d〜1\d{3}\.\d/)?.[0];
    expect(`${glance} / ${summary}`).toBe("1010.0〜1021.5 / 1010.0〜1021.5");
  });
});
