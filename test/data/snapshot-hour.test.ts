// 肌感の記録の写し（snapshotOf）：10分の観測の時刻に、その時刻の時間の行が無いとき、別の時刻（前の時間）の値を付け替えない
// （12/4 12:21 潜在バグ監査 A2）。前は 12時の行の日射・湿度・風などを、13:10 の記録として保存していた。送った記録は書き換えない。
import { describe, expect, it } from "vitest";
import { snapshotOf } from "../../src/beta/reports";
import { DEFAULT_FEEL } from "../../shared/feel";
import type { WeatherRow } from "../../shared/types";

const D = "2026-11-11";
const hour = (n: number, over: Partial<WeatherRow> = {}): WeatherRow => ({ date: D, n, type: "actual", provider: "JMA-amedas", raw: {}, quality: {}, temp: 12, humidity: 70, wind: 3, solar: 500, sun: 1, from: "amedas", ...over });
const latest = (observedAt: string, over: Partial<WeatherRow> = {}, date = D) => ({ ...hour(0, { date }), n: 0, observedAt, temp: 14, humidity: undefined, wind: undefined, solar: undefined, sun: undefined, ...over }) as unknown as WeatherRow;
const live = (l: WeatherRow, at: string) => ({ latest: l, now: Date.parse(at), station: "47893" });

describe("記録の写しは、その時刻の値だけ（A2）", () => {
  it("13:10 の観測で 13時の行が無いとき、12時の日射・湿度・風を移さない", () => {
    const s = snapshotOf([hour(12)], 13, DEFAULT_FEEL, null, undefined, live(latest("13:10"), `${D}T13:12:00+09:00`))!;
    expect([s.hour, s.minute, s.temp]).toEqual([13, 10, 14]);
    expect(s.solar).toBeNull();
    expect(s.sunRad).toBeNull();
    expect(s.humidity).toBeNull();
    expect(s.wind).toBeNull();
  });

  it("10分の観測に湿度・風があれば、それを使う（その時刻の値）", () => {
    const s = snapshotOf([hour(12)], 13, DEFAULT_FEEL, null, undefined, live(latest("13:10", { humidity: 65, wind: 2 }), `${D}T13:12:00+09:00`))!;
    expect([s.temp, s.humidity, s.wind]).toEqual([14, 65, 2]);
    expect(s.solar).toBeNull();
  });

  it("13時の行があれば、今までどおりその行の値（気温は10分の観測）", () => {
    const s = snapshotOf([hour(12), hour(13, { solar: 300, humidity: 60, wind: 4 })], 13, DEFAULT_FEEL, null, undefined, live(latest("13:10"), `${D}T13:12:00+09:00`))!;
    expect([s.hour, s.temp, s.solar, s.humidity, s.wind]).toEqual([13, 14, 300, 60, 4]);
  });

  it("日をまたいだ 00:10（前の日の 24時）でも、23時の値を移さない", () => {
    const s = snapshotOf([hour(23)], 24, DEFAULT_FEEL, null, undefined, live(latest("00:10", {}, "2026-11-12"), "2026-11-12T00:12:00+09:00"))!;
    expect([s.date, s.hour, s.minute, s.temp]).toEqual([D, 24, 10, 14]);
    expect([s.solar, s.humidity, s.wind]).toEqual([null, null, null]);
  });
});
