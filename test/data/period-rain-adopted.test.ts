// @vitest-environment jsdom
// 条件 1 の守りを、画面が今使う道に（12/15 再審査 3 回目 K4-03）：雨の入口（periodRainOf）と月の親を通す。
// 前は、演算の採否の試験（claims-adopted）が演算の答えと前の入口だけを見ていたので、雨の入口の採否を前の形（系列の日の事実）に戻しても通った。
// 入力は実装計画 R01：2026/11/1 に 2mm、11/2 に資料不足の 99mm（この日だけ確定前）、11/3 に 1mm。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { planFor } from "../../shared/claims/plan";
import { periodRainOf } from "../../shared/claims/periodRain";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../../src/data/store";
import { rainInputOf } from "../../src/periodRainInput";
import { MonthReview } from "../../src/ui/MonthReview";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { day, STATION } from "../support/stage2Examples";

const D = ["2026-11-01", "2026-11-02", "2026-11-03"];
const ins = (r: WeatherRow) => ({ ...r, quality: { ...(r.quality as object), rain: "insufficient" } }) as WeatherRow;
/** 11 月と前年同曜日の店。provisional の日だけ確定前（kind variable）。 */
const storeOf = (rain: Record<string, WeatherRow>, provisional: string[]): WeatherStore => {
  const rows: Record<string, WeatherRow> = {};
  for (let x = "2026-11-01"; x <= "2026-11-30"; x = addDays(x, 1)) rows[x] = day(x, "actual", 18, 10, 0);
  for (let x = "2025-11-01"; x <= "2025-12-05"; x = addDays(x, 1)) rows[x] = day(x, "actual", 18, 10, 0);
  const store = storeWith(FIXED, { ...rows, ...rain });
  const orig = store.getDay.bind(store);
  (store as { getDay: typeof store.getDay }).getDay = ((s: string, d: string) => {
    const v = orig(s, d);
    return provisional.includes(d) ? { ...v, kind: "variable" } : v;
  }) as never;
  return store;
};
const R01 = { [D[0]!]: day(D[0]!, "actual", 10, 2, 2), [D[1]!]: ins(day(D[1]!, "actual", 10, 2, 99)), [D[2]!]: day(D[2]!, "actual", 10, 2, 1) };
const claimOf = (store: WeatherStore) => {
  const plan = planFor("sameWeekday", D);
  return periodRainOf({ place: STATION, grain: "month", plan }, rainInputOf(store, STATION, plan)).claims[0]!;
};

describe("雨の入口：使った日と確定前の印は、演算が実際に使った日から（K4-03、R01）", () => {
  const c = claimOf(storeOf(R01, [D[1]!]));
  it("値は下限 3mm", () => expect([c.value.kind, c.value.v]).toEqual(["lower", 3]));
  it("使った日は 11/1 と 11/3（資料不足で外した 11/2 は入らない）", () => expect(c.conds.used?.days).toBe("2026-11-01,2026-11-03"));
  it("確定前の印は付かない（確定前の 11/2 は使っていない）", () => expect(c.marks.provisional ?? false).toBe(false));
  it("使った日が確定前なら、印が付く（11/1 を確定前に）", () => expect(claimOf(storeOf(R01, [D[0]!])).marks.provisional ?? false).toBe(true));
});

describe("月の親：雨のタイル（K4-03）", () => {
  it("11 月全日（11/2 は資料不足の 99mm、ほかは 2・1・0mm）のタイルは「少なくとも 3.0mm」", () => {
    const store = storeOf(R01, [D[1]!]);
    const text = renderPart(MonthReview, { store, station: STATION, month: "2026-11", today: "2026-12-05", onClose: () => undefined }, null, (b) => [...b.querySelectorAll<HTMLElement>(".month-tile")].find((x) => x.textContent?.startsWith("雨"))?.textContent ?? "");
    expect(/^雨(少なくとも [\d.]+mm)/.exec(text)?.[1]).toBe("少なくとも 3.0mm");
  });
});
