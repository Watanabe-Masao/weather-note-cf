// 条件は採用の印から（12/15 意味の鍵の再審査 計画の順 2、K2-05・MK-02・MK-08、R07・R10・R14。再審査 2 回目 K3-01・MK-03、実装計画 PR 1 の R01・R03・R04）。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { monthRainClaims, yearRainClaims } from "../../shared/claims/period";
import { planFor } from "../../shared/claims/plan";
import type { Claim } from "../../shared/claims/types";
import type { WeatherRow } from "../../shared/types";
import { type AggDay, aggregateOf, pairDiffWithOnlyOf } from "../../shared/wpe/publicPeriod";
import { pairsOf, statsOf } from "../../src/ui/MonthReview";
import { bandDayOf, rowIn } from "../../src/bandRow";
import { hoursOf, SUN_DAY } from "../../shared/timeBands";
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

describe("採否は演算から（12/15 再審査 2 回目 K3-01、実装計画の R01）", () => {
  // 11/1 に 2mm、11/2 に資料不足の 99mm、11/3 に 1mm。11/2 だけ確定前。合計は資料不足を外して下限 3mm。
  const ins = (date: string, rain: number, fixed: boolean): AggDay => ({ date, row: { ...row(date, rain), quality: { rain: "insufficient" } } as WeatherRow, fixed, fetchedAt: FETCHED });
  const days = [agg("2026-11-01", 2), ins("2026-11-02", 99, false), agg("2026-11-03", 1)];
  const r = aggregateOf("period.rainTotal", "47893", days, { from: "2026-11-01", to: "2026-11-04" }, { now: NOW });
  it("合計は下限 3mm", () => expect(r.result && "finding" in r.result ? [r.result.finding.claim.v, !!r.result.finding.lower?.length] : r.result).toEqual([3, true]));
  it("使った日は 11/1 と 11/3（資料不足の 11/2 は使っていない）", () => expect(r.adoption?.used.map((u) => u.date).join(",")).toBe("2026-11-01,2026-11-03"));
  it("使った日はどれも確定（確定前の 11/2 は使っていない）", () => expect(r.adoption?.used.map((u) => u.fixed)).toEqual([true, true]));
  it("外した日とわけ：11/2 は資料不足", () => expect(r.adoption?.excluded).toEqual([{ date: "2026-11-02", why: "資料不足" }]));
  it("系列の日の事実（facts）は今までの意味のまま（ほかの項目が使う）", () => expect(r.facts?.provisional).toEqual(["2026-11-02"]));

  // 月の集計（statsOf）の雨：同じ入力を店から。使った日と確定前の印が、演算の採否と同じ。
  const store = fakeStore({
    days: { "2026-11-01": row("2026-11-01", 2), "2026-11-02": { ...row("2026-11-02", 99), quality: { rain: "insufficient" } } as WeatherRow, "2026-11-03": row("2026-11-03", 1) },
    other: "ready",
    kind: "fixed",
    fetchedAt: FETCHED,
  });
  const fixedOf = store.getDay.bind(store);
  store.getDay = (st, d) => (d === "2026-11-02" ? { ...fixedOf(st, d), kind: "variable" } : fixedOf(st, d));
  const s = statsOf(store, "47893", ["2026-11-01", "2026-11-02", "2026-11-03"]);
  // 知らせで切れないように、1 つずつ小さな値で比べる。
  it("月の集計の雨：下限 3mm", () => expect([s.rain, !!s.q.rain?.lower]).toEqual([3, true]));
  it("月の集計の雨：使った日は 11/1 と 11/3", () => expect(s.usedDays.rain?.join(",")).toBe("2026-11-01,2026-11-03"));
  it("月の集計の雨：確定前の印なし", () => expect(String(!!s.q.rain?.prov)).toBe("false"));
  const plan = planFor("sameWeekday", ["2026-11-01", "2026-11-02", "2026-11-03"]);
  const a = monthRainClaims({ place: STATION, grain: "month", plan, a: s, b: { rain: null, q: {} }, pair: undefined })[0]!;
  it("雨の主張：使った日は 11/1 と 11/3", () => expect(a.conds.used?.days ?? "（期間の全部）").toBe("2026-11-01,2026-11-03"));
  it("雨の主張：確定前の印なし", () => expect(JSON.stringify(a.marks)).toBe("{}"));
});

