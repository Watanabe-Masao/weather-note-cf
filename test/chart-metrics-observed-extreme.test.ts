// 1時間ごとの値から作る日の最高・最低・中央値（src/chartMetrics.ts）：実績の日は観測の時間だけで出す。
// 予報の時間（type: "forecast"）と、観測の行に予報から借りた値（origin[key] === "forecast"）は入れない（12/4 監査、優先度 B）。
import { describe, expect, it } from "vitest";
import { hourlyExtreme, hourlyMedian } from "../src/chartMetrics";

const hour = (n: number, pressure: number, type: "actual" | "forecast" = "actual", origin?: Record<string, string>) => ({
  date: "2026-11-15",
  n,
  type,
  provider: "JMA",
  raw: {},
  quality: {},
  pressure,
  ...(origin ? { origin } : {}),
});
const observed = (count: number, value: (i: number) => number) => Array.from({ length: count }, (_, i) => hour(i + 1, value(i)));

describe("観測の日の最高・最低は観測の時間だけ", () => {
  it("20 時間の観測（1012）と 4 時間の予報（995）：最低は観測の 1012", () => {
    const h = [...observed(20, () => 1012), ...[21, 22, 23, 24].map((n) => hour(n, 995, "forecast"))];
    expect(hourlyExtreme(h, "pressure", "min")).toBe(1012);
    expect(hourlyExtreme(h, "pressure", "max")).toBe(1012);
  });
  it("観測の行に予報から借りた値は入れない", () => {
    const h = [...observed(23, () => 1012), hour(24, 995, "actual", { pressure: "forecast" })];
    expect(hourlyExtreme(h, "pressure", "min")).toBe(1012);
    // 別の項目を借りた行の気圧は観測なので入れる。
    const h2 = [...observed(23, () => 1012), hour(24, 1001, "actual", { visibility: "forecast" })];
    expect(hourlyExtreme(h2, "pressure", "min")).toBe(1001);
  });
  it("観測の時間が足りなければ出さない（予報の時間・借りた値で数を埋めない）", () => {
    const h = [...observed(10, () => 1012), ...Array.from({ length: 14 }, (_, i) => hour(i + 11, 995, "forecast"))];
    expect(hourlyExtreme(h, "pressure", "min")).toBeNull();
    expect(hourlyMedian(h, "pressure")).toBeNull();
    const lent = [...observed(10, () => 1012), ...Array.from({ length: 14 }, (_, i) => hour(i + 11, 995, "actual", { pressure: "forecast" }))];
    expect(hourlyExtreme(lent, "pressure", "min")).toBeNull();
    expect(hourlyMedian(lent, "pressure")).toBeNull();
  });
  it("すべて予報の日は、これまでどおり予報の値で出す", () => {
    const h = Array.from({ length: 24 }, (_, i) => hour(i + 1, 1000 + i, "forecast"));
    expect(hourlyExtreme(h, "pressure", "min")).toBe(1000);
    expect(hourlyExtreme(h, "pressure", "max")).toBe(1023);
    expect(hourlyMedian(h, "pressure")).toBe(1011.5);
  });
  it("中央値も観測の時間だけ", () => {
    // 観測 1000〜1019 の中央値は 1009.5。900 の 4 時間を混ぜると 1007.5 にずれる。
    const h = [...observed(20, (i) => 1000 + i), ...[21, 22, 23, 24].map((n) => hour(n, 900, "forecast"))];
    expect(hourlyMedian(h, "pressure")).toBe(1009.5);
    const lent = [...observed(20, (i) => 1000 + i), ...[21, 22, 23, 24].map((n) => hour(n, 900, "actual", { pressure: "forecast" }))];
    expect(hourlyMedian(lent, "pressure")).toBe(1009.5);
  });
});
