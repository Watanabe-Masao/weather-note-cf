// 記事の面の図（.lb-fig）で、見えなくなっている物を集める（写す道具 scripts/shot.mjs と e2e/lookback.py が使う。2026-12-28）。
// 太さか高さの無い四角（156 本の順位の図で、棒が 1 本も出ていなかった）と、値の線の下になった目盛り・線の名前の字（12 月 23 日の「10℃」）。
// 値に付く字（.lb-num）は、空いた所が無い日に縁取りをして線の上に置く決まりなので見ない。挿絵（.lb-sketch）は手で描く物なので見ない。
(() => {
  window.__hidden = () => {
    const found = new Set();
    for (const svg of document.querySelectorAll("svg.lb-fig")) {
      if (svg.closest(".lb-sketch")) continue;
      const empty = [...svg.querySelectorAll("rect")].filter((r) => !(Number(r.getAttribute("width")) > 0 && Number(r.getAttribute("height")) > 0)).length;
      if (empty) found.add(`太さか高さの無い四角が ${empty} つ`);
      const words = [...svg.querySelectorAll("text.lb-axis")].map((el) => {
        const b = el.getBBox(), mid = b.y + b.height / 2, half = parseFloat(getComputedStyle(el).fontSize) * 0.35;
        return { text: el.textContent, l: b.x, r: b.x + b.width, t: mid - half, b: mid + half };
      });
      for (const line of svg.querySelectorAll("path, polyline")) {
        const long = line.getTotalLength();
        for (let s = 0; s <= long; s += 0.5) {
          const p = line.getPointAtLength(s);
          for (const w of words) if (p.x > w.l && p.x < w.r && p.y > w.t && p.y < w.b) found.add(`${line.getAttribute("class")} の線が「${w.text}」に重なる`);
        }
      }
    }
    return [...found];
  };
})();
