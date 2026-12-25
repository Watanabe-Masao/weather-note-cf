// 図（svg）の中の字どうしの重なりを集める（breaks.py が使う。12/25 渡辺さんの iPhone の録画で「予報」と「18.0」、「km」と「20.0+」などが重なっていた）。
// 切り抜き（clip-path）の外の字は見えないので、切り抜きの中に残る分だけで見る。同じ字どうし（同じ値）は見ない。字の高さは、行の箱でなく数字の高さ（字の大きさの 7 割）で見る。
(() => {
  const found = new Set();
  const nameOf = (el) => el.getAttribute("class") || el.tagName;
  const clipOf = (el) => {
    let l = -Infinity;
    let r = Infinity;
    for (let g = el.closest("[clip-path]"); g; g = g.parentElement?.closest("[clip-path]")) {
      const shape = document.getElementById(/#([^")]+)/.exec(g.getAttribute("clip-path"))?.[1])?.querySelector("rect");
      if (!shape) continue;
      const m = g.ownerSVGElement.getScreenCTM();
      const x = shape.x.baseVal.value;
      l = Math.max(l, m.a * x + m.e);
      r = Math.min(r, m.a * (x + shape.width.baseVal.value) + m.e);
    }
    return [l, r];
  };
  window.__overlaps = () => {
    for (const svg of document.querySelectorAll("svg")) {
      const texts = [...svg.querySelectorAll("text")].flatMap((el) => {
        const cs = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        if (!el.textContent.trim() || !box.width || cs.visibility === "hidden" || cs.writingMode !== "horizontal-tb") return [];
        const m = el.getScreenCTM();
        const high = parseFloat(cs.fontSize) * Math.hypot(m.b, m.d) * 0.7;
        const mid = (box.top + box.bottom) / 2;
        const [l, r] = clipOf(el);
        const left = Math.max(box.left, l);
        const right = Math.min(box.right, r);
        return right > left ? [{ el, left, right, top: mid - high / 2, bottom: mid + high / 2 }] : [];
      });
      texts.forEach((a, i) => {
        for (const b of texts.slice(i + 1)) {
          if (a.el.textContent !== b.el.textContent && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1)
            found.add(`${svg.parentElement?.className ?? ""}：${nameOf(a.el)}「${a.el.textContent}」と ${nameOf(b.el)}「${b.el.textContent}」`);
        }
      });
    }
    return [...found];
  };
})();
