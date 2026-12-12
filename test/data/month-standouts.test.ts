// 月の概要の目立った日（src/monthReport.ts の standoutsOf・standoutText・standoutWire）。12/12 に MonthReview.tsx から移し（#970）、
// 意味を直した（前の日からは暦の前の日とだけ・同じ値の日は並べる・欠けがあれば範囲を添える・AI にはそろって 1 日のときだけ）。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { insufficient, row } from "../support/weather";
import { standoutText, standoutWire, standoutsOf } from "../../src/monthReport";

const day = (date: string, o: Record<string, number>) => row({ date, n: +date.slice(8), type: "actual", provider: "JMA", ...o });
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
const days = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04"];
const rows: (WeatherRow | null)[] = [day(days[0], { max: 18, min: 9, rain: 0 }), day(days[1], { max: 22.4, min: 8, rain: 12.5 }), day(days[2], { max: 15, min: 10, rain: 3 }), day(days[3], { max: 16, min: 4, rain: 0 })];
const texts = (rs: (WeatherRow | null)[], ds: string[]) => Object.fromEntries(standoutsOf(rs, ds).map((s) => [s.label, standoutText(s, md)]));

describe("目立った日：そろったとき", () => {
  it("いちばん暑い・寒い・寒暖差・前の日から・雨", () => {
    expect(texts(rows, days)).toEqual({
      いちばん暑い日: "いちばん暑い日は 11/2（最高 22.4℃）。",
      いちばん寒い日: "いちばん寒い日は 11/4（最低 4.0℃）。",
      寒暖差がいちばん大きい日: "寒暖差がいちばん大きい日は 11/2（14.4℃）。",
      前の日からいちばん変わった日: "前の日からいちばん変わった日は 11/3（最高が 7.4℃ 変化）。",
      雨がいちばん多い日: "雨がいちばん多い日は 11/2（12.5mm）。",
    });
  });
  it("AI には、そろって 1 日に決まるときだけ渡す", () => {
    expect(standoutWire(standoutsOf(rows, days)[0])).toEqual({ date: "2026-11-02", v: 22.4 });
  });
});

describe("目立った日：前の日からの変化は暦の前の日とだけ（D-05）", () => {
  it("選んだ日（11/1 と 11/8 の日曜）の間は比べない", () => {
    const ds = ["2026-11-01", "2026-11-08"];
    expect(texts([day(ds[0], { max: 10 }), day(ds[1], { max: 20 })], ds).前の日からいちばん変わった日).toBe("");
  });
  it("欠けた日をまたがない：11/2 が無ければ 11/3 は比べず、「前の日と比べられた N日の中で」", () => {
    const r = [rows[0], null, rows[2], rows[3]];
    expect(texts(r, days).前の日からいちばん変わった日).toBe("前の日からいちばん変わった日は 11/4（最高が 1.0℃ 変化、前の日と比べられた 1日の中で）。");
  });
});

describe("目立った日：同じ値の日は並べる（12/12 渡辺さん）", () => {
  it("2 日なら日付を並べ、3 日以上は「など N日」。同じかは見せる 0.1 の桁で", () => {
    const two = [day(days[0], { max: 22.41 }), day(days[1], { max: 22.4 }), rows[2], rows[3]];
    expect(texts(two, days).いちばん暑い日).toBe("いちばん暑い日は 11/1・11/2（最高 22.4℃）。");
    const three = days.map((d) => day(d, { max: 20 }));
    expect(texts(three, days).いちばん暑い日).toBe("いちばん暑い日は 11/1 など 4日（最高 20.0℃）。");
    expect(standoutWire(standoutsOf(two, days)[0])).toBeUndefined();
  });
});

describe("目立った日：欠け・資料不足", () => {
  it("資料不足の値では選ばず、「取れた N日の中で」と添える。AI には渡さない", () => {
    const r = [...rows];
    r[1] = insufficient(rows[1]!, "max");
    const s = standoutsOf(r, days);
    expect(standoutText(s[0], md)).toBe("いちばん暑い日は 11/1（最高 18.0℃、取れた 3日の中で）。");
    expect(standoutWire(s[0])).toBeUndefined();
  });
  it("1 日も無ければ言わない", () => {
    expect(texts([null, null], days.slice(0, 2)).いちばん暑い日).toBe("");
  });
});
