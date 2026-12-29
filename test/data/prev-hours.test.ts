// 夜の冷え方と、前の日の同じ時刻との差（shared/claims/prevHours.ts、12/28）。期待の数は手で数えた。
// PH1 の 17・24 時と、いちばん低い 4.0℃（6 時）は、高知の 2026-11-25・26 の記録（記事で手で数えた日：7.2℃ のうち 5.8℃ が 24 時まで）。そのほかの値は作り物。
import { describe, expect, it } from "vitest";
import { hourDiffOf, hourStepOf, nightFallOf, nightTempsOf } from "../../shared/claims/prevHours";
import type { WeatherRow } from "../../shared/types";

const A = "2026-11-25";
const B = "2026-11-26";
type Over = Partial<Record<"temp" | "dew" | "weather" | "type" | "quality", Record<number, unknown>>>;
const day = (date: string, over: Over = {}): WeatherRow[] =>
  Array.from({ length: 24 }, (_, i) => {
    const v: Record<string, unknown> = { type: "actual", quality: {}, temp: 10, dew: 5, weather: "晴れ" };
    for (const [k, o] of Object.entries(over)) if (i + 1 in o) v[k] = o[i + 1];
    return { date, n: i + 1, provider: "JMA", raw: {}, ...v } as unknown as WeatherRow;
  });
const list = (vs: number[]) => Object.fromEntries(vs.map((v, i) => [i + 1, v]));
const night = (a: Over, b: Over) => nightFallOf({ station: "47893", date: B, rows: [...day(A, a), ...day(B, b)] });
const diff = (a: Over, b: Over, item: "temp" | "dew" = "temp") => hourDiffOf({ station: "47893", date: B, item, rows: [...day(A, a), ...day(B, b)] });

describe("夜の冷え方", () => {
  it("PH1 17時から24時と、24時から9時までのいちばん低い値。2つの夜を並べる", () => {
    const a = { temp: { 17: 11.2, 24: 5.4 }, weather: { 22: "曇", 23: "曇" } };
    const b = { temp: { ...list([5.5, 5, 4.6, 4.3, 4.1, 4, 4.2, 6, 8]), 17: 11.9, 24: 9.8 }, weather: Object.fromEntries([17, 18, 19, 20, 21, 22, 23, 24].map((h) => [h, "曇"])) };
    expect(night(a, b)).toEqual({
      kind: "ok",
      station: "47893",
      date: B,
      before: { from: 11.2, to: 5.4, d: 5.8, sky: { sun: 6, cloud: 2, rain: 0, snow: 0 }, unknown: 0 },
      low: { v: 4, at: [6], d: 1.4, all: 7.2 },
      after: { from: 11.9, to: 9.8, d: 2.1, sky: { sun: 0, cloud: 8, rain: 0, snow: 0 }, unknown: 0 },
    });
  });
  it("PH2 上がった夜は負のまま返す。いちばん低い時刻は全部、10時からは見ない", () => {
    expect(night({ temp: { 17: 9, 24: 9.5 } }, { temp: { 3: 9.7, 8: 9.7, 10: 2 } })).toMatchObject({ before: { d: -0.5 }, low: { v: 9.7, at: [3, 8], d: -0.2, all: -0.7 } });
  });
  it("PH3 欠けた所だけを分からないにする。天気の記録の欠けは数えて残す", () => {
    expect(night({ temp: { 17: null } }, {})).toMatchObject({ before: null, low: null, after: { d: 0 } });
    expect(night({}, { temp: { 4: null } })).toMatchObject({ before: { d: 0 }, low: null, after: { d: 0 } });
    expect(night({}, { quality: { 24: { temp: "insufficient" } } }), "資料不足").toMatchObject({ after: null, low: { v: 10 } });
    expect(night({}, { type: { 24: "forecast" } }), "予報の行").toMatchObject({ after: null });
    expect(night({ weather: { 20: null } }, {})).toMatchObject({ before: { sky: { sun: 7 }, unknown: 1 } });
    expect(night({ temp: { 24: null } }, { temp: { 17: null } })).toEqual({ kind: "none", why: "noValue" });
  });
});

