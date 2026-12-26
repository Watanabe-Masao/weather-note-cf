// ひと目（src/ui/DayGlance.tsx）の降水の札の言葉（DS-10、日の台帳 D10）。12/13 段2 工程2 で気づいた本番の誤り：実績の 0.0 も「雨なし」と言っていた。
// 「雨なし」と言えるのは、実績で気象庁の表が「--」（現象なし、品質 none）のときだけ。0.0 は 0.5mm に届かない雨を含む。予報の 0 も「雨なし」と言わない。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";

vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: false }) }));
// 概要の札（DayTiles）は平年値を読む（ふつうの幅の帯）。ここでは帯を見ないので、平年値は無いものとして描く。
vi.mock("../../src/data/normals", () => ({ useNormals: () => null }));
const { DayGlance } = await import("../../src/ui/DayGlance");

const DATE = "2026-11-10";
const row = (o: Record<string, unknown>) => ({ date: DATE, n: 10, type: "actual", provider: "JMA", raw: {}, quality: {}, max: 20, min: 10, temp: 15, rain: 0, humidity: 60, sun: 3, wind: 3.2, ...o }) as unknown as WeatherRow;

function html(r: WeatherRow): string {
  const store = { getDay: () => ({ state: "ready", row: r }), getLatest: () => null, getHours: () => ({ state: "ready", rows: [] }), hoursComing: () => false, rawDay: () => ({ state: "ready", rec: null, liveAt: null }), officialDay: () => null, hoursAskedBy: () => false, wantHours: () => {}, subscribe: () => () => {} } as unknown as Parameters<typeof DayGlance>[0]["store"];
  return renderToStaticMarkup(createElement(DayGlance, { store, station: "47893", date: DATE, kind: "fixed" }));
}
/** 降水の札の名前の横の言葉（札の頭の tone-rain の欄）。 */
const rainWord = (r: WeatherRow): string | undefined => html(r).match(/<span>1時間ごと<\/span><span>([^<]*)<\/span>/)?.[1];
/** 降水の札の量（答えの欄 .fact-v）。言葉は根拠の行の右（12/19 札の骨組みにそろえた）。 */
const rainAmount = (r: WeatherRow): string => (html(r).match(/降水<\/span><\/div><div class="fact-answer"><span class="fact-v">(.*?)<\/span>/)?.[1] ?? "").replace(/<[^>]+>/g, "");

describe("ひと目の降水の札：「雨なし」は実績の「--」だけ（DS-10、D10）", () => {
  it("実績の 0.0（品質の印なし）は「雨なし」と言わず、量 0.0mm を見せる", () => {
    expect(rainWord(row({ rain: 0 }))).toBe("");
    expect(rainAmount(row({ rain: 0 }))).toBe("0.0mm");
  });
  it("実績で気象庁の表が「--」（品質 none）なら「雨なし」", () => {
    expect(rainWord(row({ rain: 0, quality: { rain: "none" } }))).toBe("雨なし");
  });
  it("予報の 0 は、品質 none でも「雨なし」と言わない", () => {
    expect(rainWord(row({ type: "forecast", rain: 0, quality: { rain: "none" } }))).toBe("");
  });
  it("0 より多ければ「雨あり」", () => {
    expect(rainWord(row({ rain: 0.5 }))).toBe("雨あり");
  });
});
