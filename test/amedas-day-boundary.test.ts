// 速報の取り込みの日界（1 日の台帳 D1：日界は 24 時。0 時の値は前の日の 24 時。12/13 段2 に足した 7 つの 4、外部の w01）。
// 答えは手で書いた：11/9 0:00 の記録は 11/8 の 24 時で、11/9 の時間の行（1〜24 時）には入れない。
import { describe, expect, it } from "vitest";
import { aggregateRecentDay, parseLivePoint, type PointData } from "../worker/src/amedas";
import { fixtureJson as json } from "./fixture";

describe("速報の取り込みの日界（D1）", () => {
  const evening = json<PointData>("current-observations.json");
  const midnight = json<PointData>("midnight-observations.json"); // 2026-11-09 00:00 の 1 件
  const hour1 = { "20261109010000": { ...midnight["20261109000000"] } } as PointData;
  it("その日の 0:00 の記録は、その日の時間の行に入れない（1 時からだけ）", () => {
    expect(parseLivePoint({ ...midnight, ...hour1 }, "2026-11-09").rows.map((r) => r.n).join(",")).toBe("1");
  });
  it("最新の観測に、気象庁のその時点の最高・最低と起きた時刻（世界時 → 日本時間）が付く。0:00 の記録（前の日の締め）と、時刻の無い値は付けない", () => {
    const x = { temp: [6.7, 0], maxTemp: [9.7, 0], maxTempTime: { hour: 15, minute: 30 }, minTemp: [4.7, 0], minTempTime: { hour: 21, minute: 49 } };
    const of = (key: string, o: object = {}) => parseLivePoint({ [key]: { ...x, ...o } } as PointData, "2026-12-26").latest?.soFar;
    expect(of("20261226142000")).toEqual({ max: { v: 9.7, at: "00:30" }, min: { v: 4.7, at: "06:49" } });
    expect(of("20261226000000")).toBeUndefined();
    expect(of("20261226142000", { maxTempTime: undefined, minTemp: [4.7, 5] })).toBeUndefined();
  });
  it("最新の観測に、正時のあとの雨と日照（10 分ごとの量の和）が付く。途中が欠けた項目は付けない。正時ちょうどなら付けない", () => {
    const p = (rain: unknown, sun: unknown) => ({ temp: [6, 0], precipitation10m: rain, sun10m: sun });
    const day: Record<string, object> = { "20261226140000": p([9, 0], [10, 0]), "20261226141000": p([0.5, 0], [6, 0]), "20261226142000": p([1, 0], [9, 0]) };
    const since = (d: object) => parseLivePoint(d as PointData, "2026-12-26").latest?.since;
    expect(since(day)).toEqual({ from: 14, rain: 1.5, sun: 0.25 });
    expect(since({ ...day, "20261226141000": p([0.5, 5], [6, 0]) })).toEqual({ from: 14, sun: 0.25 });
    expect(since({ "20261226142000": day["20261226142000"] })).toEqual({ from: 14 });
    expect(since({ "20261226140000": day["20261226140000"] })).toBeUndefined();
  });
  it("一日の平均と数は、10 分ごとの 144 の時刻だけから作る（ほかの時刻の記録は数えない）", () => {
    const day: Record<string, object> = {};
    for (let i = 1; i <= 143; i++) day[`20261108${String(Math.floor(i / 6)).padStart(2, "0")}${(i % 6) * 10 || "00"}00`] = { temp: [10, 0] };
    const temp = (d: object) => {
      const { daily } = aggregateRecentDay(d as PointData, "2026-11-08");
      return `${daily.temp} ${daily.quality.temp}`;
    };
    expect(temp({ ...day, "20261109000000": { temp: [10, 0] } })).toBe("10 normal");
    expect(temp({ ...day, "20261108120500": { temp: [40, 0] } })).toBe("10 partial");
  });
  it("次の日の 0:00 の記録は、前の日の 24 時として入る", () => {
    const { hourly } = aggregateRecentDay({ ...evening, ...midnight }, "2026-11-08");
    expect(hourly.at(-1)).toMatchObject({ date: "2026-11-08", n: 24 });
  });
});
