// 晴れが続く中で昼の風が北寄りに変わった日（shared/claims/northDry.ts、12/27）。期待の数は手で数えた。
// ふだんは 2 日とも、日照 8〜15 時に 1 時間ずつ（8 時間）・雨 0・南の風 2m/s・露点 5℃。書いた時刻だけ別の値。
import { describe, expect, it } from "vitest";
import { northDryOf } from "../../shared/claims/northDry";
import type { WeatherRow } from "../../shared/types";

const A = "2026-03-27";
const B = "2026-03-28";
type Over = Partial<Record<"sun" | "rain" | "wind" | "direction" | "dew", Record<number, unknown>>>;
const day = (date: string, over: Over = {}): WeatherRow[] =>
  Array.from({ length: 24 }, (_, i) => {
    const n = i + 1;
    const v: Record<string, unknown> = { sun: n >= 6 && n <= 19 ? (n >= 8 && n <= 15 ? 1 : 0) : null, rain: 0, wind: 2, direction: "南", dew: 5 };
    for (const [k, o] of Object.entries(over)) if (n in o) v[k] = o[n];
    return { date, n, type: "actual", provider: "JMA", raw: {}, quality: {}, ...v } as WeatherRow;
  });
const of = (a: Over, b: Over, station = "47893") => northDryOf({ station, date: B, rows: [...day(A, a), ...day(B, b)] });
const hours = (hs: number[], v: unknown) => Object.fromEntries(hs.map((h) => [h, v]));
const NOON = [11, 12, 13];
const DEW = [12, 13, 14, 15];
const north = { direction: hours(NOON, "北") };

describe("晴れが続く中で、昼の風が北寄りに変わった日", () => {
  it("ND1 2 日とも晴れで、南から北へ変わり、露点の平均がちょうど 3℃ 下がった", () => {
    expect(of({}, { ...north, dew: hours(DEW, 2) })).toEqual({ kind: "ok", station: "47893", date: B, turned: true, wind: { before: "s", after: "n" }, dew: { before: 5, after: 2, d: -3 }, dry: true });
    expect(of({}, { ...north, dew: { ...hours(DEW, 2), 15: 2.1 } }), "あと 0.025℃ 足りない").toMatchObject({ turned: true, dry: false });
    expect(of({}, { ...north, dew: hours(DEW, 7) }), "湿る日もそのまま返す").toMatchObject({ turned: true, dew: { d: 2 }, dry: false });
  });
  it("ND2 前の日から北寄りなら「変わった」と言わない。北寄りは北西〜北東", () => {
    expect(of(north, north)).toMatchObject({ turned: false });
    for (const [dir, turned] of [["北西", true], ["北東", true], ["西北西", false], ["東北東", false]] as const) expect(of({}, { direction: hours(NOON, dir) }), dir).toMatchObject({ turned });
  });
  it("ND3 向きは風速の重みを付けて平均し、静穏は足さない。11〜13 時のほかの風は見ない", () => {
    expect(of({}, { direction: { 11: "北", 12: "南", 13: "南" }, wind: { 11: 5, 12: 1, 13: 1 } })).toMatchObject({ turned: true });
    expect(of({}, { direction: { 11: "北", 12: "静穏", 13: "静穏" } })).toMatchObject({ turned: true });
    expect(of({}, { direction: hours([9, 10, 14, 15], "北") })).toMatchObject({ turned: false });
    expect(of({}, { direction: hours(NOON, "静穏") }), "向きが決まらない").toEqual({ kind: "none", why: "noValue" });
  });
  it("ND4 晴れの日は日照 6 時間以上・雨 0mm。どちらかの日が違えば断る", () => {
    const six = { sun: { 8: 0, 9: 0 } };
    expect(of(six, { ...north, ...six })).toMatchObject({ turned: true });
    const less = { sun: { 8: 0, 9: 0, 10: 0.9 } };
    expect(of(less, north)).toEqual({ kind: "none", why: "notSunny" });
    expect(of({}, { ...north, ...less })).toEqual({ kind: "none", why: "notSunny" });
    expect(of({}, { ...north, rain: { 24: 0.5 } })).toEqual({ kind: "none", why: "notSunny" });
  });
  it("ND5 使う時刻に値が無ければ断る。ほかの地点も断る", () => {
    for (const o of [{ dew: { 15: null } }, { wind: { 11: null } }, { direction: { 13: "×" } }, { rain: { 3: null } }, { sun: hours([6, 7, 8, 9, 10, 11], null) }] as Over[]) expect(of({}, { direction: { ...hours(NOON, "北"), ...o.direction }, ...(o.direction ? {} : o) }), JSON.stringify(o)).toEqual({ kind: "none", why: "noValue" });
    expect(northDryOf({ station: "47893", date: B, rows: day(B, north) }), "前の日の行が無い").toEqual({ kind: "none", why: "noValue" });
    expect(of({}, north, "47662")).toEqual({ kind: "none", why: "station" });
  });
});
