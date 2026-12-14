// @vitest-environment jsdom
// 月初・元日の概要（12/15 意味の鍵の再審査 K2-01、#1060 の回帰）。毎月 1 日の当月と元日の当年は、終わった日がまだ無い。
// 空の集まりは鍵にしない（setOf は断る。それは保つ）ので、親が先に「まだ終わった日がありません」を返す。数のタイルは出さない。
// 前は、主張を作る所で空の集まりを断る例外が出て、案内まで届かなかった。答えは手で書いた。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { MonthReview } from "../../src/ui/MonthReview";
import { YearReview } from "../../src/ui/YearReview";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { day, STATION } from "../support/stage2Examples";

const noop = () => undefined;
const rows = (ds: [string, number][]): Record<string, WeatherRow> => Object.fromEntries(ds.map(([d, rain]) => [d, day(d, "actual", 10, 2, rain)]));
const month = (m: string, today: string, data: Record<string, WeatherRow> = {}) => renderPart(MonthReview, { store: storeWith(FIXED, data), station: STATION, month: m, today, onClose: noop });
const year = (y: string, today: string, data: Record<string, WeatherRow> = {}) => renderPart(YearReview, { store: storeWith(FIXED, data), station: STATION, year: y, today, onClose: noop, onMonth: noop });
const tile = (t: string) => t.match(/雨 ((?:少なくとも )?[\d.—]+)mm \S+・前年 (\S+)/)?.slice(1, 3) ?? null;

describe("終わった日が無いときは案内だけ（数のタイルを出さない）", () => {
  it("12/1 に 12 月を開く", () => {
    const t = month("2026-12", "2026-12-01");
    expect([t.includes("2026年12月は、まだ終わった日がありません。"), tile(t)]).toEqual([true, null]);
  });
  it("1/1 に 1 月を開く", () => expect(month("2026-01", "2026-01-01").includes("まだ終わった日がありません。")).toBe(true));
  it("1/1 に今年を開く", () => {
    const t = year("2026", "2026-01-01");
    expect([t.includes("2026年は、まだ終わった日がありません。"), tile(t)]).toEqual([true, null]);
  });
});

describe("終わった日があれば、今までどおり", () => {
  it("1/1 に前の月（12 月）と前の年（2025 年）を開くと案内は出ない", () => {
    expect(month("2025-12", "2026-01-01").includes("まだ終わった日がありません")).toBe(false);
    expect(year("2025", "2026-01-01").includes("まだ終わった日がありません")).toBe(false);
  });
  it("1/2 に 1 月を開くと 1 日分：今年の雨 3.0mm、前年の差は組が足りず「—」（0 mm と言わない）", () => {
    const t = month("2026-01", "2026-01-02", rows([["2026-01-01", 3], ["2025-01-02", 1]]));
    expect([t.includes("まだ終わった日がありません"), tile(t)]).toEqual([false, ["3.0", "—"]]);
  });
});
