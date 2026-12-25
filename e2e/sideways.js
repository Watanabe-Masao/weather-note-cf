// 横へ動いてしまう画面を集める（breaks.py が使う。12/25 渡辺さんの iPhone の録画：暦の「もっと知る」が横へずれて、左の字が切れた）。
// 見るのは、縦に送って読む入れ物（ページ・シート）だけ。横に送る前提の並び（表・日の帯）は、その中に別の入れ物があるので当たらない。
(() => {
  const nameOf = (el) => el.className?.toString().trim().replace(/\s+/g, ".") || el.tagName;
  window.__sideways = () => {
    const boxes = [document.scrollingElement, ...document.querySelectorAll(".msheet, .sheet-body, [role=dialog]")];
    return boxes.flatMap((box) => {
      const cs = getComputedStyle(box);
      const page = box === document.scrollingElement;
      if (!box.clientWidth || box.scrollWidth <= box.clientWidth + 1 || (!page && !/auto|scroll/.test(cs.overflowX))) return [];
      const edge = box.getBoundingClientRect().left + box.clientLeft + box.clientWidth - box.scrollLeft;
      const out = [...box.querySelectorAll("*")].filter((el) => el.getBoundingClientRect().right > edge + 1);
      const deepest = out.filter((el) => !out.some((o) => o !== el && el.contains(o)));
      return [`${nameOf(box)} が横へ ${box.scrollWidth - box.clientWidth}px：${[...new Set(deepest.map(nameOf))].slice(0, 3).join("、")}`];
    });
  };
})();
