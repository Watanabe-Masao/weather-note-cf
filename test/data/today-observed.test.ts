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
    expect(`${valueSource(r, "max")}｜${valueSource(r, "min")}`).toBe("気象庁 アメダスの観測（今日 13時までの観測。予報に届いたので観測を優先）｜気象庁 府県天気予報 12/12 5時発表・高知");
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
  // 12/16 実機（23:32、main 2fdbb62）：14 時の観測 17.0℃ と予報の最高 17 が同じなのに、夜も予報のまま「最高の見込み」と言っていた。
  // 境目（同じ値）は観測の側。同じ値・0.1 上・0.1 下の 3 つで、替わるか替わらないかを見る（値は 1 行の文字で比べる）。
  it("境目：観測が予報の最高と同じ値なら観測に替える（0.1 上も替える、0.1 下は替えない）", () => {
    const at = (t: number) => { const r = overlayObserved(fc, [obs(9, 8.1), obs(14, t)]); return `${r?.max}:${(r?.origin as Record<string, string> | undefined)?.max ?? "予報"}`; };
    expect(at(15)).toBe("15:observed");
    expect(at(15.1)).toBe("15.1:observed");
    expect(at(14.9)).toBe("15:予報");
  });
  it("境目：観測が予報の最低と同じ値なら観測に替える（0.1 下も替える、0.1 上は替えない）", () => {
    const at = (t: number) => { const r = overlayObserved(fc, [obs(6, t), obs(14, 12)]); return `${r?.min}:${(r?.origin as Record<string, string> | undefined)?.min ?? "予報"}`; };
    expect(at(5)).toBe("5:observed");
    expect(at(4.9)).toBe("4.9:observed");
    expect(at(5.1)).toBe("5:予報");
  });
  // 気象庁のその時点の最高・最低（12/26 高知の本当の値：正時 9.1℃・4.9℃、気象庁 9.7℃（0:30）・4.7℃（6:49））。
  const live = (o: object = {}) => row({ date: D, n: 14, type: "actual", provider: "JMA-amedas", temp: 6.7, observedAt: "14:20", soFar: { max: { v: 9.7, at: "00:30" }, min: { v: 4.7, at: "06:49" } }, ...o });
  const past = [obs(1, 9.1), obs(7, 4.9), obs(14, 7.1)];
  const low = { ...fc, max: 9, min: 5 };
  it("気象庁のその時点の最高・最低と、起きた時刻を使う。出典は観測の時刻まで", () => {
    const r = overlayObserved(low, past, live())!;
    expect(JSON.stringify(r.observed)).toBe('{"max":{"v":9.7,"n":1,"at":"0:30"},"min":{"v":4.7,"n":7,"at":"6:49"},"upTo":14,"upToAt":"14:20"}');
    expect(`${r.max} ${r.min}｜${valueSource(r, "max")}`).toBe("9.7 4.7｜気象庁 アメダスの観測（今日 14:20までの観測。予報に届いたので観測を優先）");
  });
  it("前の日の最新の値・片側だけ・正時の値の方が外側のときは、正時の値を使う", () => {
    const of = (l: ReturnType<typeof live> | null) => { const r = overlayObserved(low, past, l)!; return `${r.max} ${r.min}`; };
    expect(of(null)).toBe("9.1 4.9");
    expect(of(live({ date: "2026-12-11" }))).toBe("9.1 4.9");
    expect(of(live({ soFar: { max: { v: 9.7, at: "00:30" } } }))).toBe("9.7 4.9");
    expect(of(live({ soFar: { max: { v: 9.0, at: "00:30" }, min: { v: 5.0, at: "06:49" } } }))).toBe("9.1 4.9");
  });
  it("最低も同じ：観測が予報の最低より低ければ観測の値", () => {
    const r = overlayObserved(fc, [obs(6, 3.2), obs(9, 6.0)]);
    expect(`${r?.max} ${r?.min}`).toBe("15 3.2");
  });
});
