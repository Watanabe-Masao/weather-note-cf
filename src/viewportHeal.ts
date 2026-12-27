// 下の帯のズレを戻す（2026-12-27 渡辺さんの録画）。iPhone のホーム画面から開いたアプリで、キーボードを閉じたあとも
// 「見えている範囲」がキーボードの分だけ縮んだまま残るのが、いちばん有力な候補（似た報告：bugs.webkit.org 297779・300523。
// 録画のずれは 336px で、送りと同じ速さで動いて止まる。端末での再現はまだ）。
// そのままだと、画面の下に固定した物（項目の帯・グラフのシート）が、送るたびにその分だけ上へずれる。
// 直し方：何も入力していないのに縮んでいたら、#root を一瞬だけ外して戻し、iOS に測り直させる。送った位置は戻す。
// ブラウザのタブでは働かせない（道具の列の出入りで、縮むのがふつうだから）。

/** これより小さい差は、ずれと見ない（px）。 */
const OFF_BY = 20;
/** キーボードが閉じきる・送る動きが止まるのを待つ。 */
const SETTLE_MS = 300;
/** 続けて試す回数。直らない端末で、いつまでも描き直さない。次に入力するとまた数え直す。 */
const TRIES = 2;

const NO_KEYBOARD = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]);

/** キーボードや選ぶ窓が出ていてよい所か。 */
export function takesInput(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLInputElement) return !NO_KEYBOARD.has(el.type);
  return el.matches("textarea, select, [contenteditable]:not([contenteditable=false])");
}

/** 見えている範囲が、画面より縮んだまま・ずれたままか。指で広げている（scale が 1 でない）ときは、ずれと見ない。 */
export function viewportIsOff(vv: Pick<VisualViewport, "height" | "offsetTop" | "scale">, innerHeight: number): boolean {
  if (Math.abs(vv.scale - 1) > 0.01) return false;
  return innerHeight - vv.height > OFF_BY || vv.offsetTop > OFF_BY;
}

/** root を外して戻す（同じ処理の中なので、途中は描かれない）。外すと消える、画面と中の欄の送った位置を戻す。 */
export function remeasure(root: HTMLElement): void {
  const { scrollX, scrollY } = window;
  const inner = [...root.querySelectorAll<HTMLElement>("*")]
    .filter((el) => el.scrollTop !== 0 || el.scrollLeft !== 0)
    .map((el) => ({ el, top: el.scrollTop, left: el.scrollLeft }));
  const before = root.style.display;
  root.style.display = "none";
  void root.offsetHeight;
  root.style.display = before;
  void root.offsetHeight;
  for (const { el, top, left } of inner) el.scrollTo({ top, left, behavior: "instant" });
  window.scrollTo({ top: scrollY, left: scrollX, behavior: "instant" });
}

const onHomeScreen = () => (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** 見張りを始める。戻り値は、やめる関数。 */
export function healViewport(root: HTMLElement): () => void {
  const vv = window.visualViewport;
  if (!vv || !onHomeScreen()) return () => {};
  let tries = 0;
  let touching = false;
  let timer: number | undefined;
  const check = () => {
    // 指が付いている間に描き直すと、送る動きが切れる。離れてからもう一度見る。
    if (touching || takesInput(document.activeElement)) return;
    if (!viewportIsOff(vv, window.innerHeight)) {
      tries = 0;
      return;
    }
    if (tries >= TRIES) return;
    tries++;
    remeasure(root);
    soon();
  };
  const soon = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(check, SETTLE_MS);
  };
  const typing = (e: Event) => {
    if (e.target instanceof Element && takesInput(e.target)) tries = 0;
  };
  const touch = (e: TouchEvent) => {
    touching = e.touches.length > 0;
    if (!touching) soon();
  };
  const off = new AbortController();
  const passive = { passive: true, signal: off.signal };
  document.addEventListener("focusin", typing, passive);
  document.addEventListener("focusout", soon, passive);
  document.addEventListener("visibilitychange", soon, passive);
  document.addEventListener("touchstart", touch, passive);
  document.addEventListener("touchend", touch, passive);
  document.addEventListener("touchcancel", touch, passive);
  vv.addEventListener("resize", soon, passive);
  vv.addEventListener("scroll", soon, passive);
  return () => {
    off.abort();
    window.clearTimeout(timer);
  };
}