describe("帯の値にしなかったわけ（12/15 再審査 2 回目 MK-03、実装計画の R03・R04）", () => {
  // 11/1 の昼過ぎの帯：最初の時刻に同じ時刻の行を 2 つ置く。2 つ目の日は資料不足の時刻を置く。
  const H = (date: string, edit: (n: number, r: WeatherRow) => WeatherRow[] = (_, r) => [r]) =>
    Array.from({ length: 24 }, (_, i) => i + 1).flatMap((n) => edit(n, { ...row(date, 0), n, temp: 10, sun: 0.5, humidity: 60, wind: 2, pressure: 1010 } as WeatherRow));
  const noonOf = (d: string) => hoursOf(SUN_DAY.bands(d, "47893").find((b) => b.id === "noon")!);
  const n1 = noonOf("2026-11-01")[0]!;
  const st = fakeStore({
    days: { "2026-11-01": row("2026-11-01", 9), "2026-11-02": row("2026-11-02", 9) },
    other: "ready",
    kind: "fixed",
    fetchedAt: FETCHED,
    hours: { "2026-11-01": H("2026-11-01", (n, r) => (n === n1 ? [r, { ...r, rain: 99 }] : [r])), "2026-11-02": H("2026-11-02", (n, r) => (n === noonOf("2026-11-02")[1] ? [{ ...r, quality: { rain: "insufficient" } } as WeatherRow] : [r])) },
  });
  const noon = new Set(["noon"] as never[]);
  it("同じ時刻が 2 つ：雨は値にせず、時刻とわけを残す", () => expect(bandDayOf(st, "47893", "2026-11-01", noon).missing.rain?.hours?.map((h) => `${h.hour}時:${h.why}`).join(",")).toBe(`${n1}時:同じ時刻が2つ`));
  it("資料不足の時刻：雨は値にせず、資料不足と残す。気温は値にする", () => {
    const b = bandDayOf(st, "47893", "2026-11-02", noon);
    expect([b.missing.rain?.hours, b.missing.temp, b.row?.temp]).toEqual([[{ hour: noonOf("2026-11-02")[1], why: "資料不足" }], undefined, 10]);
  });
  it("時間ごとの記録が無い日：どの項目もわけつきで値にしない", () => expect(bandDayOf(fakeStore({ days: { "2026-11-01": row("2026-11-01", 9) }, other: "ready", kind: "fixed", fetchedAt: FETCHED }), "47893", "2026-11-01", noon).missing.rain).toEqual({ why: "時間ごとの記録がまだ無い" }));
  it("rowIn は bandDayOf の行と同じ", () => expect(rowIn(st, "47893", "2026-11-02", noon)).toEqual(bandDayOf(st, "47893", "2026-11-02", noon).row));
});

describe("単独の採否と組の採否は別（実装計画の R02）", () => {
  // 2025/11 の 30 日と前年同曜日。A の 11/8 だけ雨が無い。B の 2024/11/9（11/8 の相手）は単独の合計に入り、組からは外れる。
  const store = storeWith(FIXED, monthRows("2025-11-08"));
  const plan = planFor("sameWeekday", MONTH_DAYS);
  const b = statsOf(store, STATION, plan.b);
  const pr = pairsOf(store, STATION, plan.a, plan.b);
  it("B の単独の使った日に 2024/11/9 が入る（30 日）", () => expect([b.usedDays.rain?.includes("2024-11-09"), b.usedDays.rain?.length]).toEqual([true, 30]));
  it("組の B の使った日に 2024/11/9 は入らない（29 組）", () => expect([pr.rain?.used.b.includes("2024-11-09"), pr.rain?.pairs]).toEqual([false, 29]));
});
