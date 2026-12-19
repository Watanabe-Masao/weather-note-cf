// 去年のこの時期と比べる主張（shared/claims/lastYearMax.ts、12/19 統合審査の段 A）：窓・欠け・速報・2/29・刻み・地点・等しい値。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { dayValueClaim } from "../shared/claims/day";
import { lastYearDates, lastYearMaxClaimOf, lastYearWindow, sideOf } from "../shared/claims/lastYearMax";
import type { WeatherRow } from "../shared/types";
import type { AggDay } from "../shared/wpe/publicPeriod";

const P = "47893";
const TODAY = "2026-12-19";
const FETCHED = Date.parse("2026-12-19T00:00:00Z");
const row = (date: string, max: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 8, max, min: max - 8, rain: 0, sun: 5, ...o });
/** 去年の窓（2025-12-04〜2026-01-03）の 31 日。i 番目の最高は base＋(i % 7)×0.5（いちばん低い 12.0、いちばん高い 15.0）。 */
const BASE = (i: number) => 12 + (i % 7) * 0.5;
const window = (f: (d: string, i: number) => AggDay | null = () => null, today = TODAY): AggDay[] =>
  lastYearDates(today).map((d, i) => f(d, i) ?? { date: d, row: row(d, BASE(i)), fixed: true, fetchedAt: FETCHED });
const target = (max: number, o: Partial<WeatherRow> = {}, date = TODAY) => dayValueClaim(row(date, max, o), P, "max");
const claim = (t = target(11.5), days = window(), soFar: number | null = null, today = TODAY) => lastYearMaxClaimOf({ today, target: t, place: P, days, soFar, now: "2026-12-19T09:00" });
const ok = (c: ReturnType<typeof claim>) => {
  if (c.kind !== "ok") throw new Error(`${c.code}：${c.why}`);
  return c;
};

describe("窓（去年の同じ日の前後 15 日）", () => {
  it("12/19 → 去年の 12/4〜1/3 の 31 日", () => {
    expect(lastYearWindow(TODAY)).toEqual({ center: "2025-12-19", from: "2025-12-04", to: "2026-01-03" });
    expect(lastYearDates(TODAY)).toHaveLength(31);
  });
  it("2/29 は去年の 2/28 を中心に。3/1 は 2/29 の無い年の実際の日付で数える", () => {
    expect(lastYearWindow("2028-02-29")).toEqual({ center: "2027-02-28", from: "2027-02-13", to: "2027-03-15" });
    expect(lastYearWindow("2028-03-01")).toEqual({ center: "2027-03-01", from: "2027-02-14", to: "2027-03-16" });
    // 去年がうるう年なら 2/29 も窓の 1 日（実際の日付で 31 日）
    expect(lastYearDates("2025-03-01")).toContain("2024-02-29");
    expect(lastYearDates("2025-03-01")).toHaveLength(31);
  });
});

describe("比べ（等しいは下回る・上回るに入れない）", () => {
  it("sideOf の 5 つ", () => {
    expect([11.9, 12, 13, 15, 15.1].map((v) => sideOf(v, 12, 15))).toEqual(["below", "low", "inside", "high", "above"]);
  });
  it("確定の観測 11.5 は去年のいちばん低い 12.0 より低い。端の日は全部返す", () => {
    const c = ok(claim());
    expect([c.side, c.low.v, c.high.v, c.valueKind, c.guarantee]).toEqual(["below", 12, 15, "fixed", "observed"]);
    // 12.0 は i % 7 === 0 の日：12/4・12/11・12/18・12/25・1/1
    expect(c.low.dates).toEqual(["2025-12-04", "2025-12-11", "2025-12-18", "2025-12-25", "2026-01-01"]);
    expect(c.high.dates).toEqual(["2025-12-10", "2025-12-17", "2025-12-24", "2025-12-31"]);
    expect(c.series).toHaveLength(31);
    expect(c.series[0]).toEqual({ date: "2025-12-04", v: 12 });
    expect(c.gap).toEqual({ below: 0.5, above: null, soFarAbove: null });
  });
  it("ちょうど 12.0・15.0 は low・high（言葉は言わない側）", () => {
    expect(ok(claim(target(12))).side).toBe("low");
    expect(ok(claim(target(15))).side).toBe("high");
    expect(ok(claim(target(15.1))).side).toBe("above");
  });
  it("今日の値は表示の桁に丸めた値で比べる（今日のページの最高の札と同じ数。11.96 は 12.0 で等しい）", () => {
    const c = ok(claim(target(11.96)));
    expect([c.v, c.side]).toEqual([12, "low"]);
  });
});

