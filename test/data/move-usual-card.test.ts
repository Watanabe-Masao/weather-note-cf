// ふだんの動きの札（src/ui/forecastHistory/MoveUsual.tsx）：いちばん新しい発表が週間予報のときだけ、最高と一日の最低を分けて出す。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Slot } from "../../shared/forecastHistoryModel";
import { MoveUsual } from "../../src/ui/forecastHistory/MoveUsual";

const val = (v: number | null) => (v == null ? { s: "absent" } : { s: "value", v, entry: {} });
const slot = (o: { kind?: string; lead?: number; max?: number | null; min?: number | null } = {}) =>
  ({ key: "k", kind: o.kind ?? "VPFW50", lead: o.lead ?? 4, at: "2026-12-25T17:00:00+09:00", state: "ok", values: { max: val(o.max === undefined ? 13 : o.max), min: val(o.min === undefined ? 4 : o.min) } }) as unknown as Slot;
const draw = (s: Slot | null, station = "47893") => renderToStaticMarkup(createElement(MoveUsual, { slot: s, day: "2026-12-29", station })).replace(/\u200b/g, "");
const count = (s: string, part: string) => s.split(part).length - 1;

describe("ふだんの動きの札", () => {
  it("最高と一日の最低で、点は 10 個ずつ", () => {
    const h = draw(slot());
    expect(h).toContain("4日前の予報は、これまでどれくらい動いたか");
    expect(h).toContain("一日の最低");
    expect(count(h, "data-dot=")).toBe(20);
  });
  it("2 日前：最高は点、最低は「朝の最低」に替わることを言う", () => {
    const h = draw(slot({ lead: 2 }));
    expect(count(h, "data-dot=")).toBe(10);
    expect(h).toContain("次の発表からは「朝の最低」に替わります");
  });
  it("片方の値が無ければ、ある方だけ", () => {
    const h = draw(slot({ min: null }));
    expect(count(h, "data-dot=")).toBe(10);
    expect(h).not.toContain("これが最後です");
  });
  it("府県予報・発表なし・数えていない地点・値なしでは出さない", () => {
    expect(draw(slot({ kind: "VPFD51", lead: 1 }))).toBe("");
    expect(draw(slot({ kind: "VPFD51", lead: 2 }))).toBe("");
    expect(draw(null)).toBe("");
    expect(draw(slot(), "47662")).toBe("");
    expect(draw(slot({ max: null, min: null }))).toBe("");
  });
});