describe("同じ時刻の行が 2 つあるとき", () => {
  it("PH7 どちらの順に並んでも、その時刻は欠けとする（夜の冷え方・前の日との差・1 時間の動き・夜の 17 個）", () => {
    const rows = [...day(A), ...day(B)];
    const again = { ...rows[24 + 5]!, temp: 2 };
    for (const x of [[...rows, again], [again, ...rows]]) {
      expect(nightFallOf({ station: "47893", date: B, rows: x })).toMatchObject({ low: null });
      expect(hourDiffOf({ station: "47893", date: B, item: "temp", rows: x })).toMatchObject({ counts: { same: 23, unknown: 1 } });
      expect(hourStepOf({ station: "47893", date: B, item: "temp", rows: x })).toEqual({ kind: "none", why: "gap" });
      expect(nightTempsOf(B, x)).toBeNull();
    }
    expect(nightTempsOf(B, rows)).toHaveLength(17);
  });
  it("PH7b 予報の行が同じ時刻にあっても、観測の行を使う", () => {
    const rows = [...day(A), ...day(B)];
    expect(nightTempsOf(B, [{ ...rows[24 + 5]!, type: "forecast", temp: 2 } as WeatherRow, ...rows])).toHaveLength(17);
  });
});

describe("前の日の同じ時刻との差", () => {
  const a = list([9.3, 8.4, 7.9, 7.1, 6.1, 5, 4.3, 5.2, 9, 12]);
  const b = list([5.4, 5.5, 5, 4.6, 4.3, 4, 4.4, 5.2, 8.6, 13]);
  it("PH4 24回の差・回数・時刻の順の並び・いちばん大きい差", () => {
    const c = diff({ temp: a }, { temp: b });
    expect(c).toMatchObject({
      kind: "ok",
      counts: { low: 7, high: 2, same: 15, unknown: 0 },
      spans: [
        { side: "low", from: 1, to: 6, least: 1, most: 3.9 },
        { side: "high", from: 7, to: 7, least: 0.1, most: 0.1 },
        { side: "same", from: 8, to: 8 },
        { side: "low", from: 9, to: 9, least: 0.4, most: 0.4 },
        { side: "high", from: 10, to: 10, least: 1, most: 1 },
        { side: "same", from: 11, to: 24 },
      ],
      lowest: { d: -3.9, at: [1] },
      highest: { d: 1, at: [10] },
    });
    expect((c as { d: number[] }).d.slice(0, 10)).toEqual([-3.9, -2.9, -2.9, -2.5, -1.8, -1, 0.1, 0, -0.4, 1]);
  });
  it("PH5 欠けた時刻は「同じ」にせず、いちばんを言わない。片方の側が無ければ、その側は言わない", () => {
    expect(diff({ temp: { 5: null } }, { temp: { 1: 8 } })).toMatchObject({ counts: { low: 1, same: 22, unknown: 1 }, lowest: null, highest: null });
    expect(diff({}, { temp: { 1: 8, 2: 8 } })).toMatchObject({ lowest: { d: -2, at: [1, 2] }, highest: null });
    expect(hourDiffOf({ station: "47893", date: B, item: "temp", rows: day(B) }), "前の日の行が無い").toEqual({ kind: "none", why: "noValue" });
  });
  it("PH6 露点は露点どうしで引く。見せる桁にそろえてから引く", () => {
    expect(diff({}, { temp: { 1: 0 }, dew: { 3: 6.2 } }, "dew")).toMatchObject({ counts: { low: 0, high: 1, same: 23 }, highest: { d: 1.2, at: [3] } });
    expect(diff({ temp: { 1: 10.04 } }, { temp: { 1: 9.96 } })).toMatchObject({ counts: { same: 24 } });
  });
});
