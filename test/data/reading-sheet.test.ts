// 空の読みもの「冬至」のシートの描き方：記事データの文が、節の順・目次・問い・補足・出典まで、抜けずに同じ字で出る。
// シートの枠（ModalSheet）は body への portal なので、ここでは中身だけを描く枠に置き換える（枠の動きは ModalSheet の試験が見る）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/ui/ModalSheet", () => ({
  useSheetClose: () => () => {},
  ModalSheet: ({ title, children }: { title: string; children: unknown }) => createElement("div", { "data-title": title }, children as never),
}));
vi.mock("../../src/reading/reading.css", () => ({}));

const { ReadingSheet, refsInParagraph } = await import("../../src/reading/ReadingSheet");
const { TOJI, refsOf, sentencesOf } = await import("../../src/reading/toji");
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
  it("文・図の字・問い・補足・出典が、どれも字のまま出る", () => {
    const all = [
      ...sentencesOf().map((x) => x.text),
      ...TOJI.sections.flatMap((s) => s.blocks.flatMap((b) => (b.k === "h3" || b.k === "caption" ? [b.text] : b.k === "band" ? [b.label] : []))),
      ...TOJI.questions.flatMap((q) => [q.q, q.a]),
      ...TOJI.sources.map((s) => s.name),
    ];
    expect(all.filter((t) => !text.includes(t))).toEqual([]);
  });
  it("時刻の表と分けは置かない（記事は仕組み、数は札）", () => {
    expect(count("<table")).toBe(0);
    expect(count("rd-delta")).toBe(0);
  });
  it("出典の印は文の終わりの字と組に（説明・受け取り・仕様の文には付かない。計算だけの段落は終わりに 1 つ）", () => {
    const want = new Map<string, readonly string[]>();
    for (const b of TOJI.sections.flatMap((s) => s.blocks)) if (b.k === "p") for (const [id, r] of refsInParagraph(b.s)) want.set(id, r);
    // 節の締めの一文（lead）は印を持たず、句読点で区切った塊（Phrases）で出す。字は同じ。
    const leads = new Set(TOJI.sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "lead" ? [b.s.id] : [])));
    for (const x of sentencesOf()) {
      if (leads.has(x.id)) {
        expect(refsOf(x), x.id).toEqual([]);
        const chunks = x.text
          .split(/(?<=[、。？])/)
          .map((c, i, all) => `<span>${c}</span>` + (/[。？]$/.test(c) && i < all.length - 1 ? "<br/>" : ""))
          .join("");
        expect(html, x.id).toContain(`<span data-s="${x.id}" class="rd-phrases">${chunks}</span>`);
        continue;
      }
      const refs = want.get(x.id) ?? refsOf(x);
      const t = x.text.replace(/"/g, "&quot;");
      const mark = `<button type="button" class="btn quiet rd-ref" aria-label="出典 ${refs.join("、")}" aria-expanded="false"><span class="rd-ref-mark" aria-hidden="true"></span></button>`;
      // 印と組にするのは、句点とその前の 1 字（句点だけが次の行の頭に落ちない）。閉じかっこで終わる文は、かっこの前の字から
      const keep = /[」』）]。$/.test(t) ? 3 : 2;
      const shown = refs.length ? `<span data-s="${x.id}">${t.slice(0, -keep)}<span class="rd-tail">${t.slice(-keep)}${mark}</span></span>` : `<span data-s="${x.id}">${t}</span>`;
      expect(html, x.id).toContain(shown);
    }
  });
  it("帯の模式図は 4 つ（と扉の模式、節の扉の図 6 つ）、読み上げの文つき。帯の位置は記事の数のまま", () => {
    const figs = TOJI.sections.flatMap((s) => s.blocks).filter((b) => b.k === "fig").length;
    expect(count('role="img"')).toBe(5 + TOJI.sections.length + figs); // 帯の 4 つと、扉の低い日の模式と、節ごとの扉の図と、本文の中の図
    const bands = TOJI.sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "band" ? [b] : []));
    for (const b of bands) {
      expect(html).toContain(`aria-label="${b.speech}"`);
      expect(html).toContain(`left:${b.band.after[0]}%;width:${b.band.after[1] - b.band.after[0]}%`);
    }
  });
  it("問いの答えと、計算の補足・出典はたたむ", () => {
    expect(count('<details class="rd-q">')).toBe(TOJI.questions.length);
    expect(count('<details class="rd-fold">')).toBe(2);
    expect(text).toContain("今日の空に戻る");
  });
  it("出典の印は読み上げで「出典」、外のページは新しいタブで", () => {
    expect(html).toContain('aria-label="出典 M1、N5"');
    expect(count('target="_blank" rel="noopener noreferrer"')).toBe(TOJI.sources.filter((s) => s.url).length);
  });
});
