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

// 図の中の字が、その図の端（svg の外）で切れている物を集める（写す道具が使う。2026-12-29）。
// 幅 320 の「去年のこの時期と」の札で、右にそろえた図の説明の左端の 1 字が切れていた。右だけを見る __spills では見つからない。
// svg が外の物も見せる形（overflow: visible）なら切れないので見ない。
(() => {
  window.__cuts = () => {
    const found = new Set();
    for (const t of document.querySelectorAll("svg text")) {
      const svg = t.ownerSVGElement;
      if (!t.textContent.trim() || getComputedStyle(svg).overflowX === "visible") continue;
      const b = svg.getBoundingClientRect();
      const r = t.getBoundingClientRect();
      if (!b.width || !r.width) continue;
      if (r.right <= b.left || r.left >= b.right) continue; // 丸ごと外の字は、指で送る図（比べる）の、いま見えない日
      const by = [["左", b.left - r.left], ["右", r.right - b.right]].filter(([, px]) => px > 1);
      for (const [side, px] of by) {
        const card = t.closest(".dg-tile, .nw-tile, section, article");
        found.add(`${card?.querySelector(".fact-head, h2, h3")?.textContent ?? "図"}：「${t.textContent.trim().slice(0, 16)}」の${side}が${Math.round(px)}px`);
      }
    }
    return [...found];
  };
})();
