// 予報の履歴の発表の行（src/ui/forecastHistory/DayRows.tsx）：最高の欄は最高、最低の欄は最低（取り違えない）。
// 12/13 試験の在り方の外の審査 T1-05（P1）：最高の欄に v.min を渡しても、関わる試験が通っていた。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Slot, V } from "../../shared/forecastHistoryModel";
import { DayRows } from "../../src/ui/forecastHistory/DayRows";

const val = (v: number): V => ({ s: "value", v, entry: {} as never }) as V;
const slot = (o: Partial<Slot> = {}): Slot =>
  ({
    key: "VPFD51-2026-12-12T17:00", kind: "VPFD51", at: "2026-12-12T17:00:00+09:00", regular: true, lead: 1, state: "ok", shown: null, copies: [],
    values: { weather: { s: "absent" }, popDay: null, pop6: null, max: val(23), min: val(11), reliability: null },
    changed: new Set<string>(), failures: [], ...o,
  }) as Slot;
const temps = (s: Slot) =>
  renderToStaticMarkup(createElement(DayRows, { slots: [s], day: "2026-12-13", selected: null, onSelect: () => {} }))
    .match(/<span class="fh-drow-temp">(.*?)<\/span><\/span>/)?.[1]
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() ?? "（欄が無い）";

describe("予報の履歴の行の最高・最低", () => {
  it("同じ発表の最高 23・最低 11 を、その順に出す", () => {
    expect(temps(slot())).toBe("23 / 11");
  });
});
