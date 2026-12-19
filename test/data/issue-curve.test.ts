// 発表と実績の主役の図（IssueCurve、12/19 渡辺さんの札「予報が実績へ近づく線」）：予報は点線の階段、実績は渡したときだけ実線と面と数。
// 実績は発表の種類ごと（府県＝日中の最高・朝の最低、週間＝日の最高・最低）で、取り違えない。無い値は線にも数にもしない。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Slot } from "../../shared/forecastHistoryModel";
import { IssueCurve } from "../../src/ui/forecastHistory/IssueCurve";

const val = (v: number) => ({ s: "value", v, entry: {} }) as never;
const slot = (kind: Slot["kind"], at: string, lead: number, max: number | null, min: number | null, popDay: number | null = null): Slot => ({
  key: `${kind}@${at}`,
  kind,
  at,
  regular: true,
  lead,
  state: "ok",
  shown: null,
  copies: [],
  values: { weather: { s: "none", entry: {} }, popDay: popDay == null ? null : val(popDay), ...(max == null ? {} : { max: val(max) }), ...(min == null ? {} : { min: val(min) }) } as never,
  changed: new Set(),
  failures: [],
});
const SLOTS = [slot("VPFW50", "2026-11-07T11:00:00+09:00", 2, 27, 19, 50), slot("VPFW50", "2026-11-08T11:00:00+09:00", 1, 26, 17, 30), slot("VPFD51", "2026-11-09T05:00:00+09:00", 0, 23, null)];
const draw = (actual?: (k: Slot["kind"]) => { max: number | null; min: number | null }, slots = SLOTS) => renderToStaticMarkup(createElement(IssueCurve, { slots, actual, label: "x" }));
const count = (s: string, part: string) => s.split(part).length - 1;

describe("発表と実績の主役の図（IssueCurve）", () => {
  it("実績を渡さない（今日・先の日）ときは、予報の線と始め・いちばん新しい数だけ。実績の線・面・数は描かない", () => {
    const s = draw();
    expect(s).not.toContain("data-actual");
    expect(s).not.toContain("data-miss");
    expect(s).not.toContain("実績");
    expect(s).toMatch(/data-first="max"[^>]*>27\.0</);
    expect(s).toMatch(/data-last="max"[^>]*>23\.0</);
    expect(s).toMatch(/data-last="min"[^>]*>17\.0</);
  });
  it("種類が変わる所で線を切り、実績は種類ごとの値で引く。右の数は、いちばん新しい発表の種類の値", () => {
    const s = draw((k) => (k === "VPFD51" ? { max: 20.3, min: null } : { max: 21, min: 11.2 }));
    expect(count(s, 'data-forecast="max"')).toBe(2);
    expect(count(s, 'data-actual="max"')).toBe(2);
    expect(count(s, 'data-actual="min"')).toBe(1);
    expect(s).toMatch(/data-actual-v="max"[^>]*>20\.3</);
    expect(s).toMatch(/data-actual-v="min"[^>]*>11\.2</);
  });
  it("実績の値が無い側は、線も面も数も描かない", () => {
    const s = draw(() => ({ max: 20.3, min: null }));
    expect(s).not.toContain('data-actual="min"');
    expect(s).not.toContain('data-miss="min"');
    expect(s).not.toContain('data-actual-v="min"');
  });
  it("降水確率は階段の線で、数は始めと変わった所。実績の雨の量は渡したときだけ右に書く", () => {
    const s = draw(undefined);
    expect(s).toMatch(/data-pop="0"[^>]*>50(<!-- -->)?%</);
    expect(s).toMatch(/data-pop="1"[^>]*>30(<!-- -->)?%</);
    expect(count(s, "data-pop-run")).toBe(1);
    expect(s).not.toContain("data-rain-actual");
    const past = renderToStaticMarkup(createElement(IssueCurve, { slots: SLOTS, rain: 0, label: "x" }));
    expect(past).toMatch(/data-rain-actual[^>]*>0\.0(<!-- -->)?mm</);
  });
  it("値のある発表が 1 つも無ければ、何も描かない", () => {
    expect(draw(undefined, [{ ...SLOTS[0], values: null }])).toBe("");
  });
});
