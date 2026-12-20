// 統計の面の「日々の流れ」（StandFlow、12/20 見本 8）：線と面、「ふつう」の帯（shared/usual.ts の物差し）、目が止まる数。
// 値と物差しは呼ぶ側が渡す。ここは描き方の決まりだけを確かめる。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { usualOf, usualScaleAt } from "../../shared/usual";
import { type FlowDay, StandFlow } from "../../src/ui/StandFlow";

const count = (s: string, what: string) => s.split(what).length - 1;
const ST = "47893";
const day = (date: string, v: number | null, more: Partial<FlowDay> = {}): FlowDay => ({ date, v, ins: false, ahead: false, scale: usualScaleAt(ST, "max", date), word: v == null ? null : (usualOf(ST, "max", date, v)?.word ?? null), row: null, ...more });
const draw = (days: FlowDay[], self = days[days.length - 1].date) => renderToStaticMarkup(createElement(StandFlow, { days, self, selfName: "今日", name: "最高", station: ST, color: "red", label: "日々の流れ" }));

describe("日々の流れ（StandFlow）", () => {
  const days = [day("2026-11-04", 22), day("2026-11-05", 24.5), day("2026-11-06", 21, { ins: true }), day("2026-11-07", 19.1), day("2026-11-08", 20.5), day("2026-11-09", null), day("2026-11-10", 20)];
  const s = draw(days);
  it("帯は「ふつう」の物差しから 1 つ、中心の点線も 1 つ（平年の字は出さない）", () => {
    expect(count(s, "data-usual")).toBe(1);
    expect(count(s, "data-mid")).toBe(1);
    expect(s).toContain("ふつう（最近5年のこの時季）");
    expect(s).not.toContain("平年");
  });
  it("線は観測の日が続く所だけを結ぶ（資料不足・値の無い日で切る）。資料不足は点線の丸、1 日だけの日は点", () => {
    expect(count(s, "data-line")).toBe(2); // 11/4〜5 と 11/7〜8
    expect(count(s, 'data-pt="ins"')).toBe(1);
    expect(count(s, 'data-pt="lone"')).toBe(1); // 11/10（前の日が値なし）
  });
  it("数は この日・いちばん高い日・低い日 だけ（資料不足の日は数えない）", () => {
    expect(s).toContain('data-end="2026-11-05"');
    expect(s).toContain('data-end="2026-11-07"');
    expect(count(s, "data-end=")).toBe(2);
    expect(count(s, "data-self-v")).toBe(1);
    expect(s).toContain("20.0");
  });
  it("先の日（予報）は白抜きの点線の丸で、線につながない・高い日にも数えない", () => {
    const f = draw([...days, day("2026-11-11", 30, { ahead: true })], "2026-11-10");
    expect(count(f, 'data-pt="ahead"')).toBe(1);
    expect(count(f, "data-line")).toBe(2);
    expect(f).not.toContain('data-end="2026-11-11"');
  });
  it("物差しの無い値（平均気温）は帯なしで線だけ", () => {
    const n = draw(days.map((d) => ({ ...d, scale: null, word: null })));
    expect(count(n, "data-usual")).toBe(0);
    expect(count(n, "data-line")).toBe(2);
  });
  it("どの日にも押す所がある（触れるとその日）", () => {
    expect(count(s, 'class="fig-hit"')).toBe(days.length);
  });
});
