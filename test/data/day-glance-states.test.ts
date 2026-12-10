// ひと目（src/ui/DayGlance.tsx）の札の反例（改善レビュー 12/10 R-01・R-07）。今の main で起きることを確かめた。
// 直すまでは it.fails（期待どおりに落ちる。直ったら落ちなくなって知らせるので、そのとき it に戻す）。
// 直しは別の PR で（engineering-principles 8章：反例の試験を先に、直しは意味を変える変更として分ける）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";

// 空気（CAMS）とレーダーの取得は、この試験の外（同期の購読は server の描画で動かないので、空の答えに替える）。
vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: false }) }));
const { DayGlance } = await import("../../src/ui/DayGlance");

const DATE = "2026-11-10";
const day = { date: DATE, n: 10, type: "actual", provider: "JMA", raw: {}, quality: {}, max: 20, min: 10, temp: 15, rain: 0, humidity: 60, sun: 3, wind: 3.2 } as unknown as WeatherRow;
const hour = (n: number, pressure: number) =>
  ({ date: DATE, n, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, pressure, wind: 2, windDir: "北", visibility: 20, humidity: 60 }) as unknown as WeatherRow;

/** 日の行は読めていて、時間ごとの記録だけが hours の状態のときの、ひと目の文字。 */
function glance(hours: { state: string; rows?: WeatherRow[] }): string {
  const store = {
    getDay: () => ({ state: "ready", row: day }),
    getHours: () => hours,
    wantHours: () => {},
    subscribe: () => () => {},
  } as unknown as Parameters<typeof DayGlance>[0]["store"];
  const html = renderToStaticMarkup(createElement(DayGlance, { store, station: "47893", date: DATE, kind: "確定" }));
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}
const tile = (t: string, head: string, next: string) => t.slice(t.indexOf(head), t.indexOf(next, t.indexOf(head) + head.length));

describe("ひと目の札：時間ごとの記録の状態（R-01）", () => {
  // 風の札の値（v("wind")）と最大風速は日の行から取るので、時間ごとの記録の状態とは関係しない（独立レビュー 12/10）。ここでは見ない。
  it("今の main で起きること：読み込み中に、気圧・見通しが「—」だけ（反例の確かめ）", () => {
    const t = glance({ state: "loading" });
    expect(tile(t, "気圧", "空気")).toMatch(/— hPa/);
    expect(t).toMatch(/見通しの最小 —/);
  });
  it.fails("読み込み中の気圧の札は「—」だけにしない（読み込み中と分かる）", () => {
    expect(tile(glance({ state: "loading" }), "気圧", "空気")).not.toMatch(/— hPa/);
  });
  it.fails("読み込み中と、取れなかった（error）で、札の言い方が違う", () => {
    const a = tile(glance({ state: "loading" }), "気圧", "空気");
    const b = tile(glance({ state: "error" }), "気圧", "空気");
    expect(a).not.toEqual(b);
  });
  it.fails("読み込み中と取れなかった（error）に「時間ごとの値がまだありません」と言わない", () => {
    expect(glance({ state: "loading" })).not.toMatch(/時間ごとの値がまだありません/);
    expect(glance({ state: "error" })).not.toMatch(/時間ごとの値がまだありません/);
  });
});

describe("ひと目の気圧の幅（R-07）", () => {
  const flat = { state: "ready", rows: Array.from({ length: 24 }, (_, i) => hour(i + 1, 1015.2 + (i % 3) * 0.1)) };
  it("今の main で起きること：丸めて同じなら「1015〜1015」（反例の確かめ）", () => {
    expect(tile(glance(flat), "気圧", "空気")).toMatch(/1,?015〜1,?015/);
  });
  it.fails("丸めた最小と最大が同じなら、値は 1 つだけ言う", () => {
    expect(tile(glance(flat), "気圧", "空気")).not.toMatch(/1,?015〜1,?015/);
  });
});
