// @vitest-environment jsdom
// シートを重ねて開いたとき（1/3、読みものの接続の外部レビュー R1 の A3・B2）。故障の想定：
// ①親と子のシートが同じ時に外れると、後ろのページのスクロールが止まったままになる（閉じる途中に中の行を押すと、本番の画面で起きた）。
// ②話を重ねて開くと id が同じになり、上の話が、下の話の題や節の名で読み上げられる。
// 1 枚だけのシートは test/data/reading-sheet、Esc の順は test/ui/esc-layers が見る。
import { act, createElement, Fragment, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GeshiSheet } from "../../src/reading/GeshiSheet";
import { ReadingSheet } from "../../src/reading/ReadingSheet";
import { ModalSheet } from "../../src/ui/ModalSheet";

let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  document.documentElement.style.overflow = "";
});
const draw = (el: ReactNode) => act(() => root.render(el));
const overflow = () => document.documentElement.style.overflow;
const sheet = (key: string, children?: ReactNode) => createElement(ModalSheet, { key, title: key, onClose: () => {}, children });

it("後ろのページのスクロール：開いている間は止まり、全部閉じたら、開く前の値に戻る（上から順・親子が一緒・下が先）", () => {
  for (const before of ["", "scroll"]) {
    document.documentElement.style.overflow = before;
    const steps: [string, ReactNode[]][] = [
      ["上から順", [sheet("親", sheet("子")), sheet("親"), null]],
      ["親子が一緒に外れる", [sheet("親"), sheet("親", sheet("子")), null]],
      ["下が先に外れる", [createElement(Fragment, null, sheet("下"), sheet("上")), createElement(Fragment, null, sheet("上")), null]],
    ];
    for (const [name, views] of steps) {
      for (const v of views) {
        draw(v);
        expect(overflow(), `${name}（前の値「${before}」）`).toBe(v ? "hidden" : before);
      }
    }
  }
});

it("話を重ねて開いても、話・目次・節の読み上げの名は、そのシートの中の字を指す", () => {
  draw(createElement(Fragment, null, createElement(ReadingSheet, { onClose: () => {} }), createElement(GeshiSheet, { onClose: () => {} })));
  const sheets = [...document.body.querySelectorAll(".msheet")];
  expect(sheets).toHaveLength(2);
  for (const s of sheets) {
    const named = [...s.querySelectorAll("[aria-labelledby]")];
    expect(named.length).toBeGreaterThan(6);
    for (const e of named) expect(s.contains(document.getElementById(e.getAttribute("aria-labelledby")!)), e.className).toBe(true);
    expect(document.getElementById(s.querySelector("article")!.getAttribute("aria-labelledby")!)).toBe(s.querySelector(".rd-title"));
  }
});
