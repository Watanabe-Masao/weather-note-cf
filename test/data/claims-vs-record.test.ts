// 主張の型と、今ある関数からの変換（shared/claims）の正しさを、手で決めた答えで確かめる（段2 工程2）。
// 前は前半で、主張の言葉と移す前の出力の記録（current-output.json）を照らしていた（移し間違いを見つける足場で、証拠ではない）。
// 段2 の移し替えが済んだので、記録と前半は消した（12/14 渡辺さん、段2 の試験の見直し D）。
import { describe, expect, it } from "vitest";
import { dayClaims, dayValueClaim } from "../../shared/claims/day";
import { monthRainClaims, shownDirection, yearRainClaims } from "../../shared/claims/period";
import { planOf } from "../../shared/claims/plan";
import type { Claim } from "../../shared/claims/types";
import { addDays } from "../../shared/dates";
import { formatNumber } from "../../shared/numbers";
import { sameDatePairs } from "../../shared/prevYear";
import { claimDiffText } from "../../src/claimPeriodWords";
import { claimValueText } from "../../src/claimWords";
import { dayRainWord } from "../support/rainSeenText";
import { pairsOf, pairsWithOnlyOf, statsOf, TILE_DIGITS } from "../../src/ui/MonthReview";
import { FIXED, storeWith } from "../support/store";
import { day, MONTH_DAYS, MONTH_DAYS_B, monthRows, STATION, yearRows } from "../support/stage2Examples";

const D = TILE_DIGITS.rain;
const side = (cs: Claim[], s: "a" | "b" | "diff", partner?: string) =>
  cs.find((c) => (s === "diff" ? c.key.side === "diff" && (!partner || c.key.partner === partner) : c.role?.side === s))!;
const MONTH_PLAN = planOf({ partner: "sameWeekday", a: MONTH_DAYS, b: MONTH_DAYS_B });

describe("独立の答え（手で決めた値。実装から写さない）", () => {
  it("月：11/14 が欠けると今年は下限 62.5（12.5×5）、組の差は 29 組で 62.5−48.0＝+14.5、向きは「より大きい」", () => {
    const store = storeWith(FIXED, monthRows("2025-11-14"));
    const cs = monthRainClaims({ place: STATION, grain: "month", plan: MONTH_PLAN, a: statsOf(store, STATION, MONTH_DAYS), b: statsOf(store, STATION, MONTH_DAYS_B), pair: pairsOf(store, STATION, MONTH_DAYS, MONTH_DAYS_B).rain });
    expect(side(cs, "a").value).toEqual({ kind: "lower", v: 62.5, unit: "mm" });
    expect(side(cs, "b").value).toEqual({ kind: "fixed", v: 48, unit: "mm" });
    const d = side(cs, "diff");
    expect([d.conds.pairs, d.conds.expectedPairs, d.conds.pairA, d.conds.pairB, d.answer?.dir]).toEqual([29, 30, 62.5, 48, ">"]);
  });
  it("年（R3-01 の例）：2024 年は 2/29 だけ 20mm、2023 年は 1/1 だけ 10mm。共通の日の差 −10.0（「より小さい」）、暦の差 +10.0（「より大きい」）", () => {
    const store = storeWith(FIXED, yearRows());
    const days = Array.from({ length: 366 }, (_, i) => addDays("2024-01-01", i));
    const pd = sameDatePairs(days);
    const cs = yearRainClaims({ place: STATION, grain: "year", plan: planOf({ partner: "calendar", a: pd.a, b: pd.b, onlyA: pd.onlyA, onlyB: pd.onlyB }), a: statsOf(store, STATION, days), b: statsOf(store, STATION, pd.prevDays), pair: pairsWithOnlyOf(store, STATION, pd.a, pd.b, pd.onlyA, pd.onlyB).rain });
    const common = side(cs, "diff", "common");
    const cal = side(cs, "diff", "calendar");
    expect([common.value.v, common.answer?.dir, claimDiffText(common, D)]).toEqual([-10, "<", "−10.0"]);
    expect([cal.value.v, cal.answer?.dir, cal.conds.onlyUsed]).toEqual([10, ">", ["2024-02-29"]]);
    // 使った組（B2、MK-02）：共通の日の差も暦の差も、組は 2/29 を除く 365 日（2/29 は相手の無い日として onlyUsed に）。
    expect([common.conds.used, cal.conds.used]).toEqual([{ from: "2024-01-01", to: "2024-12-31", days: "2024-01-01..2024-02-28,2024-03-01..2024-12-31" }, { from: "2024-01-01", to: "2024-12-31", days: "2024-01-01..2024-02-28,2024-03-01..2024-12-31" }]);
  });
  it("組の差が無いとき：読み込み中（undefined）と組が足りない（null）を分け、向きは不明で「—」", () => {
    const base = { place: STATION, grain: "month" as const, plan: MONTH_PLAN, a: { rain: 1, q: {} }, b: { rain: 2, q: {} } };
    const loading = side(monthRainClaims({ ...base, pair: undefined }), "diff");
    const short = side(monthRainClaims({ ...base, pair: null }), "diff");
    expect([loading.value.why, loading.answer?.dir, claimDiffText(loading, D)]).toEqual(["loading", "unknown", "—"]);
    expect([short.value.why, short.answer?.dir, claimDiffText(short, D)]).toEqual(["short", "unknown", "—"]);
  });
  it("下限 0 は「—」、下限は切り捨て（62.46 → 少なくとも 62.4）", () => {
    const one = (rain: number) => claimValueText(side(monthRainClaims({ place: STATION, grain: "month", plan: MONTH_PLAN, a: { rain, q: { rain: { lower: true } } }, b: { rain: 0, q: {} }, pair: null }), "a"), D);
    expect([one(0), one(62.46)]).toEqual(["—", "少なくとも 62.4"]);
  });
  it("向きは見せる桁の差（N9）：22.14 と 22.06 は 22.1 と 22.1 で「同じ」", () => {
    expect([shownDirection(22.14, 22.06, 1), shownDirection(22.16, 22.06, 1), shownDirection(22.0, 22.16, 1)]).toEqual(["=", ">", "<"]);
  });
  it("日：印は項目ごと。予報の行は予報、資料不足・現象なしはその項目だけ。予報の 0 に現象なしの印を付けない", () => {
    const r = day("2026-11-10", "actual", 20, 10, 0, { quality: { rain: "none", min: "insufficient" } });
    const [mx, mn, rn] = dayClaims(r, STATION);
    expect([mx.marks, mn.marks, rn.marks]).toEqual([{}, { insufficient: true }, { noPhenomenon: true }]);
    expect(dayRainWord(rn)).toBe("雨なし");
    const f = dayValueClaim(day("2026-12-14", "forecast", 20, 10, 0, { quality: { rain: "none" } }), STATION, "rain");
    expect([f.marks, f.guarantee, dayRainWord(f)]).toEqual([{ forecast: true }, "forecast", ""]);
    const miss = dayValueClaim(day("2026-11-10", "actual", null as never, 10, 0, { quality: { max: "insufficient" } }), STATION, "max");
    expect([miss.value, claimValueText(miss, 1)]).toEqual([{ kind: "unknown", v: null, unit: "℃", why: "insufficient" }, "—"]);
    expect(formatNumber(20, 1)).toBe("20.0");
  });
});
