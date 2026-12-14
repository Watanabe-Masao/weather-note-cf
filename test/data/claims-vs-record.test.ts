// 段2 工程2（移すだけ）：主張の型と、今ある関数からの変換（shared/claims）。同じ入力から作った主張の言葉（src/claimWords.ts）が、
// 今の出力の記録（test/data/current-output.json、#1010。移し間違いを見つける記録で正しさの証拠ではない）と同じになることを照らす。
// 正しさは、手で決めた答え（下の「独立の答え」）で別に確かめる。部品はまだ主張を使わない（工程3〜5 で 1 経路ずつ移す）。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dayClaims, dayValueClaim } from "../../shared/claims/day";
import { monthRainClaims, shownDirection, yearRainClaims } from "../../shared/claims/period";
import type { Claim } from "../../shared/claims/types";
import { addDays } from "../../shared/dates";
import { formatNumber } from "../../shared/numbers";
import { sameDatePairs } from "../../shared/prevYear";
import { claimDiffText } from "../../src/claimPeriodWords";
import { claimValueText, dayRainWord } from "../../src/claimWords";
import { pairsOf, pairsWithOnlyOf, statsOf, TILE_DIGITS } from "../../src/ui/MonthReview";
import { FIXED, storeWith } from "../support/store";
import { day, DAY_SCENES, MONTH_DAYS, MONTH_DAYS_B, MONTH_SCENES, monthRows, STATION, yearRows } from "../support/stage2Examples";

const record = JSON.parse(readFileSync("test/data/current-output.json", "utf8")) as Record<string, Record<string, Record<string, string>>>;
const D = TILE_DIGITS.rain;
const side = (cs: Claim[], s: "a" | "b" | "diff", partner?: string) => cs.find((c) => c.key.side === s && (!partner || c.key.partner === partner))!;

describe("実例 1：今日（ある日）の最高・最低・雨の主張は、今の出力と同じ言葉になる", () => {
  for (const [name, row, today] of DAY_SCENES) {
    it(name, () => {
      const rec = record["今日の最高最低雨"][name];
      const [mx, mn, rn] = dayClaims(row, STATION);
      const hl = `最高 ${claimValueText(mx, 1)}℃ 最低 ${claimValueText(mn, 1)}℃`;
      expect(hl).toBe(rec["ひと目の最高最低"]);
      expect(hl).toBe(rec["まとめの札"]);
      // 今日はレーダーの言葉が札の言葉の代わりに出る（部品の決まり）ので、量だけを照らす。
      const word = row.date === today ? null : dayRainWord(rn);
      if (word === null) expect(rec["ひと目の降水"].endsWith(` ${claimValueText(rn, 1)}mm`)).toBe(true);
      else expect(`降水 ${word ? `${word} ` : ""}${claimValueText(rn, 1)}mm`).toBe(rec["ひと目の降水"]);
    });
  }
});

describe("実例 2：月・年の雨の合計の主張は、今の出力と同じ言葉になる", () => {
  for (const [name, gap] of MONTH_SCENES) {
    it(name, () => {
      const store = storeWith(FIXED, monthRows(gap));
      const a = statsOf(store, STATION, MONTH_DAYS);
      const b = statsOf(store, STATION, MONTH_DAYS_B);
      const cs = monthRainClaims({ place: STATION, grain: "month", span: { a: { from: "2025-11-01", to: "2025-11-30" }, b: { from: MONTH_DAYS_B[0], to: MONTH_DAYS_B[29] } }, a, b, pair: pairsOf(store, STATION, MONTH_DAYS, MONTH_DAYS_B).rain, digits: D });
      const tile = record["月の雨の合計"][name]["タイルの雨"];
      expect(tile.startsWith(`雨 ${claimValueText(side(cs, "a"), D)}mm `)).toBe(true);
      expect(tile.endsWith(`・前年 ${claimDiffText(side(cs, "diff"), D)}`)).toBe(true);
    });
  }
  it("年（2/29 のある年）：暦の差がタイルの「前年」と同じ", () => {
    const store = storeWith(FIXED, yearRows());
    const days = Array.from({ length: 366 }, (_, i) => addDays("2024-01-01", i));
    const pd = sameDatePairs(days);
    const cs = yearRainClaims({ place: STATION, grain: "year", span: { a: { from: "2024-01-01", to: "2024-12-31" }, b: { from: "2023-01-01", to: "2023-12-31" } }, a: statsOf(store, STATION, days), b: statsOf(store, STATION, pd.prevDays), pair: pairsWithOnlyOf(store, STATION, pd.a, pd.b, pd.onlyA, pd.onlyB).rain, digits: D });
    const tile = record["月の雨の合計"]["年（2/29 のある年）"]["タイルの雨"];
    expect(tile.startsWith(`雨 ${claimValueText(side(cs, "a"), D)}mm `)).toBe(true);
    expect(tile.endsWith(`・前年 ${claimDiffText(side(cs, "diff", "calendar"), D)}`)).toBe(true);
  });
});

