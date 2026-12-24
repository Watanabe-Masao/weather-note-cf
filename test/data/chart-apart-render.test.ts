// 日のグラフの読み取り（Chart → GraphReadout）：観測の方法が違う日どうし（高知の視程は 2020-02-03 に目視から自動へ）は、
// 差の 1 文も値の表の差も出さない（12/4 19:51 渡辺さん）。前は Chart.tsx に `comparable(` の文字があるかだけを見ていた
// （test/ui/chart-diff.test.ts、12/12 rd-1e で描いて確かめる形に置き換えた）。
import { say } from "../../shared/said";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { metricById } from "../../src/metrics";
import { fakeStore } from "../support/store";
import { hours, row } from "../support/weather";

vi.mock("react", async (orig) => {
  const r = await orig<typeof import("react")>();
  return { ...r, useSyncExternalStore: (sub: Parameters<typeof r.useSyncExternalStore>[0], get: () => unknown) => r.useSyncExternalStore(sub, get, get) };
});
const { Chart } = await import("../../src/ui/Chart");

/** 対象日 t（最小視程 12 km）と比較日 p（最小視程 8 km）を描き、差の 1 文と表の「最小」の行を返す。 */
const render = (t: string, p: string) => {
  const day = (d: string) => row({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", max: 12, min: 5 });
  const hs = (d: string, low: number) => hours(d, { type: "actual", provider: "JMA" }, (n) => ({ visibility: n === 12 ? low : 20 }));
  const store = fakeStore({ days: { [t]: day(t), [p]: day(p) }, hours: { [t]: hs(t, 12), [p]: hs(p, 8) }, other: "ready", kind: "fixed", fetchedAt: Date.parse("2026-12-01T00:00:00Z") });
  const html = renderToStaticMarkup(createElement(Chart, { store, station: "47893", target: t, partner: (d: string) => (d === t ? p : null), metric: metricById("visibility")!, nounOf: () => say`比較日`, roleOf: () => "対象日" }));
  const lead = html.match(/class="ro-lead"[^>]*>(.*?)<\//)?.[1] ?? "";
  const cells = [...html.matchAll(/<span class="ro-label"[^>]*>(.*?)<\/span>(.*?)(?=<span class="ro-label"|<\/div>)/g)].map((m) => [m[1].replace(/<[^>]+>/g, ""), m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()]);
  return `${lead}｜${cells.find(([l]) => l.startsWith("最小"))?.[1] ?? "（最小の行が無い）"}`;
};

describe("日のグラフの読み取り：観測の方法が違う日どうし（視程）", () => {
  it("自動の日（2021-01-10）と目視の日（2019-01-10）：値は出し、1 文も表の差も比べない", () => {
    expect(render("2021-01-10", "2019-01-10")).toBe("最小視程は、観測の方法が違う日どうしなので比べません｜12.0 8.0 比べられない");
  });
  it("自動になってからどうし（2022-01-10 と 2021-01-10）：今までどおり差を出す", () => {
    expect(render("2022-01-10", "2021-01-10")).toBe("最小視程は比較日より 4.0km 長い｜12.0 8.0 +4.0");
  });
});
