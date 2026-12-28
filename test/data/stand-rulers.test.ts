// 統計のものさしの図（StandRulers、12/20）：同じ日を、範囲のものさしと平年のものさしで測って並べる。行の無いものは描かない。
// 先の日（予報）は白抜きの点。値が無い日は、この日の線も点も数も描かない（ものさしだけ）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type RulerRow, StandRulers } from "../../src/ui/StandRulers";

const ROWS: RulerRow[] = [
  { key: "7", name: "この1週間", count: "6日の中で", lo: 20, q1: 20.5, median: 21.3, q3: 23.4, hi: 24.8, say: "いちばん低い" },
  { key: "normal", name: "平年のこの時季", count: "", lo: 16.6, q1: 18, median: 20, q3: 22, hi: 23.4, say: "ふつう", normal: true },
];
const draw = (props: Partial<Parameters<typeof StandRulers>[0]> = {}) => renderToStaticMarkup(createElement(StandRulers, { rows: ROWS, v: 20, forecast: false, color: "red", label: "x", ...props }));
const count = (s: string, part: string) => s.split(part).length - 1;

describe("統計のものさしの図（StandRulers）", () => {
  it("行ごとに帯と真ん中の印、右に言葉。この日の点は行の数だけ、縦の線は 1 本（字をまたぐ所だけ切れる）、数は 1 つ", () => {
    const s = draw();
    expect(count(s, "data-ruler=")).toBe(2);
    expect(count(s, "data-box")).toBe(2);
    expect(count(s, "data-self=\"")).toBe(2);
    expect(new Set([...s.matchAll(/data-self-line="true" x1="([^"]+)"/g)].map((m) => m[1])).size).toBe(1);
    expect(s).toMatch(/data-self-v[^>]*>20\.0(<!-- -->)?℃</);
    expect(s).toMatch(/data-count[^>]*>6日の中で</);
    expect(s).toMatch(/data-say[^>]*>いちばん低い</);
    expect(count(s, "data-count")).toBe(1);
    expect(s).toContain("ふつう");
  });
  it("平年の行は点線の枠（範囲の行の帯と作りが違う）", () => {
    const s = draw();
    expect(count(s, 'class="stand-box-normal"')).toBe(1);
    expect(count(s, 'class="fig-band"')).toBe(1);
  });
  it("先の日（予報）の点は白抜き", () => {
    expect(count(draw({ forecast: true }), 'class="fig-hollow"')).toBe(2);
    expect(draw()).not.toContain('class="fig-hollow"');
  });
  it("この日の値が無ければ、線・点・数を描かない。行が無ければ何も描かない", () => {
    const s = draw({ v: null, rows: ROWS.map((r) => ({ ...r, say: null })) });
    expect(s).not.toContain("data-self");
    expect(s).not.toContain("data-say");
    expect(count(s, "data-box")).toBe(2);
    expect(draw({ rows: [] })).toBe("");
  });
});
