// @vitest-environment jsdom
// ひと目の「この1か月」の幅（12/14 段2 の完了審査 A の SA-C-02）：前の 30 日は観測した日だけ。
// 先の日を見ると前の 30 日に予報の日が入り、予報の値が幅の端になっていた（#1023 の決め b と同じ型）。
// この日そのものは予報でも幅に入れる（この日の値が幅の外に出ないように）。答えは手で書いた（審査 A の添付 E-2 から）。
import { describe, expect, it, vi } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";

vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: false }) }));
const { DayGlance } = await import("../../src/ui/DayGlance");

const ST = "47893";
const TODAY = "2026-12-13";
const R = (date: string, type: "actual" | "forecast", o: Record<string, unknown> = {}) =>
  ({ date, n: +date.slice(8), type, provider: "JMA", raw: {}, quality: {}, max: 20.04, min: 12.06, temp: 16.04, rain: 0, sun: 4.04, ...o }) as unknown as WeatherRow;
function rows(over: Record<string, Record<string, unknown>> = {}): Record<string, WeatherRow> {
  const out: Record<string, WeatherRow> = {};
  for (let i = 0; i < 70; i++) {
    const d = addDays("2026-10-20", i);
    out[d] = R(d, d > TODAY ? "forecast" : "actual", over[d] ?? {});
  }
  return out;
}
const range = (date: string, over: Record<string, Record<string, unknown>>) => {
  const text = renderPart(DayGlance as never, { store: storeWith(FIXED, rows(over)), station: ST, date, today: TODAY, kind: date > TODAY ? "weekly" : "fixed" } as never);
  return text.match(/この1か月 [\d.]+〜[\d.]+℃/)?.[0] ?? "（幅が出ない）";
};

describe("ひと目の「この1か月」の幅は、前の 30 日のうち観測した日だけ（SA-C-02）", () => {
  it("12/16（予報）を見る。12/15（予報）の最高だけ 30.0：上の端は観測した日の 20.0", () => {
    expect(range("2026-12-16", { "2026-12-15": { max: 30.04 } })).toBe("この1か月 12.1〜20.0℃");
  });
  it("対照：12/13（実績）を見る。12/12（実績）の最高が 30.0 なら、上の端は 30.0", () => {
    expect(range("2026-12-13", { "2026-12-12": { max: 30.04 } })).toBe("この1か月 12.1〜30.0℃");
  });
  // 資料不足の値（DS-10「順位・統計値には入れない」、SA-C-04）：その日の資料不足の値は幅に入れない（12/14 試験の見直し C で、前の insufficient-mark.test.ts から移した）。
  it("12/10 の最高 28.4 が資料不足：幅の上の端は 20.0（28.4 ではない）", () => {
    expect(range("2026-12-10", { "2026-12-10": { max: 28.44, quality: { max: "insufficient" } } })).toBe("この1か月 12.1〜20.0℃");
  });
  it("対照：資料不足でなければ 12/10 の最高 28.4 は幅の上の端", () => {
    expect(range("2026-12-10", { "2026-12-10": { max: 28.44 } })).toBe("この1か月 12.1〜28.4℃");
  });
  it("この日そのもの（12/16・予報）の最高 31.0 は幅に入れる（この日が幅の外に出ない）", () => {
    expect(range("2026-12-16", { "2026-12-16": { max: 31.04 } })).toBe("この1か月 12.1〜31.0℃");
  });
});