describe("今日の値の種類", () => {
  it("予報の行：保証は予報、ここまでの観測を一緒に持つ", () => {
    const c = ok(claim(target(11, { type: "forecast" }), window(), 12.4));
    expect([c.guarantee, c.valueKind, c.v, c.soFar, c.side, c.soFarSide]).toEqual(["forecast", "fixed", 11, 12.4, "below", "inside"]);
    // 差は浮動小数の誤差を残さない（15.3 − 15.0 を 0.3000000000000007 にしない）
    expect(ok(claim(target(16.1, { type: "forecast" }), window(), 15.3)).gap).toEqual({ below: null, above: 1.1, soFarAbove: 0.3 });
  });
  it("ここまでの観測が予報に届いた（lower）：観測の値なので soFar は持たない", () => {
    const t = target(15.4, { type: "forecast", observed: { upTo: 13, max: { n: 12 } } } as unknown as Partial<WeatherRow>);
    const c = ok(claim(t, window(), 99));
    expect([c.guarantee, c.valueKind, c.soFarMark, c.soFar, c.side]).toEqual(["observed", "lower", true, null, "above"]);
  });
  it("今日の最高が無い・最低の主張・別の日は断る", () => {
    expect(claim(target(NaN)).kind).toBe("none");
    expect(lastYearMaxClaimOf({ today: TODAY, target: dayValueClaim(row(TODAY, 12), P, "min"), place: P, days: window() }).kind).toBe("none");
    expect(claim(target(12, {}, "2026-12-18"))).toMatchObject({ kind: "none", code: "target" });
  });
});

describe("断る（「どの日よりも」と言えない）", () => {
  it("去年の窓に行の無い日が 1 日でもあれば gap", () => {
    expect(claim(target(11.5), window((d, i) => (i === 20 ? { date: d, row: null, fixed: true, fetchedAt: FETCHED } : null)))).toMatchObject({ kind: "none", code: "gap" });
  });
  it("資料不足の日があれば gap（欠けた日の方が低かったかもしれない）", () => {
    const days = window((d, i) => (i === 3 ? { date: d, row: row(d, 9, { quality: { max: "insufficient" } }), fixed: true, fetchedAt: FETCHED } : null));
    expect(claim(target(11.5), days)).toMatchObject({ kind: "none", code: "gap" });
  });
  it("締めの前の速報の日があれば gap（最高は下限）", () => {
    const days = window((d, i) => (i === 5 ? { date: d, row: row(d, 13, { provider: "JMA-recent", quality: { max: "partial" } }), fixed: true, fetchedAt: FETCHED } : null));
    expect(claim(target(11.5), days)).toMatchObject({ kind: "none", code: "gap" });
  });
  it("0.1℃ の刻みでない去年の値は grid", () => {
    const days = window((d, i) => (i === 0 ? { date: d, row: row(d, 11.95), fixed: true, fetchedAt: FETCHED } : null));
    expect(claim(target(11.5), days)).toMatchObject({ kind: "none", code: "grid" });
  });
  it("日々の数・並び・入れ物の日がずれていれば days", () => {
    expect(claim(target(11.5), window().slice(1))).toMatchObject({ kind: "none", code: "days" });
    const ds = window();
    expect(claim(target(11.5), [ds[1]!, ds[0]!, ...ds.slice(2)])).toMatchObject({ kind: "none", code: "days" });
    const shifted = window((d, i) => (i === 2 ? { date: d, row: row("2024-12-06", 12), fixed: true, fetchedAt: FETCHED } : null));
    expect(claim(target(11.5), shifted)).toMatchObject({ kind: "none", code: "days" });
  });
  it("今日と去年の地点が違えば station", () => {
    expect(lastYearMaxClaimOf({ today: TODAY, target: dayValueClaim(row(TODAY, 11), "47662", "max"), place: P, days: window() })).toMatchObject({ kind: "none", code: "station" });
  });
});
