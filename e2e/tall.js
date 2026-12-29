// 札の高さの上限（2026-12-29 渡辺さん「札のサイズの上限はルール化しましょう」、札「1画面まで（760px）」）。決まりの正本は docs/design-system.md。
// iPhone（幅 390・高さ 844）の 1 画面から、上の時計の所 47px と下の線の所 34px を引いた 763px に収まる高さ。数はここ 1 か所に置く。
// 畳んだ説明（details）は閉じた形で測る。記事や読み物の文章は札（.dg-tile・.nw-tile）でないので入らない。
// 使うのは card_height.py（部品の試験が描く札の全部の形）・e2e.py（今日のページ）・写す道具 scripts/shot.mjs。
(() => {
  // sheet：「比べる」のまとめのシートの中（.cs-ov-wrap。部品の試験は data-in-sheet で囲む）の札。上の見出しと 2 つの日の帯、下の項目の帯に挟まれて、見える所が 551px しかない（同日 渡辺さんの実機の写真と札「縮めて、上限も決まりにする」）。
  window.__CARD_LIMIT = { height: 760, sheet: 550, width: 390 };
  const limitOf = (e) => (e.closest("aside.sheet .cs-ov-wrap, [data-in-sheet]") ? window.__CARD_LIMIT.sheet : window.__CARD_LIMIT.height);
  const nameOf = (e) => (e.querySelector(".fact-head, .dg-tile-head")?.textContent ?? e.className).replace(/[\u200b\u2060]/g, "").trim().slice(0, 24);
  /** 札（中の札は外の札で見る）と、その高さ。 */
  window.__cards = (root = document) =>
    [...root.querySelectorAll(".nw-tile, .dg-tile")]
      .filter((e) => !e.parentElement.closest(".nw-tile, .dg-tile") && e.getClientRects().length)
      .map((e) => ({ name: nameOf(e), height: Math.round(e.getBoundingClientRect().height), limit: limitOf(e) }));
  window.__tall = (root) => window.__cards(root).filter((c) => c.height > c.limit).map((c) => `${c.name}：${c.height}px（上限 ${c.limit}px）`);
})();
