// @vitest-environment jsdom
// 読みものの行の終わり：句点だけ・閉じかっこだけが次の行の頭に落ちない組と、中央の文の半字の詰め（PR 1622 の読み手の指摘）。
// 詰めは画面の折れ方を測って決めるので、ここでは字の数で折れる行をまねた offsetTop を渡す。本物の幅は 300〜460px で見た（PR 1622）。
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("../../src/ui/ModalSheet", () => ({
  useSheetClose: () => () => {},
  ModalSheet: ({ children }: { children: unknown }) => createElement("div", {}, children as never),
}));
const { Phrases, ReadingSheet } = await import("../../src/reading/ReadingSheet");
const { GESHI_READING } = await import("../../src/reading/GeshiSheet");

/** 1 行に width 字まで。詰めた塊は半字ぶん短い。塊の途中では折れない。 */
function lines(kids: HTMLElement[], width: number) {
  let row = 0, x = 0;
  return kids.map((k) => {
    const w = k.textContent!.length - (k.dataset.end == null ? 0 : 0.5);
    if (x && x + w > width) { row++; x = 0; }
    x += w;
    return row;
  });
}
const shown = (text: string, width: number) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const kids = () => [...host.querySelectorAll<HTMLElement>(".rd-phrases > span")];
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) { const k = kids(); return lines(k, width)[k.indexOf(this)] ?? 0; });
  act(() => createRoot(host).render(createElement(Phrases, { text })));
  const k = kids(), row = lines(k, width);
  return k.map((x, i) => ({ squeezed: x.dataset.end != null, last: i === k.length - 1 || row[i + 1]! > row[i]! }));
};
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("中央の文：行の終わりの塊だけを詰め、詰めたせいで行の途中になった塊は戻す", () => {
  // 6 字と 4 字。幅 8 では別の行＝どちらも行の終わり。幅 9.5 では、詰めると 1 行に入ってしまうので、前の塊は詰めない
  expect(shown("あああああ、いいい。", 8)).toEqual([{ squeezed: true, last: true }, { squeezed: true, last: true }]);
  expect(shown("あああああ、いいい。", 12)).toEqual([{ squeezed: false, last: false }, { squeezed: true, last: true }]);
  expect(shown("あああああ、いいい。", 9.5)[0]!.squeezed).toBe(false);
  for (let w = 4; w <= 30; w += 0.5) expect(shown("あああ、いいいい、う、ええええええ、おお、かかか。", w).filter((x) => x.squeezed && !x.last), String(w)).toEqual([]);
});

it("本文：閉じかっこで終わる文も、かっこの前の字から印までを組にする。扉の「約 n 分」も割れない", () => {
  const html = renderToStaticMarkup(createElement(ReadingSheet, { onClose: () => {}, reading: GESHI_READING }));
  const tails = [...html.matchAll(/<span class="rd-tail">([^<]*)</g)].map((m) => m[1]!);
  expect(tails[0]).toBe(`約 ${GESHI_READING.a.minutes} 分`);
  expect(tails.some((t) => /[」』）]/.test(t))).toBe(true);
  expect(tails.slice(1).filter((t) => !/^[^、。？」』）\u200b][、。？」』）\u200b]+$/.test(t))).toEqual([]);
});
