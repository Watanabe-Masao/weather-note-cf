// 視程の日の値（src/chartMetrics.ts）：最小・最大と中央値（平均ではない、2026-11-22）。
import { describe, expect, it } from "vitest";
import { hourlyMedian } from "../src/chartMetrics";
import { METRICS } from "../src/metrics";

const day = (vs: number[]) => vs.map((v, i) => ({ date: "2026-11-15", n: i + 1, type: "actual" as const, provider: "JMA", raw: {}, quality: {}, visibility: v }));

describe("視程の中央値", () => {
  it("is the day's usual view, not pulled down by a few hazy hours", () => {
    // 20 時間は上限の 20、4 時間だけ 6〜10 km：平均は 18.8 だが、中央値は 20。
    const h = day([...Array(20).fill(20), 6, 7, 8, 10]);
    expect(hourlyMedian(h, "visibility")).toBe(20);
    expect(hourlyMedian(day([...Array(12).fill(20), ...Array(12).fill(8)]), "visibility")).toBe(14);
  });
  it("needs most of the day", () => {
    expect(hourlyMedian(day(Array(10).fill(20)), "visibility")).toBeNull();
  });
});

// 12/13 試験の在り方の外の審査 T1-03（P1）：視程の幅の上の端（最大）を最小に呼び間違えても、どの試験も落ちなかった。
// 系列ごとの答えを固定する（24 時間のうち 1 回だけ 4 km、ほかは 18 km：最小 4・最大 18・中央値 18）。

describe("視程の系列（最小・最大・中央値）は、それぞれの計算を呼ぶ", () => {
  it("最小 4・最大 18・中央値 18", () => {
    const h = day([4, ...Array(23).fill(18)]);
    const m = METRICS.find((x) => x.id === "visibility")!;
    // 並びは系列の順（最小・最大・中央値）。短い 1 行にして、落ちたとき受け取った側が切られないようにする。
    expect(m.series.map((s) => s.key).join(",")).toBe("visibilityMin,visibilityMax,visibilityMedian");
    expect(m.series.map((s) => s.value(null, h, undefined as never, null)).join("/")).toBe("4/18/18");
  });
});
