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
  it("次の日の 0:00 の記録は、前の日の 24 時として入る", () => {
    const { hourly } = aggregateRecentDay({ ...evening, ...midnight }, "2026-11-08");
    expect(hourly.at(-1)).toMatchObject({ date: "2026-11-08", n: 24 });
  });
});
