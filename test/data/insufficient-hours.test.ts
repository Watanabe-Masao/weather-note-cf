// 資料不足（「]」）の時間の値を、時間から作る集計に入れない（DS-10、外部レビュー第8回 R8-05）。
// 日の気圧・視程の最高・最低・中央値（hourValues）と、手前の平均（hourSeries → meanByHour）。値を外しても、要る時間数・日数
// （母数）は変えない。表や時間ごとのグラフに値を出すことは今までどおり（点の値は消さない）。
import { describe, expect, it } from "vitest";
import { extremeNote, hourlyExtreme, hourlyMedian } from "../../src/chartMetrics";
import { hourSeries } from "../../src/dayDetail";
import { meanByHour } from "../../src/hourAverage";
import { DEFAULT_FEEL } from "../../shared/feel";
import type { WeatherRow } from "../../shared/types";

const DATE = "2026-11-15";
const hour = (n: number, pressure: number, q: "normal" | "insufficient" = "normal"): WeatherRow => ({ date: DATE, n, type: "actual", provider: "JMA", raw: { pressure: q === "insufficient" ? `${pressure}]` : String(pressure) }, quality: { pressure: q }, pressure });

describe("日の気圧の最高・最低・中央値に資料不足の時間を入れない（R8-05）", () => {
  it("24 時間すべてが資料不足：出さない（前は 1000 を出していた）", () => {
    const h = Array.from({ length: 24 }, (_, i) => hour(i + 1, 1000, "insufficient"));
    expect(hourlyExtreme(h, "pressure", "min")).toBeNull();
    expect(hourlyMedian(h, "pressure")).toBeNull();
  });

  it("正常 19 時間＋資料不足 1 時間：要る 20 時間に届かないので出さない（値を外しても母数に数えない）", () => {
    const h = [...Array.from({ length: 19 }, (_, i) => hour(i + 1, 1010)), hour(20, 990, "insufficient")];
    expect(hourlyExtreme(h, "pressure", "min")).toBeNull();
  });

  it("正常 20 時間＋資料不足 4 時間（低い値）：最低は正常の時間から、添え書きは 20 時間の「観測できた範囲」", () => {
    const h = [...Array.from({ length: 20 }, (_, i) => hour(i + 1, 1010)), ...[21, 22, 23, 24].map((n) => hour(n, 980, "insufficient"))];
    expect(hourlyExtreme(h, "pressure", "min")).toBe(1010);
    expect(hourlyMedian(h, "pressure")).toBe(1010);
    expect(extremeNote(h, "pressure", DATE, "2026-12-04")).toEqual({ kind: "partial", hours: 20, text: "観測できた範囲" });
  });
});

describe("手前の平均に資料不足の値を入れない（R8-05）", () => {
  const row = (over: Partial<WeatherRow>): WeatherRow => ({ date: "2026-11-09", n: 12, type: "actual", provider: "JMA", raw: {}, quality: { temp: "normal" }, temp: 10, ...over });
  const series = (over: Partial<WeatherRow>) => hourSeries([row(over)], "temp", DEFAULT_FEEL, "47893");

  it("点には資料不足の印が付き、値そのものは残る（グラフ・表は今までどおり）", () => {
    const p = series({ temp: 30, quality: { temp: "insufficient" } })[11];
    expect(p.v).toBe(30);
    expect(p.insufficient).toBe(true);
  });

  it("正常 1 日＋資料不足 1 日：資料不足を外すので 1 日分しか無く、要る 2 日に届かない", () => {
    const m = meanByHour([series({ temp: 10 }), series({ temp: 30, quality: { temp: "insufficient" } })], 2, "temp");
    expect(m[11].v).toBeNull();
  });

  it("正常 2 日：今までどおり平均（準正常「)」も数える）", () => {
    const m = meanByHour([series({ temp: 10 }), series({ temp: 20, quality: { temp: "partial" } })], 2, "temp");
    expect([m[11].v, m[11].n]).toEqual([15, 2]);
  });
});
