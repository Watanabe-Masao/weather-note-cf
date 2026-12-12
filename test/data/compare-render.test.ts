// 比べの使う所を描いて確かめる（比べの台帳の穴「使う所が正しい行を渡すか」）。期待値は固定の答え。
// 対象 11/6（最高 23.4 が資料不足）と比較 11/5（最高 20.1）。最低は両方ふつう（8.2 と 9.5）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { row } from "../support/weather";

// server の描画では外の店の購読（useSyncExternalStore）に server 用の値が要るので、今の値をそのまま渡す。
vi.mock("react", async (orig) => {
  const r = await orig<typeof import("react")>();
  return { ...r, useSyncExternalStore: (sub: Parameters<typeof r.useSyncExternalStore>[0], get: () => unknown) => r.useSyncExternalStore(sub, get, get) };
});
vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: false }), useAirDays: () => new Map() }));
const { CompareSummary } = await import("../../src/ui/CompareSummary");

const T = "2026-11-06";
const O = "2026-11-05";
const rows: Record<string, WeatherRow> = {
  [T]: row({ date: T, n: 6, type: "actual", provider: "JMA", max: 23.4, min: 8.2, quality: { max: "insufficient" } }),
  [O]: row({ date: O, n: 5, type: "actual", provider: "JMA", max: 20.1, min: 9.5 }),
};
const store = {
  getDay: (_s: string, d: string) => (rows[d] ? { state: "ready", row: rows[d] } : { state: "empty" }),
  getHours: () => ({ state: "empty" }),
  hoursComing: () => false,
  wantHours: () => {},
  wantDay: () => {},
  subscribe: () => () => {},
} as unknown as Parameters<typeof CompareSummary>[0]["store"];

/** まとめの行ごとに「項目｜対象の値｜差｜相手の値」（描いた HTML から読む） */
const rowsOf = (): Record<string, string> => {
  const html = renderToStaticMarkup(createElement(CompareSummary, { store, station: "47893", target: T, other: O, today: "2026-11-10", all: true }));
  const out: Record<string, string> = {};
  for (const m of html.matchAll(/<div class="cs-row[^"]*">(.*?)<\/div>/g)) {
    const strip = (x = "") => x.replace(/<[^>]+>/g, "").trim();
    const a = strip(m[1].match(/cs-a[^>]*>(.*?)<\/span><\/span>/)?.[1]);
    const label = strip(m[1].match(/cs-label">([^<]*)/)?.[1]);
    const diff = strip(m[1].match(/cs-diff">(.*?)<\/span>/)?.[1]);
    const b = strip(m[1].match(/cs-b[^>]*>(.*?)<\/span><\/span>/)?.[1]);
    out[label] = `${a}｜${diff}｜${b}`;
  }
  return out;
};

describe("比べのまとめを描く：資料不足と、対象・相手の順", () => {
  it("最高：対象の 23.4 に「]」、相手の 20.1 はそのまま、差は出さない", () => {
    expect(rowsOf()["最高"]).toBe("23.4]｜｜20.1");
  });
  it("最低：対象 8.2・相手 9.5 の順で、差は −1.3", () => {
    expect(rowsOf()["最低"]).toBe("8.2｜−1.3｜9.5");
  });
});
