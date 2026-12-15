// 1 日の所 D3（11/24 渡辺さん「観測を優先します」）：今日の最高・最低は、ここまでの観測が予報を超えたら観測の値にする。
// 混ぜない・平均しない。替えた項目は出どころ（origin・observed）に残し、気象庁の出どころから外す。予報の時間の行は観測に数えない。
// 期待値は固定の答え。
import { describe, expect, it } from "vitest";
import { overlayObserved } from "../../src/data/observed";
import { valueSource } from "../../src/sourceTag";
import { row } from "../support/weather";

const D = "2026-12-12";
const fc = row({ date: D, n: 12, type: "forecast", provider: "Open-Meteo", max: 15, min: 5, jmaSources: { max: { kind: "VPFD51", issuedAt: "2026-12-12T05:00:00+09:00", placeName: "高知" }, min: { kind: "VPFD51", issuedAt: "2026-12-12T05:00:00+09:00", placeName: "高知" } } });
const obs = (n: number, temp: number) => row({ date: D, n, type: "actual", provider: "JMA-amedas", temp });
const fcHour = (n: number, temp: number) => row({ date: D, n, type: "forecast", provider: "Open-Meteo", temp });

describe("今日の最高・最低を観測で替える（D3）", () => {
  it("観測が予報の最高を超えたら観測の値と時刻。最低は予報のまま（超えていない）", () => {
    const r = overlayObserved(fc, [obs(9, 8.1), obs(13, 16.4), obs(14, 15.9)]);
    expect(`${r?.max} ${r?.min} ${JSON.stringify(r?.observed)} ${(r?.origin as Record<string, string>).max}`).toBe('16.4 5 {"max":{"v":16.4,"n":13},"upTo":14} observed'); // 極値は 13 時、観測は 14 時まで（12/15 K2-04）
  });
  it("替えた最高は気象庁の出どころから外し、最低は残す（ⓘ の出典で、最高は観測と分かる）", () => {
    const r = overlayObserved(fc, [obs(13, 16.4)])!;
    expect(Object.keys((r.jmaSources as object) ?? {}).join(",")).toBe("min");
    expect(`${valueSource(r, "max")}｜${valueSource(r, "min")}`).toBe("気象庁 アメダスの観測（今日 13時までの観測。予報を超えたので観測を優先）｜気象庁 府県天気予報 12/12 5時発表・高知");
  });
  it("観測が予報の中なら替えない（同じ行のまま）。平均や混ぜた値にしない", () => {
    expect(overlayObserved(fc, [obs(9, 8.1), obs(13, 14.9)])).toBe(fc);
  });
  it("予報の時間の行（このあとの予報の気温）は観測に数えない", () => {
    // 値は 1 行の文字で比べる（オブジェクトのままだと、落ちたとき受け取った側が途中で切られる。12/13 再審査 B-R2-06 の D3-a）。
    const r = overlayObserved(fc, [obs(9, 8.1), fcHour(15, 18.0), fcHour(6, 2.0)]);
    expect(`${r?.max} ${r?.min}`).toBe("15 5");
    expect(r).toBe(fc);
  });
  it("最低も同じ：観測が予報の最低より低ければ観測の値", () => {
    const r = overlayObserved(fc, [obs(6, 3.2), obs(9, 6.0)]);
    expect(`${r?.max} ${r?.min}`).toBe("15 3.2");
  });
});
