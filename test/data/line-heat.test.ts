// 並べるの「時刻ごと」の図の段と時刻（src/lineHeat.ts）。
// 見つけたい故障：0 と「少しある」が同じ色になる・いちばん大きい値が段の外へ出る・値の無いますが 0 に見える・夜だけの行が並ぶ・光のある時刻の行が落ちる・どの列も同じ年の字になる・測り方の違う年を断りなしに並べる。
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { metricById } from "../../src/metrics";
import { LineHeat } from "../../src/ui/chart/LineHeat";
import { HeatBars } from "../../src/ui/figures/heat";
import { heatColumns, heatHours, heatLevel, heatScale } from "../../src/lineHeat";

describe("色の段", () => {
  it("0 からの量：0 は地の色、少しでもあれば 1、いちばん多い値は 5", () => {
    const s = heatScale([0, 0.5, null, 10], true);
    expect([0, 0.5, 2, 9.9, 10].map((v) => heatLevel(v, s))).toEqual([0, 1, 2, 5, 5]);
  });
  it("気温：いちばん低い値が 1、0℃ も氷点下も段に入る", () => {
    const s = heatScale([-5, 0, 5], false);
    expect([-5, 0, 5].map((v) => heatLevel(v, s))).toEqual([1, 3, 5]);
  });
  it("上限の決まった量は、並べた中の最大でなく上限まで", () => expect(heatLevel(0.5, heatScale([0, 0.5], true, 1))).toBe(3));
  it("全部同じ値でも段が壊れない、値が無ければ目盛りも無い", () => {
    expect(heatLevel(7, heatScale([7, 7], false))).toBe(1);
    expect(heatLevel(0, heatScale([0, 0], true))).toBe(0);
    expect(heatScale([null], true)).toBeNull();
  });
});

describe("出す時刻", () => {
  const day = (on: Record<number, number>) => Array.from({ length: 24 }, (_, i) => on[i + 1] ?? null);
  it("日の光の項目は、どれかの日に光のある最初から最後まで。間の 0 の時刻は残す", () => {
    expect(heatHours([day({ 8: 0.1, 9: 0, 11: 1 }), null, day({ 7: 0, 12: 2 })], true)).toEqual([8, 9, 10, 11, 12]);
  });
  it("ほかの項目は 24 時間", () => expect(heatHours([day({ 8: 1 })], false)).toHaveLength(24));
});

describe("列の字", () => {
  const s = (date: string) => ({ date, year: +date.slice(0, 4) });
  it("年をまたぐ毎日・毎週の並びは月日（どの列も同じ年にしない）", () => expect(heatColumns([s("2026-12-31"), s("2027-01-01")], false)).toEqual(["12/31", "1/1"]));
  it("毎年の並びは年。2/29 の無い年も年を出す", () => {
    expect(heatColumns([s("2025-01-02"), s("2027-01-01")], true)).toEqual(["’25", "’27"]);
    expect(heatColumns([{ date: null, year: 2023 }, s("2024-02-29")], true)).toEqual(["’23", "’24"]);
  });
});

describe("図の下の断り（src/ui/chart/LineHeat.tsx）", () => {
  const draw = (id: "wind" | "temp", dates: string[], target: string) =>
    renderToStaticMarkup(createElement(LineHeat, { store: null, station: "47893", target, metric: metricById(id), line: { lineup: { slots: dates.map((date) => ({ id: date, date, year: +date.slice(0, 4) })) }, state: { mode: "sameDate" } } as never,
      chosen: target, hour: null, main: [], onChoose: () => {}, readout: () => null }));
  it("測り方の変わり目（2023-03、風）をまたぐと、濃さを比べられないと言う。気温では言わない", () => {
    const years = ["2022-12-31", "2026-12-31"];
    expect(draw("wind", years, "2026-12-31")).toContain("濃さを比べられません");
    expect(draw("temp", years, "2026-12-31")).not.toContain("濃さを比べられません");
  });
  it("対象日が並びに無いときは、枠の説明をしない", () => {
    expect(draw("temp", ["2025-12-31", "2026-12-31"], "2026-12-31")).toContain("枠は");
    expect(draw("temp", ["2025-12-31", "2026-12-31"], "2026-12-29")).not.toContain("枠は");
  });
});

describe("上の棒（src/ui/figures/heat.tsx の HeatBars）", () => {
  const ys = (his: number[]) => [...renderToStaticMarkup(createElement(HeatBars, { bars: his.map((hi) => ({ hi, lo: null, soft: false })), height: 56, color: "red", onCol: () => {}, label: "降水量" })).matchAll(/data-bar="[^"]*" x="[^"]*" y="([\d.]+)"/g)].map((m) => +m[1]!);
  it("全部が 0 の並びでも、0 は段の下の端（いちばん多い日のように上に付けない）", () => {
    expect(ys([0, 0])).toHaveLength(2);
    expect(Math.min(...ys([0, 0]))).toBeGreaterThan(50);
    expect(ys([0, 5])[0]).toBe(ys([0, 0])[0]);
  });
});
