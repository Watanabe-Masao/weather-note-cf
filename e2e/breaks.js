// 行の折れ目を 1 字ずつの位置から読み、文節の切れ目の印（U+200B、src/ui/phrase）の無い所で折れた文を集める（breaks.py が使う）。縦書きは見ない。
// 同じ文・同じ幅は 1 度だけ調べる。どの幅でも起きうる折れ方が分かるよう、印の有無で見る（文節の辞書は要らない）。
(() => {
  const JA = /[\u3040-\u30ff\u3400-\u9fff]/;
  // この字のあとは折れてよい：印・空白・記号・閉じかっこ・単位（keep-all でもブラウザが折る所。語の途中ではない）。
  const MAY = /[\u200b\s\-/＝→｜|・、。：〜）」』］℃%％]/;
  // この字の前も折れてよい：かっこの頭・並びの斜線・引き算や「値なし」の線。
  const MAY_BEFORE = /[（「『／−—]/;
  const SKIP = "svg, script, style, title, option, select, textarea, code, pre, .sr-only, .moon-story, .rd p, .tg-xml"; // 後ろの 3 つは、ふつうに折ると決めた所（test/ui/phrase.test.ts の OWN_WAY）
  const seen = new WeakMap();
  const found = new Map();
  const cut = new Map();

  const nameOf = (el) => [el.parentElement, el].filter(Boolean).map((e) => e.tagName.toLowerCase() + [...e.classList].slice(0, 3).map((c) => "." + c).join("")).join(" > ");

  function look(block, nodes, width) {
    const range = document.createRange();
    let prev = null;
    let before = "";
    for (const n of nodes) {
      if (n === null) {
        prev = null; // 改行（br）や箱の境目。文はここで切れている
        before = "";
        continue;
      }
      for (let i = 0; i < n.data.length; i++) {
        range.setStart(n, i);
        range.setEnd(n, i + 1);
        const rects = range.getClientRects();
        const r = rects[rects.length - 1];
        if (r && r.width > 0.5) {
          const wrapped = prev && r.top > prev.top + prev.height * 0.6 && r.left < prev.right;
          if (wrapped && JA.test(before.slice(-1) + n.data[i]) && !MAY.test(before.slice(-1)) && !MAY_BEFORE.test(n.data[i])) {
            const at = `${before.slice(-12)}｜${n.data.slice(i, i + 8)}`.replaceAll("\u200b", "").replace(/\s+/g, " ");
            found.set(`${nameOf(block)}「${at}」`, width);
          }
          prev = r;
        }
        before = (before + n.data[i]).slice(-20);
      }
    }
  }

  window.__breaks = () => {
    const groups = new Map();
    const add = (block, x) => (groups.get(block) ?? groups.set(block, []).get(block)).push(x);
    const walk = (el, block) => {
      const apart = /flex|grid/.test(getComputedStyle(el).display); // 並べる箱の直の子は、1 つずつ別の箱
      for (const n of el.childNodes) {
        if (n.nodeType === Node.TEXT_NODE) {
          if (n.data) add(block, n);
          if (apart) add(block, null);
        } else if (n.nodeType === Node.ELEMENT_NODE && !n.matches(SKIP)) {
          const inline = /^(inline|contents|ruby)$/.test(getComputedStyle(n).display) && n.tagName !== "BR";
          if (!inline) add(block, null);
          walk(n, inline ? block : n);
          if (!inline) add(block, null);
        }
      }
    };
    walk(document.body, document.body);
    for (const [block, nodes] of groups) {
      const width = Math.round(block.getBoundingClientRect().width * 10) / 10;
      const text = nodes.map((n) => n?.data ?? " ").join("");
      if (!width || !JA.test(text) || seen.get(block) === `${width} ${text}`) continue;
      seen.set(block, `${width} ${text}`);
      const cs = getComputedStyle(block);
      if (cs.webkitLineClamp !== "none" && block.scrollHeight > block.clientHeight + 2) cut.set(`${nameOf(block)}「${text.replaceAll("\u200b", "").slice(0, 40)}」`, width);
      if (cs.writingMode !== "horizontal-tb" || cs.whiteSpace === "nowrap" || block.getClientRects().length === 0) continue;
      look(block, nodes, width);
    }
    return { found: [...found], cut: [...cut] };
  };
})();
