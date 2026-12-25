// 物語の絵が読めなかったとき（src/ui/storyArt.ts）：隠して、間をあけて読み直し、読めたら出す（2026-12-25、iPhone の録画：
// ウルフムーンの表紙の満月だけが、その回ずっと出なかった）。
import { describe, expect, it } from "vitest";
import { artWatch, RETRY_MS } from "../../src/ui/storyArt";

const image = (attr: "href" | "src", url: string) => {
  const a = new Map([[attr as string, url]]);
  let reads = 0;
  const el = {
    hasAttribute: (k: string) => a.has(k),
    getAttribute: (k: string) => a.get(k) ?? null,
    setAttribute: (k: string, v: string) => {
      a.set(k, v);
      if (k === attr) reads++;
    },
    removeAttribute: (k: string) => a.delete(k),
  } as unknown as Element;
  return { el, hidden: () => a.has("data-broken"), reads: () => reads };
};

describe("読めなかった物語の絵", () => {
  for (const attr of ["href", "src"] as const)
    it(`${attr}：隠して読み直し、読めたら出す`, () => {
      const q: (() => void)[] = [];
      const w = artWatch((f) => q.push(f));
      const i = image(attr, "/moon.webp");
      w.error(i.el);
      expect([i.hidden(), i.reads()]).toEqual([true, 0]);
      q.shift()?.();
      expect([i.hidden(), i.reads()]).toEqual([true, 1]);
      w.load(i.el);
      expect(i.hidden()).toBe(false);
    });
  it("圏外で読めないままなら、決めた回数でやめ、隠したままにする", () => {
    const q: (() => void)[] = [];
    const w = artWatch((f) => q.push(f));
    const i = image("href", "/moon.webp");
    w.error(i.el);
    for (let f = q.shift(); f; f = q.shift()) {
      f();
      w.error(i.el);
    }
    expect([i.hidden(), i.reads()]).toEqual([true, RETRY_MS.length]);
  });
  it("待つ間に別の絵へ替わっていたら、前の絵に戻さない", () => {
    const q: (() => void)[] = [];
    const w = artWatch((f) => q.push(f));
    const i = image("href", "/a.webp");
    w.error(i.el);
    i.el.setAttribute("href", "/b.webp");
    q.shift()?.();
    expect(i.el.getAttribute("href")).toBe("/b.webp");
  });
});
