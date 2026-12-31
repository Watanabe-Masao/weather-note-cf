// 1978 年からの前後 7 日で何番目か（shared/claims/sameSeason.ts、12/26 道B 順1）。
// 期待の順位・日数・年の数は手で数えた。ふだんの日は 10.0℃、書いた日だけ別の値。
import { describe, expect, it } from "vitest";
import { sameSeasonOf } from "../../shared/claims/sameSeason";

const DATE = "2026-12-14";
type Past = Record<string, number | null | undefined>;
const of = (v: number | null, over: Past = {}, date = DATE, station = "47893") => sameSeasonOf({ station, date, item: "max", v, past: (d) => (d in over ? over[d] : 10) });
const ok = (...a: Parameters<typeof of>) => {
  const c = of(...a);
  if (c.kind !== "ok") throw new Error(c.why);
  return c;
};

describe("1978 年からの前後 7 日の順位", () => {
  it("SS1 相手は、これまでの 48 年の前後 7 日と、今年の前の 7 日。窓の端の日は入り、その外は入らない", () => {
    expect(ok(15)).toMatchObject({ v: 15, n: 48 * 15 + 7 + 1, missing: 0, years: 48, high: { rank: 1, years: 0 }, low: { rank: 728, years: 48 }, same: 0 });
    expect(ok(15, { "1978-12-07": 20, "2025-12-21": 20 }).high).toEqual({ rank: 3, years: 2 });
    expect(ok(15, { "1978-12-06": 20, "2025-12-22": 20, "2026-12-06": 20 }).high).toEqual({ rank: 1, years: 0 });
  });
  it("SS2 その日より後の値は、表に入っていても読まない", () => {
    expect(ok(15, { "2026-12-15": 30, "2026-12-14": 30 }).high).toEqual({ rank: 1, years: 0 });
  });
  it("SS3 日の順位と年の数は別：1 つの年に 3 日続いても 1 年。今年の前の日は順位にだけ入る", () => {
    expect(ok(15, { "2000-12-10": 16, "2000-12-11": 17, "2000-12-12": 18, "2010-12-14": 15.1 }).high).toEqual({ rank: 5, years: 2 });
    expect(ok(15, { "2026-12-13": 16 }).high).toEqual({ rank: 2, years: 0 });
    expect(ok(5, { "1990-12-14": 4.9 }).low).toEqual({ rank: 2, years: 1 });
  });
  it("SS4 値の無い日は数えずに日数を返す。表に行の無い日があれば、何番目とも言わない", () => {
    expect(ok(15, { "2012-12-13": null })).toMatchObject({ n: 727, missing: 1, high: { rank: 1 } });
    expect(of(15, { "2012-12-13": undefined })).toEqual({ kind: "none", why: "history" });
    expect(of(null)).toEqual({ kind: "none", why: "noValue" });
    expect(of(15, {}, DATE, "47662")).toEqual({ kind: "none", why: "station" });
  });
  it("SS5 年の境目：1 月の初めは前の年の 12 月に続く。1977 年にかかる年は使わない", () => {
    const c = ok(15, { "2025-12-27": 20, "1977-12-30": 20, "1978-01-05": 20 }, "2026-01-03");
    expect(c).toMatchObject({ years: 47, n: 47 * 15 + 7 + 1 });
    expect(c.high).toEqual({ rank: 2, years: 0 });
    expect(ok(15, {}, "2026-01-08").years, "窓がちょうど 1978-01-01 から").toBe(48);
  });
  it("SS6 2/29 の相手は、うるう年でない年は 2/28 を真ん中に", () => {
    const c = ok(15, { "2027-02-21": 20, "2027-03-08": 20, "2024-03-07": 20 }, "2028-02-29");
    expect(c).toMatchObject({ years: 50, n: 50 * 15 + 7 + 1 });
    expect(c.high).toEqual({ rank: 3, years: 2 });
  });
  it("SS7 同じ値は同じ順位で、日数を返す。0.1℃ に丸めてから比べる", () => {
    expect(ok(15, { "2001-12-14": 15, "2002-12-14": 15.04, "2003-12-14": 15.1 })).toMatchObject({ same: 2, high: { rank: 2, years: 1 } });
  });
  it("SS8 雨：雨の日（1mm 以上）だけを数え、降らない日の数は年の数にも順位にも入らない。1mm に届かない日は言わない", () => {
    const rain = (v: number | null, over: Past) => sameSeasonOf({ station: "47893", date: DATE, item: "rain", v, past: (d) => (d in over ? over[d] : 0) });
    expect(rain(32.5, { "2000-12-10": 40, "2000-12-11": 50, "2010-12-14": 0.5, "2015-12-14": 1, "2016-12-14": 32.5, "2017-12-14": null })).toMatchObject({
      kind: "ok",
      n: 5,
      missing: 1,
      years: 48,
      high: { rank: 3, years: 1 },
      same: 1,
      top: { high: [["2000-12-11", 50], ["2000-12-10", 40], ["2016-12-14", 32.5], [DATE, 32.5], ["2015-12-14", 1]] },
    });
    expect(rain(0.5, {})).toEqual({ kind: "none", why: "dry" });
  });
  it("SS10 近い10年の平均：10 年 × 15 日が全部そろうときだけ。1 日でも値が無ければ出さない（順位は出す）。10 年より前の欠けは関わらない", () => {
    // 2016〜2025 年は 10.0℃、2020 年の 15 日だけ 20.0℃ → 平均 11.0℃
    const year = (y: number, v: number | null) => Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`${y}-12-${String(7 + i).padStart(2, "0")}`, v]));
    expect(ok(15, year(2020, 20)).recent).toEqual({ from: 2016, to: 2025, mean: 11 });
    const hole = ok(15, { ...year(2020, null), "2020-12-14": 30 });
    expect(hole, "1 日だけ残った年").toMatchObject({ missing: 14, high: { rank: 2 }, recent: null });
    expect(ok(15, { "2016-12-07": null }).recent, "1 日だけ欠けた年").toBeNull();
    expect(ok(15, { "2015-12-14": null }).recent).toEqual({ from: 2016, to: 2025, mean: 10 });
  });
  it("SS9 図の元：これまでの年ごとの、いちばん高い値と低い値（今年は入らない。雨の日の無い年は null）", () => {
    const c = ok(15, { "2000-12-10": 16, "2000-12-11": 4, "2026-12-13": 30 });
    expect(c.byYear).toHaveLength(48);
    expect(c.byYear.find(([y]) => y === 2000)).toEqual([2000, 16, 4]);
    expect(c.byYear.at(-1)).toEqual([2025, 10, 10]);
    const r = sameSeasonOf({ station: "47893", date: DATE, item: "rain", v: 5, past: (d) => (d === "2001-12-14" ? 8 : 0) });
    expect(r.kind === "ok" && r.byYear.slice(22, 24)).toEqual([[2000, null, null], [2001, 8, 8]]);
  });
});
