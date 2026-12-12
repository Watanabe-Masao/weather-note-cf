// 曜日のページの値（src/monthWeek.ts の weekValue。12/12 に MonthReview.tsx の WeekDetail.value から移した、移すだけ）。
// 今の値を固定し、今の約束破り（全体レビュー M-04）は it.fails（既知の失敗）にする。直す PR（意味修正）で普通の試験に戻す。
import { describe, expect, it } from "vitest";
import { insufficient, row } from "../support/weather";
import { weekValue } from "../../src/monthWeek";

const day = (d: number, o: Record<string, number>) => row({ date: `2026-11-${String(d).padStart(2, "0")}`, n: d, type: "actual", provider: "JMA", ...o });
const rows = [day(2, { max: 10, min: 4, rain: 5, sun: 8 }), day(9, { max: 12, min: 6, rain: 0, sun: 2 }), day(16, { max: 14, min: 2, rain: 1, sun: 6 })];

describe("曜日のページの値：今の値（移す前と同じ）", () => {
  it("平均（最高・最低・日照）、合計（降水量）、日数（雨の日 1mm 以上・晴れの日・日中の肌感 4 以上）", () => {
    expect(weekValue("max", rows, [])).toBe(12);
    expect(weekValue("min", rows, [])).toBe(4);
    expect(weekValue("sun", rows, [])).toBeCloseTo(16 / 3, 10);
    expect(weekValue("rain", rows, [])).toBe(6);
    expect(weekValue("rainDays", rows, [])).toBe(2);
    expect(weekValue("sunnyDays", rows, [])).toBe(2);
    expect(weekValue("warmNoon", rows, [4, 3, null])).toBe(1);
  });
  it("値の無い日は平均・合計に入れない。全部無ければ null（日数は 0）", () => {
    expect(weekValue("max", [...rows, null], [])).toBe(12);
    expect(weekValue("max", [null, null], [])).toBeNull();
    expect(weekValue("rain", [null], [])).toBeNull();
    expect(weekValue("rainDays", [null], [])).toBe(0);
  });
});

// 資料不足の値（気象庁の表で「]」）は、平均・合計・日数に入れない（DS-10。月の表の statsOf は外している）。曜日のページは入れている。
describe("曜日のページの値：資料不足を外す【既知の失敗、M-04】", () => {
  it.fails("最高の平均に資料不足の 99 を入れない", () => {
    expect(weekValue("max", [...rows, insufficient(day(23, { max: 99 }), "max")], [])).toBe(12);
  });
  it.fails("降水量の合計・雨の日に資料不足の 30mm を入れない", () => {
    const r = [...rows, insufficient(day(23, { rain: 30 }), "rain")];
    expect([weekValue("rain", r, []), weekValue("rainDays", r, [])]).toEqual([6, 2]);
  });
});
