// 曜日のページの値（src/monthWeek.ts の weekValue・weekPair と文字）。12/12：WeekDetail.value から移し（#968）、
// 月の表と同じ集計の入口を通した（P6、意味修正、全体レビュー M-04）。#968 の既知の失敗（資料不足を入れる）は、ここで普通の試験に戻した。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import type { AggDay } from "../../shared/wpe/publicPeriod";
import { insufficient, row } from "../support/weather";
import { weekDays, weekPair, weekText, weekValue } from "../../src/monthWeek";
import { weekDiff } from "../support/signedText";

const S = "47893";
const FETCHED = Date.parse("2026-12-01T00:00:00Z");
const day = (date: string, o: Record<string, number>) => row({ date, n: +date.slice(8), type: "actual", provider: "JMA", ...o });
const agg = (r: WeatherRow | null, date = r?.date ?? "2026-11-30"): AggDay => ({ date, row: r, fixed: true, fetchedAt: FETCHED });
// 2026 年 11 月の月曜：2・9・16・23・30
const mon = [day("2026-11-02", { max: 10, min: 4, rain: 5, sun: 8 }), day("2026-11-09", { max: 12, min: 6, rain: 0, sun: 2 }), day("2026-11-16", { max: 14, min: 2, rain: 1, sun: 6 })];
const all = mon.map((r) => agg(r));

describe("曜日のページの値：そろったとき", () => {
  it("平均（最高・最低・日照の 1 日あたり）、合計（降水量）、日数（雨の日 1mm 以上・晴れの日 6 時間以上・日中の肌感 4 以上）", () => {
    expect(weekValue("max", S, all)).toEqual({ v: 12, expected: 3, used: 3, lower: false });
    expect(weekValue("min", S, all).v).toBe(4);
    expect(weekValue("sun", S, all).v).toBeCloseTo(16 / 3, 10);
    expect(weekValue("rain", S, all)).toEqual({ v: 6, expected: 3, used: 3, lower: false });
    expect(weekValue("rainDays", S, all)).toEqual({ v: 2, expected: 3, used: 3, lower: false });
    expect(weekValue("sunnyDays", S, all).v).toBe(2);
    expect(weekValue("warmNoon", S, all, [4, 3, 5])).toEqual({ v: 2, expected: 3, used: 3, lower: false });
  });
  it("文字：「12.0」「2/3」「6（3日）」", () => {
    expect([weekText(weekValue("max", S, all), false, 1), weekDays(weekValue("max", S, all), false, false)]).toEqual(["12.0", ""]);
    expect([weekText(weekValue("rainDays", S, all), true, 0), weekDays(weekValue("rainDays", S, all), true, false)]).toEqual(["2", "/3"]);
    expect([weekText(weekValue("rain", S, all), false, 0), weekDays(weekValue("rain", S, all), false, true)]).toEqual(["6", "（3日）"]);
  });
});

// 資料不足の値（気象庁の表で「]」）は、平均・合計・日数に入れない（DS-10。月の表の statsOf と同じ入口）。
describe("曜日のページの値：資料不足を外す（M-04）", () => {
  it("最高の平均に資料不足の 99 を入れない（4日中3日の平均）", () => {
    const x = weekValue("max", S, [...all, agg(insufficient(day("2026-11-23", { max: 99 }), "max"))]);
    expect(x).toEqual({ v: 12, expected: 4, used: 3, lower: false });
    expect(weekText(x, false, 1) + weekDays(x, false, false)).toBe("12.0（4日中3日）");
  });
  it("降水量の合計・雨の日に資料不足の 30mm を入れない（少なくとも）", () => {
    const r = [...all, agg(insufficient(day("2026-11-23", { rain: 30 }), "rain"))];
    expect([weekValue("rain", S, r), weekValue("rainDays", S, r)]).toEqual([
      { v: 6, expected: 4, used: 3, lower: true },
      { v: 2, expected: 4, used: 3, lower: true },
    ]);
    expect(weekText(weekValue("rainDays", S, r), true, 0) + weekDays(weekValue("rainDays", S, r), true, false)).toBe("少なくとも 2/4");
  });
});

// 欠けた日（行が無い日）を「雨の日でない日」と同じに数えない（M-04）。
describe("曜日のページの値：欠けた日", () => {
  const withGap = [...all, agg(null, "2026-11-23")];
  it("雨の日・晴れの日・肌感の日は「少なくとも」、分母はその曜日の日の数", () => {
    const rd = weekValue("rainDays", S, withGap);
    expect(weekText(rd, true, 0) + weekDays(rd, true, false)).toBe("少なくとも 2/4");
    expect(rd).toEqual({ v: 2, expected: 4, used: 3, lower: true });
    expect(weekValue("sunnyDays", S, withGap).lower).toBe(true);
    expect(weekValue("warmNoon", S, withGap, [4, 3, 5, null])).toEqual({ v: 2, expected: 4, used: 3, lower: true });
  });
  it("平均は使えた日で、日数を添える。値が 1 つも無ければ「—」", () => {
    expect(weekText(weekValue("max", S, withGap), false, 1) + weekDays(weekValue("max", S, withGap), false, false)).toBe("12.0（4日中3日）");
    expect(weekText(weekValue("max", S, [agg(null, "2026-11-02")]), false, 1)).toBe("—");
  });
});

// 前年同曜日との差（組でそろえた差：両側に値のある日どうし）。
describe("曜日のページの差：組でそろえる", () => {
  const prev = (o: Record<string, number>[]) => ["2025-11-03", "2025-11-10", "2025-11-17"].map((d, i) => agg(day(d, o[i]), d));
  it("そろえば差だけ。曜日の 3〜5 日では 1 組でも欠ければ出さない（欠けた組は 10% まで、月の表と同じ線）", () => {
    const b = prev([{ max: 9 }, { max: 11 }, { max: 13 }]);
    expect(weekDiff(weekPair("max", S, all, b), 1)).toBe("+1.0");
    expect(weekDiff(weekPair("max", S, all, [b[0], b[1], agg(null, "2025-11-17")]), 1)).toBe("—");
  });
  it("まとめた曜日（20 日）では、欠けた組 2 つまで外して「（18日で）」", () => {
    const ds = Array.from({ length: 20 }, (_, i) => `2026-10-${String(i + 1).padStart(2, "0")}`);
    const a = ds.map((d) => agg(day(d, { max: 12 }), d));
    const b = ds.map((d, i) => (i < 2 ? agg(null, d.replace("2026", "2025")) : agg(day(d.replace("2026", "2025"), { max: 11 }), d.replace("2026", "2025"))));
    expect(weekDiff(weekPair("max", S, a, b), 1)).toBe("+1.0（18日で）");
  });
  it("日照は 1 日あたりの差", () => {
    const b = prev([{ sun: 5 }, { sun: 2 }, { sun: 5 }]);
    expect(weekDiff(weekPair("sun", S, all, b), 1)).toBe("+1.3");
  });
  it("日中の肌感は差を出さない", () => {
    expect(weekPair("warmNoon", S, all, all)).toBeNull();
  });
});
