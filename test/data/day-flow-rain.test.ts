// 1 日の流れの雨の棒（12/25 渡辺さん）：5mm を超える時間がある日は、いちばん多い時間を上の端にして、量の差をそのまま高さで見せる。
// 5mm までの日は上の端を 5mm のままにし、弱い雨の棒を大きく見せない。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { DayFlow } from "../../src/ui/day/DayFlow";
import { fakeStore } from "../support/store";

const D = "2026-12-25";
const hour = (n: number, rain: number | null): WeatherRow => ({ date: D, n, type: "actual", provider: "JMA-amedas", raw: {}, quality: {}, temp: 10 + (n % 5), rain });
/** 雨の棒の高さ（左から）。 */
const bars = (rain: (number | null)[]) => {
  const rows = Array.from({ length: 24 }, (_, i) => hour(i + 1, rain[i] === undefined ? 0 : rain[i]));
  const store = fakeStore({ days: { [D]: null }, other: "ready", kind: "fixed", fetchedAt: null, hours: { [D]: rows } });
  const html = renderToStaticMarkup(createElement(DayFlow, { store, station: "47893", date: D, today: "2026-12-26" }));
  return [...html.matchAll(/<rect data-rain="true"[^>]*? height="([\d.]+)"/g)].map((m) => Number(m[1]));
};

describe("1 日の流れの雨の棒の高さ", () => {
  it("5mm を超える時間がある日は、高さの比が量の比と同じ（12/25 朝の実機の値）", () => {
    const mm = [5, 6.5, 5.5, 8.3];
    const h = bars(mm);
    expect(h).toHaveLength(4);
    h.forEach((x, i) => expect(x / h[3]).toBeCloseTo(mm[i] / 8.3, 6));
  });
  it("いちばん多い時間の棒は上の端まで。5mm の日と 20mm の日で同じ高さ", () => {
    expect(bars([1, 20])[1]).toBeCloseTo(bars([1, 5])[1], 6);
  });
  it("5mm までの日は、上の端が 5mm のまま（1mm の棒は 5mm の棒の 5 分の 1）", () => {
    expect(bars([1])[0]).toBeCloseTo(bars([5])[0] / 5, 6);
    expect(bars([1, 4])[0]).toBeCloseTo(bars([1])[0], 6);
  });
  it("値の無い時間と 0mm は棒を描かない", () => {
    expect(bars([null, 0, 8])).toHaveLength(1);
  });
});
