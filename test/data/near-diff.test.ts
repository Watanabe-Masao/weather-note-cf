// 周りの地点と上空の、前の日との差（shared/claims/prevHours.ts の hourStepOf、upperDiff.ts、shared/vapor.ts、12/28）。値は作り物で、期待の数は手で数えた。
import { describe, expect, it } from "vitest";
import { neighborDiffOf, upperChangeOf } from "../../scripts/lookback-around-facts";
import { hourStepOf } from "../../shared/claims/prevHours";
import { upperDiffOf } from "../../shared/claims/upperDiff";
import type { WeatherRow } from "../../shared/types";
import { dewPointOf, vaporPressureOf } from "../../shared/vapor";

const DATE = "2026-12-09";
const PREV = "2026-12-08";
const row = (date: string, n: number, v: Partial<WeatherRow>): WeatherRow => ({ n, date, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, dew: 5, direction: "北", ...v }) as unknown as WeatherRow;
/** 2 日とも 10℃・露点 5℃・北の風。over の鍵は「日/時」。 */
const two = (over: Record<string, Partial<WeatherRow>> = {}) => [PREV, DATE].flatMap((d) => Array.from({ length: 24 }, (_, i) => row(d, i + 1, over[`${d === PREV ? "前" : "日"}/${i + 1}`] ?? {})));
const step = (over: Record<string, Partial<WeatherRow>>) => hourStepOf({ station: "x", date: DATE, item: "temp", rows: two(over) });

describe("1 時間でいちばん大きい動き", () => {
  it("NR1 0 時から 1 時の動きは、前の日の 24 時から数える。風向は前後の 2 つ", () => {
    expect(step({ "前/24": { temp: 13.2, direction: "南" }, "日/5": { temp: 11.5 } })).toMatchObject({ fall: [{ at: 1, d: -3.2, wind: ["南", "北"] }], rise: [{ at: 5, d: 1.5, wind: ["北", "北"] }] });
  });
  it("NR2 欠けた時刻が 1 つでもあれば、いちばんを言わない", () => {
    expect(step({ "日/5": { temp: null }, "日/9": { temp: 15 } })).toEqual({ kind: "none", why: "gap" });
    expect(step({ "日/5": { quality: { temp: "insufficient" } as WeatherRow["quality"] } })).toEqual({ kind: "none", why: "gap" });
  });
  it("NR3 同じ大きさは全部出し、動かない日は空", () => {
    expect(step({ "日/5": { temp: 11 }, "日/9": { temp: 11 } })).toMatchObject({ fall: [{ at: 6 }, { at: 10 }], rise: [{ at: 5 }, { at: 9 }] });
    expect(step({})).toMatchObject({ fall: [], rise: [] });
  });
});

describe("水蒸気圧と露点の式", () => {
  it("NR4 高知の発表値との差が 0.1℃ まで（2026-12-26 の 6 時・12 時・18 時：気温・湿度・発表の露点。12 時は 0.1℃ ずれる）", () => {
    for (const [t, h, dew] of [[5.3, 58, -2.3], [8.6, 33, -6.8], [4, 49, -5.7]] as const) expect(Math.abs(Math.round(dewPointOf(t, h)! * 10) / 10 - dew)).toBeLessThan(0.11);
    expect(Math.round(dewPointOf(4, 49)! * 10) / 10).toBe(-5.7);
    expect(vaporPressureOf(8.6, 33)).toBeCloseTo(3.7, 1);
  });
  it("NR5 湿度 100% なら露点は気温と同じ。0% と 100% より上は計算しない", () => {
    expect(dewPointOf(12.3, 100)).toBeCloseTo(12.3, 6);
    expect(dewPointOf(12.3, 0)).toBeNull();
    expect(dewPointOf(12.3, 101)).toBeNull();
  });
});

describe("上空の差", () => {
  const at = (temp: number | null, humidity: number | null, hPa = 850) => ({ hPa, temp, humidity });
  it("NR6 前の回と前の日を取り違えず、この回から引く", () => {
    const c = upperDiffOf({ now: [at(-7.8, 76)], round: [at(1.3, 89)], day: [at(3.4, 100)] });
    expect(c).toMatchObject({ kind: "ok", levels: [{ hPa: 850, round: { temp: -9.1, humidity: -13 }, day: { temp: -11.2, humidity: -24 } }] });
  });
  it("NR7 無い面・取れなかった回・欠けた湿度は「分からない」（0 にしない）", () => {
    const c = upperDiffOf({ now: [at(1, 50), at(-3, null, 700)], round: null, day: [at(2, null)] });
    expect(c).toMatchObject({ levels: [{ round: { temp: null, humidity: null, dew: null }, day: { temp: -1, humidity: null, dew: null } }, { day: { temp: null } }] });
    expect(upperDiffOf({ now: [at(1, 50)], round: null, day: null })).toEqual({ kind: "none", why: "noValue" });
  });
});

describe("書く役が読む文", () => {
  it("NR8 周りの地点：欠けたら「いちばん」を言わず、天気の記録が無いことは書かない", () => {
    const x = { name: "後免", station: "0756", date: DATE };
    const full = neighborDiffOf({ ...x, rows: two({ "日/3": { temp: 7.5 }, "日/24": { temp: 12 } }) }).lines;
    expect(full[0]).toBe("気温は前の日の同じ時刻より低い1回・高い1回・同じ22回、差がいちばん大きいのは3時が2.5℃低い、24時が2.0℃高い");
    expect(full[2]).toBe("17時から24時の気温は、前の日が10.0℃から10.0℃で変わらない、この日が10.0℃から12.0℃で2.0℃上がった。間の夜は、1〜9時の毎正時でいちばん低いのが3時の7.5℃");
    const gap = neighborDiffOf({ ...x, rows: two({ "日/3": { temp: null } }) }).lines;
    expect(gap[0]).toContain("分からない1回。いちばん大きい差は言えない");
    expect(gap[2]).toContain("間の夜のいちばん低い値は、分からない");
    expect(full.join("")).not.toContain("記録なし");
  });
  it("NR9 上空：この回の露点と、2 つの差の並び", () => {
    const u = upperChangeOf({ name: "潮岬", hour: 9, now: [at850(-7.8, 76)], round: [at850(1.3, 89)], day: [at850(-7.8, null)] });
    expect(u.lines).toEqual(["850hPa 気温(℃) -9.1／同じ・湿度(%の差) -13／分からない・露点(℃、この回-11.3) -11.0／分からない"]);
  });
});
const at850 = (temp: number | null, humidity: number | null) => ({ hPa: 850, temp, humidity });