describe("独立の答え（手で決めた値。実装から写さない）", () => {
  it("月：11/14 が欠けると今年は下限 62.5（12.5×5）、組の差は 29 組で 62.5−48.0＝+14.5、向きは「より大きい」", () => {
    const store = storeWith(FIXED, monthRows("2025-11-14"));
    const cs = monthRainClaims({ place: STATION, grain: "month", span: { a: { from: "2025-11-01", to: "2025-11-30" }, b: { from: MONTH_DAYS_B[0], to: MONTH_DAYS_B[29] } }, a: statsOf(store, STATION, MONTH_DAYS), b: statsOf(store, STATION, MONTH_DAYS_B), pair: pairsOf(store, STATION, MONTH_DAYS, MONTH_DAYS_B).rain, digits: D });
    expect(side(cs, "a").value).toEqual({ kind: "lower", v: 62.5, unit: "mm" });
    expect(side(cs, "b").value).toEqual({ kind: "fixed", v: 48, unit: "mm" });
    const d = side(cs, "diff");
    expect([d.conds.pairs, d.conds.expectedPairs, d.conds.pairA, d.conds.pairB, d.answer?.dir]).toEqual([29, 30, 62.5, 48, ">"]);
  });
  it("年（R3-01 の例）：2024 年は 2/29 だけ 20mm、2023 年は 1/1 だけ 10mm。共通の日の差 −10.0（「より小さい」）、暦の差 +10.0（「より大きい」）", () => {
    const store = storeWith(FIXED, yearRows());
    const days = Array.from({ length: 366 }, (_, i) => addDays("2024-01-01", i));
    const pd = sameDatePairs(days);
    const cs = yearRainClaims({ place: STATION, grain: "year", span: { a: { from: "2024-01-01", to: "2024-12-31" }, b: { from: "2023-01-01", to: "2023-12-31" } }, a: statsOf(store, STATION, days), b: statsOf(store, STATION, pd.prevDays), pair: pairsWithOnlyOf(store, STATION, pd.a, pd.b, pd.onlyA, pd.onlyB).rain, digits: D });
    const common = side(cs, "diff", "common");
    const cal = side(cs, "diff", "calendar");
    expect([common.value.v, common.answer?.dir, claimDiffText(common, D)]).toEqual([-10, "<", "−10.0"]);
    expect([cal.value.v, cal.answer?.dir, cal.conds.onlyUsed]).toEqual([10, ">", ["2024-02-29"]]);
  });
  it("組の差が無いとき：読み込み中（undefined）と組が足りない（null）を分け、向きは不明で「—」", () => {
    const base = { place: STATION, grain: "month" as const, span: { a: { from: "x", to: "y" }, b: { from: "x", to: "y" } }, a: { rain: 1, q: {} }, b: { rain: 2, q: {} }, digits: D };
    const loading = side(monthRainClaims({ ...base, pair: undefined }), "diff");
    const short = side(monthRainClaims({ ...base, pair: null }), "diff");
    expect([loading.value.why, loading.answer?.dir, claimDiffText(loading, D)]).toEqual(["loading", "unknown", "—"]);
    expect([short.value.why, short.answer?.dir, claimDiffText(short, D)]).toEqual(["short", "unknown", "—"]);
  });
  it("下限 0 は「—」、下限は切り捨て（62.46 → 少なくとも 62.4）", () => {
    const one = (rain: number) => claimValueText(side(monthRainClaims({ place: STATION, grain: "month", span: { a: { from: "x", to: "y" }, b: { from: "x", to: "y" } }, a: { rain, q: { rain: { lower: true } } }, b: { rain: 0, q: {} }, pair: null, digits: D }), "a"), D);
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
