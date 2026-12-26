// ひと目（src/ui/DayGlance.tsx）の札（改善レビュー 12/10 R-01・R-07）。反例（#923 で it.fails）を、直した PR で it に戻した。
// 時間ごとの記録の「読み込み中」は、店の本物の状態（state "empty" で、hoursComing が true）で作る（前は "loading" という店に無い状態で作っていた）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";

// 空気（CAMS）とレーダーの取得は、この試験の外（同期の購読は server の描画で動かないので、空の答えに替える）。
vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: false }) }));
// 概要の札（DayTiles）は平年値を読む（ふつうの幅の帯）。ここでは帯を見ないので、平年値は無いものとして描く。
vi.mock("../../src/data/normals", () => ({ useNormals: () => null }));
const { DayGlance } = await import("../../src/ui/DayGlance");

const DATE = "2026-11-10";
const day = { date: DATE, n: 10, type: "actual", provider: "JMA", raw: {}, quality: {}, max: 20, min: 10, temp: 15, rain: 0, humidity: 60, sun: 3, wind: 3.2 } as unknown as WeatherRow;
const hour = (n: number, pressure: number) =>
  ({ date: DATE, n, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, pressure, wind: 2, windDir: "北", visibility: 20, humidity: 60 }) as unknown as WeatherRow;

/** 日の行は読めていて、時間ごとの記録だけが hours の状態のときの、ひと目の文字。 */
function glance(hours: { state: string; rows?: WeatherRow[] }): string {
  const store = {
    getDay: () => ({ state: "ready", row: day }),
    getLatest: () => null, getHours: () => hours,
    hoursComing: () => true,
    // 前後の日の比べ（X1、12/17）が読む口。この試験では比べの材料は無い。
    rawDay: () => ({ state: "ready", rec: null, liveAt: null }), officialDay: () => null, hoursAskedBy: () => false,
    wantHours: () => {},
    subscribe: () => () => {},
  } as unknown as Parameters<typeof DayGlance>[0]["store"];
  const html = renderToStaticMarkup(createElement(DayGlance, { store, station: "47893", date: DATE, kind: "fixed" }));
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}
const tile = (t: string, head: string, next: string) => t.slice(t.indexOf(head), t.indexOf(next, t.indexOf(head) + head.length));

describe("ひと目の札：時間ごとの記録の状態（R-01）", () => {
  // 風の札の値（v("wind")）と最大風速は日の行から取るので、時間ごとの記録の状態とは関係しない（独立レビュー 12/10）。ここでは見ない。
  it("読み込み中は「読み込み中」、取れなかったは札の名前「取得失敗」と言う（気圧・見通し。12/12 J2：札は「取得失敗」）", () => {
    expect(tile(glance({ state: "empty" }), "気圧", "空気")).toMatch(/読み込み中/);
    expect(tile(glance({ state: "error" }), "気圧", "空気")).toMatch(/取得失敗/);
    expect(glance({ state: "error" })).toMatch(/見通しの最小 取得失敗/);
  });
  it("読み込み中の気圧の札は「—」だけにしない（読み込み中と分かる）", () => {
    expect(tile(glance({ state: "empty" }), "気圧", "空気")).not.toMatch(/— hPa/);
  });
  it("読み込み中と、取れなかった（error）で、札の言い方が違う", () => {
    const a = tile(glance({ state: "empty" }), "気圧", "空気");
    const b = tile(glance({ state: "error" }), "気圧", "空気");
    expect(a).not.toEqual(b);
  });
  it("読み込み中と取れなかった（error）に「時間ごとの値がまだありません」と言わない", () => {
    expect(glance({ state: "empty" })).not.toMatch(/時間ごとの値がまだありません/);
    expect(glance({ state: "error" })).not.toMatch(/時間ごとの値がまだありません/);
  });
});

describe("ひと目の気圧の幅（R-07）", () => {
  // 気圧の桁は 0.1 hPa（#952、量の定義の 1 つの表）。
  const flat = { state: "ready", rows: Array.from({ length: 24 }, (_, i) => hour(i + 1, 1015.2 + (i % 3) * 0.01)) };
  it("丸めて同じなら値は 1 つ（1,015.2 hPa）", () => {
    expect(tile(glance(flat), "気圧", "空気")).toMatch(/1,?015\.2 hPa/);
  });
  it("丸めた最小と最大が同じなら、値は 1 つだけ言う", () => {
    expect(tile(glance(flat), "気圧", "空気")).not.toMatch(/1,?015\.2〜1,?015\.2/);
  });
});

// 状態の見せ方 S9（12/12 J1）：時間ごとの記録は読めたが値が無いとき、「値なし」ではなく無いわけ（正本 whyMissing の名前）を言う。
describe("ひと目の札：値が無いときは無いわけ（S9）", () => {
  const noPressure = (raw: string) => ({ state: "ready", rows: Array.from({ length: 24 }, (_, i) => ({ ...hour(i + 1, 0), pressure: null, raw: { pressure: raw } }) as unknown as WeatherRow) });
  // 空欄（判定できない）は、札では「記録から値を確かめられません」と言う（12/18 初見の予行：「判定できない」の 1 語は壊れて見えた）。
  it("元の表が × なら「欠測」、/// なら「観測値なし」、空欄なら「記録から値を確かめられません」（判定できない）", () => {
    const got = ["×", "///", ""].map((raw) => tile(glance(noPressure(raw)), "気圧", "空気").match(/欠測|観測値なし|記録から値を確かめられません|判定できない|値なし/)?.[0] ?? "なし");
    expect(got.join(" ")).toBe("欠測 観測値なし 記録から値を確かめられません");
  });
});

