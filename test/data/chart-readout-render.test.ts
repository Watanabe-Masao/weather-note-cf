// グラフの読み取り（Chart → GraphReadout）を描いて、差の 1 文と値の表が同じ資料不足の判定を使うかを確かめる（12/12 渡辺さん）。
// 3 通り：対象日だけ資料不足／比較日だけ資料不足／両日ふつう。期待値は固定の答え（最高 12.3 と 10.0）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { metricById } from "../../src/metrics";
import { row } from "../support/weather";

vi.mock("react", async (orig) => {
  const r = await orig<typeof import("react")>();
  return { ...r, useSyncExternalStore: (sub: Parameters<typeof r.useSyncExternalStore>[0], get: () => unknown) => r.useSyncExternalStore(sub, get, get) };
});
const { Chart } = await import("../../src/ui/Chart");

const T = "2026-11-10";
const P = "2025-11-10";
const day = (date: string, max: number, ins: boolean): WeatherRow =>
  row({ date, n: 10, type: "actual", provider: "JMA", max, min: 5, temp: 8, rain: 0, sun: 5, humidity: 60, wind: 2, ...(ins ? { quality: { max: "insufficient" as const } } : {}) });

const render = (insT: boolean, insP: boolean) => {
  const rows: Record<string, WeatherRow> = { [T]: day(T, 12.3, insT), [P]: day(P, 10.0, insP) };
  const store = {
    getDay: (_s: string, d: string) => (rows[d] ? { state: "ready", row: rows[d], kind: "fixed" } : { state: "ready", row: null }),
    getHours: () => ({ state: "empty", rows: [] }),
    hoursComing: () => false,
    wantHours: () => {},
    wantDay: () => {},
    subscribe: () => () => {},
  } as unknown as Parameters<typeof Chart>[0]["store"];
  const html = renderToStaticMarkup(createElement(Chart, { store, station: "47893", target: T, partner: (d: string) => (d === T ? P : null), metric: metricById("temp")!, nounOf: () => "前年", roleOf: () => "対象日" }));
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const lead = html.match(/class="ro-lead"[^>]*>(.*?)<\//)?.[1] ?? "";
  // 値の表の最高の行：ラベルの次の 3 つ（対象・比較・差）
  const cells = [...html.matchAll(/<span class="ro-label"[^>]*>(.*?)<\/span>(.*?)(?=<span class="ro-label"|<\/div>)/g)].map((m) => [m[1].replace(/<[^>]+>/g, ""), m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()]);
  // 外れたとき知らせに値がそのまま出るよう、文字にして比べる（docs/test-quality.md 7 章：長いものは切られない形で）。
  return `${lead}｜${cells.find(([l]) => l.startsWith("最高"))?.[1] ?? `（最高の行が無い：${text.slice(0, 200)}）`}`;
};

describe("グラフの読み取り：差の 1 文と値の表で同じ資料不足の判定", () => {
  it("対象日だけ資料不足：値は「12.3]」、差は「—」、文は資料不足と言う", () => {
    expect(render(true, false)).toBe("最高は資料不足の値があるため、差は出せません｜12.3] 10.0 —");
  });
  it("比較日だけ資料不足：値は「10.0]」、差は「—」、文は資料不足と言う", () => {
    expect(render(false, true)).toBe("最高は資料不足の値があるため、差は出せません｜12.3 10.0] —");
  });
  it("両日ふつう：差は +2.3、文は「前年より 2.3℃ 高い」", () => {
    expect(render(false, false)).toBe("最高は前年より 2.3℃ 高い｜12.3 10.0 +2.3");
  });
});
