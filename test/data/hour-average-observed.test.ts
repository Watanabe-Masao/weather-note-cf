// 手前の平均（同じ時刻の、前の 7・14・30 日）は測った値だけ（REF_SAME_HOUR の決まり「測った値だけ」）。
// 保存に残っていた別の日の予報の時間・観測の行に予報から借りた値は、日数を数える前に外す（12/4 潜在バグ監査 A3）。
import { describe, expect, it } from "vitest";
import { hourSeries } from "../../src/dayDetail";
import { meanByHour } from "../../src/hourAverage";
import { DEFAULT_FEEL } from "../../shared/feel";
import type { WeatherRow } from "../../shared/types";

const row = (n: number, over: Partial<WeatherRow> = {}): WeatherRow => ({ date: "2026-11-09", n, type: "actual", provider: "JMA-amedas", raw: {}, quality: {}, temp: 10, ...over });
const series = (over: Partial<WeatherRow>, id: "temp" | "radiation" = "temp") => hourSeries([row(12, over)], id, DEFAULT_FEEL, "47893");

describe("手前の平均は測った値だけ（A3）", () => {
  it("観測 10℃と、別の日の予報 30℃：予報を外すので 1 日分しか無く、必要な 2 日に届かない（前は 20℃・2 日分）", () => {
    const m = meanByHour([series({ temp: 10 }), series({ temp: 30, type: "forecast" })], 2, "temp");
    expect(m[11].v).toBeNull();
  });

  it("観測 10℃と観測 20℃：15℃・2 日分", () => {
    const m = meanByHour([series({ temp: 10 }), series({ temp: 20 })], 2, "temp");
    expect([m[11].v, m[11].n]).toEqual([15, 2]);
  });

  it("観測の行に予報から借りた日射（0 でも）は外す", () => {
    const lent = series({ solar: 0, origin: { solar: "forecast" } }, "radiation");
    const measured = series({ radiation: 1.0 }, "radiation");
    expect(meanByHour([lent, measured], 2, "radiation")[11].v).toBeNull();
    expect(meanByHour([measured, measured], 2, "radiation")[11].v).toBe(1);
  });
});
