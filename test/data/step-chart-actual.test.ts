// 発表と実績の主役の図（StepChart、12/19 渡辺さんの札「予報が実績へ近づく線」）：実績を渡したときだけ、予報の階段を点線にし、
// 実績の実線・ずれの面・右の数を描く。実績は発表の種類ごと（府県＝日中の最高・朝の最低、週間＝日の最高・最低）で、取り違えない。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Slot } from "../../shared/forecastHistoryModel";
import { StepChart } from "../../src/ui/forecastHistory/StepChart";

const val = (v: number) => ({ s: "value", v, entry: {} }) as never;
const slot = (kind: Slot["kind"], at: string, max: number | null, min: number | null): Slot => ({
  key: `${kind}@${at}`,
  kind,
  at,
  regular: true,
  lead: 0,
  state: "ok",
  shown: null,
  copies: [],
  values: { weather: { s: "none", entry: {} }, popDay: null, ...(max == null ? {} : { max: val(max) }), ...(min == null ? {} : { min: val(min) }) } as never,
  changed: new Set(),
  failures: [],
});
const SLOTS = [slot("VPFW50", "2026-11-07T11:00:00+09:00", 27, 19), slot("VPFW50", "2026-11-08T11:00:00+09:00", 26, 17), slot("VPFD51", "2026-11-09T05:00:00+09:00", 23, null)];
const draw = (actual?: (k: Slot["kind"]) => { max: number | null; min: number | null }) =>
  renderToStaticMarkup(createElement(StepChart, { slots: SLOTS, day: "2026-11-09", focus: null, onScrub: () => {}, onSelect: () => {}, pop: "simple", actual }));
const count = (s: string, part: string) => s.split(part).length - 1;

describe("発表と実績の階段のグラフ：実績の線", () => {
  it("実績を渡さない（今日・先の日）ときは、実績の線・ずれの面・数を描かず、階段は実線のまま", () => {
    const s = draw();
    expect(s).not.toContain("data-actual");
    expect(s).not.toContain("data-miss");
    expect(s).not.toContain("stroke-dasharray=\"2 4\"");
    expect(s).not.toContain("実績とのずれ");
  });
  it("実績は発表の種類ごとの値で描く。右の数は、いちばん新しい発表の種類の値", () => {
    const s = draw((k) => (k === "VPFD51" ? { max: 20.3, min: null } : { max: 21, min: 11.2 }));
    // 最高：週間の区間と府県の区間に 1 本ずつ、最低：週間の区間だけ（府県は最低の予報が無い）。
    expect(count(s, 'data-actual="max"')).toBe(2);
    expect(count(s, 'data-actual="min"')).toBe(1);
    expect(s).toMatch(/data-actual-v="max".*?>20\.3</);
    expect(s).toMatch(/data-actual-v="min".*?>11\.2</);
    expect(s).toContain("点線＝予報");
  });
  it("実績の値が無い側は、線も数も描かない（無い値を 0 や線で見せない）", () => {
    const s = draw(() => ({ max: 20.3, min: null }));
    expect(s).not.toContain('data-actual="min"');
    expect(s).not.toContain('data-actual-v="min"');
  });
});
