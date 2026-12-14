// @vitest-environment jsdom
// 段2 工程4（移すだけ）：月・年の概要の雨のタイルが、雨の合計の主張（shared/claims/period.ts）を描く所の、親の側の試験
// （設計 第5版 5 章：親が別の側・相手の主張を渡す変更を、子の変更と別に試す）。答えは手で書いた。
// 月：2025/11 は 7 日おきに 12.5mm（1・8・15・22・29 日）、11/14 は雨の値が欠け → 今年は少なくとも 62.5mm。
//     前年同曜日（2024/11/2〜12/1）は 5 日おきに 8.0mm の 6 日で 48.0mm。11/14 の相手（2024/11/15、14 番目）は雨 0 なので、
//     その組を外した 29 組でも前年は 48.0。差は 62.5 − 48.0 ＝ +14.5（29日で）。
// 年：2024 年は 2/29 だけ 20mm、2023 年は 1/1 だけ 10mm（設計 R3-01 の例）。タイルの前年は暦の差 +10.0（共通の日の差 −10.0 ではない）。
import { describe, expect, it } from "vitest";
import { MonthReview } from "../../src/ui/MonthReview";
import { YearReview } from "../../src/ui/YearReview";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { MONTH, monthRows, STATION, yearRows } from "../support/stage2Examples";

const noop = () => undefined;
const tile = (t: string) => t.match(/雨 (少なくとも )?[\d.—]+mm (少なくとも )?\S+・前年 \S+/)?.[0];

describe("雨のタイルは雨の合計の主張を描く（親の側）", () => {
  it("月：今年の側の値（少なくとも 62.5mm）と、組の差 +14.5（29日で）", () => {
    const t = tile(renderPart(MonthReview, { store: storeWith(FIXED, monthRows("2025-11-14")), station: STATION, month: MONTH, today: "2026-12-13", onClose: noop }));
    expect(t?.match(/^雨 ((?:少なくとも )?[\d.—]+)mm/)?.[1]).toBe("少なくとも 62.5");
    expect(t?.match(/前年 (\S+)$/)?.[1]).toBe("+14.5（29日で）");
  });
  it("年：前年は暦の差 +10.0（2/29 を足す。共通の日だけの差ではない）", () => {
    const t = tile(renderPart(YearReview, { store: storeWith(FIXED, yearRows()), station: STATION, year: "2024", today: "2026-12-13", onClose: noop, onMonth: noop }));
    expect(t?.match(/前年 (\S+)$/)?.[1]).toBe("+10.0");
  });
});
