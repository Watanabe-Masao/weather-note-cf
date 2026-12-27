// 札（.dg-tile）の右の端から出ている物を集める（写す道具 scripts/shot.mjs と、記事の面の試験が使う。2026-12-27）。
// 幅 320 の記事の面で、表の長い見出しが札の中の段を押し広げ、文と図の右が切れていた。シートは横に動かないので sideways.js では見つからない。
// 横に送る入れ物（表）の中は見ない。文は箱でなく字の場所で見る。
(() => {
  const nameOf = (el) => el.getAttribute("class")?.trim().replace(/\s+/g, ".") || el.tagName.toLowerCase();
  const sends = (el, top) => {
    for (let e = el.parentElement; e && e !== top; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowX)) return true;
    return false;
  };
  window.__spills = () => {
    const found = new Set();
    for (const card of document.querySelectorAll(".dg-tile")) {
      const box = card.getBoundingClientRect();
      if (!box.width) continue;
      const inner = box.right - parseFloat(getComputedStyle(card).paddingRight) + 1;
      const out = [];
      for (const el of card.querySelectorAll("*")) {
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (!own && el.tagName !== "svg" && !/auto|scroll/.test(getComputedStyle(el).overflowX)) continue;
        if (el.closest(".sr-only") || sends(el, card)) continue;
        const r = document.createRange();
        r.selectNodeContents(el);
        const right = own ? Math.max(...[...r.getClientRects()].map((q) => q.right), 0) : el.getBoundingClientRect().right;
        // 図の中の字は、図の端まで（svg の外に少し出る字は、札の端を越えたときだけ）。
        const edge = el.closest("svg") && el.tagName !== "svg" ? box.right : inner;
        if (right > edge) out.push(`${nameOf(el)}「${el.textContent.trim().slice(0, 12)}」+${Math.round(right - edge)}px`);
      }
      if (out.length) found.add(`${card.querySelector(".fact-head")?.textContent ?? nameOf(card)}：${out.slice(0, 3).join("、")}`);
    }
    return [...found];
  };
})();
