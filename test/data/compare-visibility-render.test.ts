// 比べのまとめの視程最小の行を描いて確かめる（上限の「20以上」と、観測の方法が違う日どうしの「比べられない」）。
// 前は CompareSummary.tsx に `summaryCells(` の文字があるかだけを見ていた（test/ui/summary-visibility.test.ts、12/12 rd-1e で置き換えた）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { fakeStore } from "../support/store";
import { hours, row } from "../support/weather";

vi.mock("react", async (orig) => {
  const r = await orig<typeof import("react")>();
  return { ...r, useSyncExternalStore: (sub: Parameters<typeof r.useSyncExternalStore>[0], get: () => unknown) => r.useSyncExternalStore(sub, get, get) };
});
vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: false }), useAirDays: () => new Map() }));
const { CompareSummary } = await import("../../src/ui/CompareSummary");

/** 対象 t（視程 1 日中 20、つまり上限）と相手 o（12 時だけ low）を描き、「視程」で始まる行の「対象｜差｜相手」を返す。 */
const visRow = (t: string, o: string, low: number) => {
  const day = (d: string) => row({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", max: 12, min: 5 });
  const hs = (d: string, v: (n: number) => number) => hours(d, { type: "actual", provider: "JMA" }, (n) => ({ visibility: v(n) }));
  const store = fakeStore({ days: { [t]: day(t), [o]: day(o) }, hours: { [t]: hs(t, () => 20), [o]: hs(o, (n) => (n === 12 ? low : 20)) }, other: "ready", kind: "fixed", fetchedAt: Date.parse("2026-12-01T00:00:00Z") });
  const html = renderToStaticMarkup(createElement(CompareSummary, { store, station: "47893", target: t, other: o, today: "2026-12-12", all: true }));
  const strip = (x = "") => x.replace(/<[^>]+>/g, "").trim();
  for (const m of html.matchAll(/<div class="cs-row[^"]*">(.*?)<\/div>/g)) {
    const label = strip(m[1].match(/cs-label">([^<]*)/)?.[1]);
    if (!label.startsWith("視程")) continue;
    return `${label}｜${strip(m[1].match(/cs-val cs-a[^>]*>(.*?)<\/span><\/span>/)?.[1])}｜${strip(m[1].match(/cs-diff">(.*?)<\/span>/)?.[1])}｜${strip(m[1].match(/cs-val cs-b[^>]*>(.*?)<\/span><\/span>/)?.[1])}`;
  }
  return `（視程の行が無い：${strip(html).slice(0, 200)}）`;
};

describe("比べのまとめ：視程最小の行", () => {
  it("上限（20以上）と 12.04：差は下の端どうしを切り捨てて「+7.9以上」", () => {
    expect(visRow("2022-01-10", "2021-01-10", 12.04)).toBe("視程最小｜20以上｜+7.9以上｜12.0");
  });
  it("自動の日と目視の日：値は出し、差は「比べられない」", () => {
    expect(visRow("2021-01-10", "2019-01-10", 12)).toBe("視程最小｜20以上｜比べられない｜12.0");
  });
});
