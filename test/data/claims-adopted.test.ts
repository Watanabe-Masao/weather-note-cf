// 条件は採用の印から（12/15 意味の鍵の再審査 計画の順 2、K2-05・MK-02・MK-08、R07・R10・R14）。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { monthRainClaims, yearRainClaims } from "../../shared/claims/period";
import { planFor } from "../../shared/claims/plan";
import type { Claim } from "../../shared/claims/types";
import type { WeatherRow } from "../../shared/types";
import { type AggDay, aggregateOf, pairDiffWithOnlyOf } from "../../shared/wpe/public";
import { pairsOf, statsOf } from "../../src/ui/MonthReview";
import { fakeStore, FIXED, storeWith } from "../support/store";
import { MONTH_DAYS, monthRows, STATION } from "../support/stage2Examples";

const NOW = "2026-12-07T10:00";
const FETCHED = Date.parse("2026-12-07T00:00:00Z");
const row = (date: string, rain: number | null): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 15, min: 5, rain, sun: 5 }) as WeatherRow;
const agg = (date: string, rain: number | null, fixed = true): AggDay => ({ date, row: row(date, rain), fixed, fetchedAt: FETCHED });
const diffOf = (cs: Claim[], partner = "sameWeekday") => cs.find((c) => c.key.side === "diff" && c.key.partner === partner)!;

describe("確定前の印は、値を使った日だけから（K2-05・R10）", () => {
  it("雨の値が欠けて使わなかった日だけが確定前なら、合計に確定前の日は無い", () => {
    const days = [agg("2026-11-01", 2), agg("2026-11-02", null, false), agg("2026-11-03", 1)];
    const r = aggregateOf("period.rainTotal", "47893", days, { from: "2026-11-01", to: "2026-11-04" }, { now: NOW });
    expect(r.facts?.provisional).toEqual([]);
    expect([r.facts?.fixed, r.facts?.excluded]).toEqual([["2026-11-01", "2026-11-03"], [{ date: "2026-11-02", why: "その項目の値が無い" }]]);
  });
});

describe("暦の差の確定前の印は、足した相手の無い日も（K2-05・R07）", () => {
  // 2024/2/19〜28 と前年の同じ日付はどれも確定。2/29（相手の無い日、20mm）だけが確定前。
  const ds = (from: string) => Array.from({ length: 10 }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
  const r = pairDiffWithOnlyOf("period.rainTotal", "47893", { a: ds("2024-02-19").map((d) => agg(d, 0)), b: ds("2023-02-19").map((d) => agg(d, 0)) }, { a: [agg("2024-02-29", 20, false)], b: [] }, { now: NOW }).result!;
  it("組の確定前の日は無く、相手の無い日の確定前の日は 2/29", () => expect("d" in r ? [r.used.provisional, r.only?.provisional] : r).toEqual([[], ["2024-02-29"]]));
  it("年の主張：暦の差には確定前の印、共通の日の差には付けない", () => {
    const days = [...ds("2024-02-19"), "2024-02-29"];
    const plan = planFor("calendar", days);
    const S = { rain: 20, q: {} };
    const cs = yearRainClaims({ place: STATION, grain: "year", plan, a: S, b: { rain: 0, q: {} }, pair: "d" in r ? r : null });
    expect(diffOf(cs, "common").marks).toEqual({});
    expect([diffOf(cs, "calendar").marks, diffOf(cs, "calendar").conds.provisional]).toEqual([{ provisional: true }, ["2024-02-29"]]);
  });
});

describe("入口が断ったのと、組が足りないのを分ける（MK-08・R10）", () => {
  // 取得の時刻が分からない日ばかり：集計の入口は使えないと断る。前は「組が足りない」と言っていた。
  const store = fakeStore({ days: monthRows(null), other: "ready", kind: "fixed", fetchedAt: null });
  const selB = planFor("sameWeekday", MONTH_DAYS).b;
  const pr = pairsOf(store, STATION, MONTH_DAYS, selB);
  it("組の差は無く、断ったわけが残る", () => expect([pr.rain, pr.short?.rain, typeof pr.refused?.rain?.why]).toEqual([null, undefined, "string"]));
  it("差の主張のわけは「断った」、条件に断ったわけ", () => {
    const c = diffOf(monthRainClaims({ place: STATION, grain: "month", plan: planFor("sameWeekday", MONTH_DAYS), a: statsOf(store, STATION, MONTH_DAYS), b: statsOf(store, STATION, selB), pair: pr.rain, short: pr.short?.rain, refused: pr.refused?.rain }));
    expect([c.value.why, c.conds.refused?.code]).toEqual(["refused", pr.refused?.rain?.code]);
  });
});

describe("単独の値の使った日は、集計が値を使った日（MK-02・R14）", () => {
  // 11/1 の雨が欠けた月：今年の単独の値は 11/2〜30 を使う。差の組（11/1 の組を外す）と同じ日だが、組から借りずに集計から持つ。
  const store = storeWith(FIXED, monthRows("2025-11-01"));
  const plan = planFor("sameWeekday", MONTH_DAYS);
  const cs = monthRainClaims({ place: STATION, grain: "month", plan, a: statsOf(store, STATION, plan.a), b: statsOf(store, STATION, plan.b), pair: null });
  it("今年は 11/2〜30、前年は 30 日全部（前年の側は欠けていない）", () =>
    expect([cs[0]!.conds.used, cs[1]!.conds.used]).toEqual([{ from: "2025-11-02", to: "2025-11-30" }, { from: plan.b[0], to: plan.b[29] }]));
});
