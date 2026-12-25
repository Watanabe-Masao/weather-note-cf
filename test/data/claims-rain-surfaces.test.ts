// @vitest-environment jsdom
// 雨のタイル・AI に渡す数が、同じ雨の主張と同じ組でそろえた差から言う（12/14 意味の鍵の独立審査 計画 C3、T34・T36）。答えは手で書いた。
// 入力は月の実例（stage2Examples）：2025/11 は 1・8・15・22・29 日に 12.5mm、11/30 は雨の値が欠け。前年同曜日は 6 日に 8.0mm。
// 11/30 の組を外した 29 組で、今年 62.5・前年 48.0、差 +14.5（29日で）。
import { describe, expect, it } from "vitest";
import { monthRainClaims } from "../../shared/claims/period";
import { planOf } from "../../shared/claims/plan";
import type { Claim } from "../../shared/claims/types";
import { sameWeekdayBack } from "../../shared/prevYear";
import { claimDiffText } from "../support/signedText";
import { reviewWireOf } from "../../src/monthWire";
import { pairsOf, statsOf } from "../../src/monthStats";
import { Tile } from "../../src/ui/month/MonthTile";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { MONTH, MONTH_DAYS, monthRows, STATION } from "../support/stage2Examples";

const store = storeWith(FIXED, monthRows("2025-11-30"));
const selB = MONTH_DAYS.map(sameWeekdayBack);
const plan = planOf({ partner: "sameWeekday", a: MONTH_DAYS, b: selB });
const a = statsOf(store, STATION, MONTH_DAYS);
const b = statsOf(store, STATION, selB);
const pr = pairsOf(store, STATION, plan.a, plan.b);
const claims = monthRainClaims({ place: STATION, grain: "month", plan, a, b, pair: pr.rain, short: pr.short?.rain });
const diff = claims.find((c) => c.key.side === "diff")!;

describe("同じ組の差を、タイルの文字と AI に渡す数が使う（T34）", () => {
  it("主張の差：今年 62.5・前年 48.0・29 組、文字は +14.5（29日で）", () => {
    expect([diff.conds.pairA, diff.conds.pairB, diff.conds.pairs, claimDiffText(diff, 1)]).toEqual([62.5, 48, 29, "+14.5（29日で）"]);
  });
  it("AI に渡す雨の比べも同じ組（62.5 と 48.0、29／30 日）", () => {
    const w = reviewWireOf({ month: MONTH, sel: MONTH_DAYS, a, b, pr, recent: undefined, standouts: [], rainDiff: diff });
    expect(w?.rain && "pair" in w.rain ? w.rain.pair : null).toEqual({ a: 62.5, b: 48, days: 29, of: 30 });
  });
});

describe("主張があれば、タイルの差は主張だけから（T36）", () => {
  // 差がまだ読み込み中の主張を渡す。今年・前年の値はある（印の無い値どうしなら差を作れてしまう）。
  const as = (why: "loading" | "short"): Claim => ({ ...diff, value: { kind: "unknown", v: null, unit: "mm", why }, conds: {} });
  const loading = as("loading");
  // 欠けの無い月の今年・前年（62.5 と 48.0。印の無い値どうしなら +14.5 が作れる）。
  const full = storeWith(FIXED, monthRows(null));
  const [fa, fb] = [statsOf(full, STATION, MONTH_DAYS), statsOf(full, STATION, selB)];
  const tile = (d: Claim) => renderPart(Tile, { name: "雨", a: fa, b: fb, k: "rain", unit: "mm", digits: 1, color: "#000", claims: { a: claims[0]!, diff: d } });
  it("読み込み中の差は「—」（値どうしの差 +14.5 を作らない）", () => expect(tile(loading).match(/前年 (\S+)/)?.[1]).toBe("—"));
  it("組が足りない差も「—」", () => expect(tile(as("short")).match(/前年 (\S+)/)?.[1]).toBe("—"));
});
