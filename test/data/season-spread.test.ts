// 寒暖差・日照・湿りの「この時季の幅」（shared/claims/seasonSpread.ts・shared/seasonSpread.ts、12/26 道B 順2）。
// 12/3 の寒暖差の表：155 日、最小 3.4・10% 7.1・25% 9.2・75% 12.3・90% 13.16・最大 15.6℃（5 年の値から別に数えて照らした）。
import { describe, expect, it } from "vitest";
import { seasonSpreadOf } from "../../shared/claims/seasonSpread";
import { dewMeanOf } from "../../shared/dewMean";
import { SEASON_SPREAD, type SpreadItem } from "../../shared/seasonSpread";

const of = (item: SpreadItem, v: number | null, date = "2026-12-03", station = "47893") => seasonSpreadOf({ station, date, item, v });
const step = (v: number) => {
  const c = of("range", v);
  return c.kind === "ok" ? c.place?.step : c.why;
};

describe("寒暖差・日照・湿りの、最近 5 年のこの時季の中の位置", () => {
  it("SP1 位置と、真ん中の半分と、どの日より小さい（大きい）かを返す", () => {
    expect(of("range", 3.2)).toEqual({ kind: "ok", station: "47893", date: "2026-12-03", item: "range", v: 3.2, from: "2021-11-01", to: "2026-10-31", days: 155, place: { step: "lowest", middle: [9.2, 12.3], eight: [7.1, 13.16], ends: [3.4, 15.6], beyond: true }, zero: null, rank: expect.objectContaining({ n: 156, low: 1, same: 0 }) });
    expect(of("range", 3.4), "同じ値の日があれば、どの日より小さいとは言わない").toMatchObject({ place: { step: "lowest", beyond: false } });
    expect(of("dew", 17.6, "2026-12-08")).toMatchObject({ days: 154, place: { step: "highest", beyond: true } });
  });
  it("SP2 境目ちょうどは内側（真ん中の側）に入れる", () => {
    expect([7, 7.1, 9.1, 9.2, 12.3, 12.4, 13.1, 13.2].map(step)).toEqual(["lowest", "low", "low", "middle", "middle", "high", "high", "highest"]);
  });
  it("SP3 日照が 0 時間の日は、位置でなく割合で言う。寒暖差や露点の 0 は、ただの値", () => {
    expect(of("sun", 0)).toMatchObject({ place: null, zero: { n: 7, every: 22 } });
    expect(of("sun", 0, "2027-06-15"), "4 日に 1 日より多い時季は、日数のまま").toMatchObject({ place: null, zero: { n: 40, every: null } });
    expect(of("sun", 0.1)).toMatchObject({ place: { step: "lowest", beyond: false }, zero: null });
    expect(of("dew", 0)).toMatchObject({ place: { step: "low" }, zero: null });
  });
  it("SP4 言えないとき：表の期間の中の日・値なし・表の無い地点", () => {
    expect(of("range", 5, "2026-10-31")).toEqual({ kind: "none", why: "inTable" });
    expect(of("range", 5, "2026-11-01").kind).toBe("ok");
    expect(of("dew", null)).toEqual({ kind: "none", why: "noValue" });
    expect(of("range", 5, "2026-12-03", "47662")).toEqual({ kind: "none", why: "station" });
  });
  it("SP5 露点の平均は 24 時間そろった日だけ", () => {
    const h = Array.from({ length: 24 }, (_, i) => i);
    expect(dewMeanOf(h)).toBe(11.5);
    expect(dewMeanOf(h.map((v) => (v === 3 ? null : v)))).toBeNull();
    expect(dewMeanOf(h.slice(1))).toBeNull();
  });
  it("SP6 表：3 つとも 366 日そろい、点は小さい順、日数は 150 日以上。0 時間の日数は日照だけ", () => {
    for (const { p } of SEASON_SPREAD)
      for (const [item, rows] of Object.entries(p)) {
        expect(rows).toHaveLength(366);
        for (const [days, zeros, ...q] of rows) {
          expect(days).toBeGreaterThanOrEqual(150);
          expect(q).toEqual([...q].sort((x, y) => x - y));
          if (item !== "sun") expect(zeros).toBe(0);
          else if (zeros) expect(q[0]).toBe(0);
        }
      }
  });
});
