// 意味の鍵の審査 MK-06（12/14）：今日の行は予報でも、観測に替えた最高・最低は観測。「予報」の印・「見込み」を付けない。
// 替えていない項目（予報のままの最低、雨）は予報のまま。期待値は固定の答え。
import { describe, expect, it } from "vitest";
import { dayValueClaim } from "../../shared/claims/day";
import { overlayObserved } from "../../src/data/observed";
import { row } from "../support/weather";

const D = "2026-12-12";
const fc = row({ date: D, n: 12, type: "forecast", provider: "Open-Meteo", max: 15, min: 5, rain: 1 });
const obs = (n: number, temp: number) => row({ date: D, n, type: "actual", provider: "JMA-amedas", temp });
const tag = (r: ReturnType<typeof row>, k: "max" | "min" | "rain") => {
  const c = dayValueClaim(r, "高知", k);
  return `${k}=${c.value.v}${c.marks.forecast ? "・予報" : ""}・${c.guarantee}`;
};

describe("観測に替えた項目は観測の主張（MK-06）", () => {
  it("最高だけ観測に替えた今日：最高は観測、最低と雨は予報", () => {
    const r = overlayObserved(fc, [obs(9, 8.1), obs(13, 16.4)])!;
    expect(["max", "min", "rain"].map((k) => tag(r, k as "max")).join(" ")).toBe("max=16.4・observed min=5・予報・forecast rain=1・予報・forecast");
  });
  it("最低だけ観測に替えた今日：最低は観測、最高は予報", () => {
    const r = overlayObserved(fc, [obs(6, 3.2)])!;
    expect(`${tag(r, "max")} ${tag(r, "min")}`).toBe("max=15・予報・forecast min=3.2・observed");
  });
  it("替えていない今日：どれも予報", () => {
    const r = overlayObserved(fc, [obs(13, 14.9)])!;
    expect(`${tag(r, "max")} ${tag(r, "min")}`).toBe("max=15・予報・forecast min=5・予報・forecast");
  });
  it("出どころの文も観測（ⓘ の出典と同じ向き）", () => {
    const r = overlayObserved(fc, [obs(13, 16.4)])!;
    expect(dayValueClaim(r, "高知", "max").source).toContain("今日ここまでの観測");
  });
});
