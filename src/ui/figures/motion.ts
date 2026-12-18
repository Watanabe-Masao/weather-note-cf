// 図と札の動きの基本（2026-12-19 渡辺さん「基本として使う」）：GSAP（すでに入っている）と、ブラウザに元からある View Transitions。
// 動きは意味を足さない：値や言葉は動きが無くても同じに読める。「動きを減らす」設定の端末では動かさない。
import gsap from "gsap";
import { type RefObject, useLayoutEffect } from "react";
import { MOTION } from "../../design/tokens";

export const prefersReducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 図が現れる動き：図の中の印（点・棒・ます・線）が、左から順に少し遅れて現れる。値が変わったとき（deps）にもう一度。
 * 面や字は動かさない（読む所が揺れない）。
 */
export function useFigureEnter(ref: RefObject<Element | null>, deps: unknown[] = []) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    const marks = el.querySelectorAll("[data-dot],[data-bar],[data-cell],[data-line],[data-bin],[data-dev],[data-range],[data-rank],[data-share],[data-box],[data-point-on]");
    if (!marks.length) return;
    const ctx = gsap.context(() => {
      gsap.from(marks, { autoAlpha: 0, duration: MOTION.enter / 1000, ease: "power2.out", stagger: { amount: MOTION.base / 1000 }, clearProps: "all" });
    }, el);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * 画面の切り替え（タブ・札が開く）を、ブラウザの View Transitions でなめらかにつなぐ。使えない端末・動きを減らす設定では、
 * そのまま切り替える（結果は同じ）。
 */
export function viewTransition(update: () => void): void {
  const doc = typeof document === "undefined" ? null : (document as Document & { startViewTransition?: (cb: () => void) => unknown });
  if (!doc?.startViewTransition || prefersReducedMotion()) update();
  else doc.startViewTransition(update);
}
