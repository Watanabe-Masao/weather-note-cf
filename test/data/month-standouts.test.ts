// 月の概要の目立った日（src/monthReport.ts の standoutsOf。12/12 に MonthReview.tsx から移した、移すだけ）。
// 今の答えを固定し、今の約束破りは it.fails（既知の失敗）にする。直す PR（意味修正）で普通の試験に戻す。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { insufficient, row } from "../support/weather";
import { standoutsOf } from "../../src/monthReport";

const day = (date: string, o: Record<string, number>) => row({ date, n: +date.slice(8), type: "actual", provider: "JMA", ...o });
const days = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04"];
const rows: (WeatherRow | null)[] = [day(days[0], { max: 18, min: 9, rain: 0 }), day(days[1], { max: 22.4, min: 8, rain: 12.5 }), day(days[2], { max: 15, min: 10, rain: 3 }), day(days[3], { max: 16, min: 4, rain: 0 })];
const of = (rs: (WeatherRow | null)[], ds: string[]) => Object.fromEntries(standoutsOf(rs, ds).map((s) => [s.label, s.p ? `${s.p.date} ${s.fmt(s.p.v)}` : null]));

describe("目立った日：今の答え（移す前と同じ）", () => {
  it("いちばん暑い・寒い・寒暖差・前の日から・雨", () => {
    expect(of(rows, days)).toEqual({
      いちばん暑い日: "2026-11-02 最高 22.4℃",
      いちばん寒い日: "2026-11-04 最低 4.0℃",
      寒暖差がいちばん大きい日: "2026-11-02 14.4℃",
      前の日からいちばん変わった日: "2026-11-03 最高が 7.4℃ 変化",
      雨がいちばん多い日: "2026-11-02 12.5mm",
    });
  });
  it("資料不足の値では選ばない。値の無い日は飛ばす。1 日も無ければ null", () => {
    const r = [...rows];
    r[1] = insufficient(rows[1]!, "max");
    expect(of(r, days).いちばん暑い日).toBe("2026-11-01 最高 18.0℃");
    expect(of([null, null], days.slice(0, 2)).いちばん暑い日).toBeNull();
  });
});

// 「前の日から」は暦の前の日とだけ比べる（D-05：欠けや選んだ日の間をまたがない）。今は並びの 1 つ前と比べている。
describe("目立った日：前の日からの変化は暦の前の日とだけ【既知の失敗】", () => {
  it.fails("選んだ日（11/1 と 11/8 の日曜）の間は比べない", () => {
    const ds = ["2026-11-01", "2026-11-08"];
    expect(of([day(ds[0], { max: 10 }), day(ds[1], { max: 20 })], ds).前の日からいちばん変わった日).toBeNull();
  });
});
