// 空の読みもの「冬至」のシートの描き方：記事データの文が、節の順・目次・問い・補足・出典まで、抜けずに同じ字で出る。
// シートの枠（ModalSheet）は body への portal なので、ここでは中身だけを描く枠に置き換える（枠の動きは ModalSheet の試験が見る）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/ui/ModalSheet", () => ({
  ModalSheet: ({ title, children }: { title: string; children: unknown }) => createElement("div", { "data-title": title }, children as never),
}));
vi.mock("../../src/reading/reading.css", () => ({}));

const { ReadingSheet } = await import("../../src/reading/ReadingSheet");
const { TOJI } = await import("../../src/reading/toji");
const html = renderToStaticMarkup(createElement(ReadingSheet, { onClose: () => {} }));
const text = html.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"');
const count = (part: string) => html.split(part).length - 1;

describe("読み物のシート", () => {
  it("題と、6 つの節がこの順に（目次も同じ順）", () => {
    expect(text).toContain(TOJI.title);
    const order = TOJI.sections.map((s) => text.indexOf(s.title, text.indexOf("目次") + 2 + TOJI.sections.map((x) => x.theme + x.title).join("").length));
    expect(order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1]))).toBe(true);
    expect(TOJI.sections.map((s) => s.theme)).toEqual(["科学", "こよみ", "歴史", "季節", "文化", "くらし"]);
    expect(count('class="btn quiet rd-toc-item"')).toBe(6);
  });
  it("段落・問い・補足・出典の文が、どれも字のまま出る", () => {
    const all = [
      ...TOJI.intro.map((p) => p.text),
      ...TOJI.sections.flatMap((s) => s.blocks.flatMap((b) => ("text" in b ? [b.text] : b.k === "band" ? [b.label] : b.k === "table" ? [b.caption] : []))),
      ...TOJI.questions.flatMap((q) => [q.q, q.a]),
      ...TOJI.notes.map((n) => n.text),
      ...TOJI.sources.map((s) => s.name),
    ];
    expect(all.filter((t) => !text.includes(t))).toEqual([]);
  });
  it("表は 2 日・3 行、分けは 3 つ", () => {
    for (const r of TOJI.table.rows) for (const v of [r.rise, r.set, r.daylight]) expect(text).toContain(v);
    expect(count('<th scope="row">')).toBe(3);
    expect(text).toContain(`日の出${TOJI.table.split.morning} 分遅く`);
    expect(text).toContain(`昼の長さ${TOJI.table.split.day} 分短く`);
  });
  it("帯の模式図は 3 つ、読み上げの文つき。帯の位置は記事の数のまま", () => {
    expect(count('role="img"')).toBe(3);
    const bands = TOJI.sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "band" ? [b] : []));
    for (const b of bands) {
      expect(html).toContain(`aria-label="${b.speech}"`);
      expect(html).toContain(`left:${b.band.after[0]}%;width:${b.band.after[1] - b.band.after[0]}%`);
    }
  });
  it("問いの答えと、計算の補足・出典はたたむ", () => {
    expect(count('<details class="rd-q">')).toBe(TOJI.questions.length);
    expect(count('<details class="rd-fold">')).toBe(2);
  });
  it("出典の印は読み上げで「出典」、外のページは新しいタブで", () => {
    expect(html).toContain('aria-label="出典 N2、N9"');
    expect(count('target="_blank" rel="noopener noreferrer"')).toBe(TOJI.sources.filter((s) => s.url).length);
  });
});
