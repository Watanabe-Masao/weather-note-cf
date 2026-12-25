// 物語の絵が読めなかったとき（圏外で、まだ端末に無いなど）：その絵を出さない（2026-12-24、コールドムーンの独立検証）。前は、
// 「読めない画像」の印が、絵の大きさに引きのばされて出ていた。空・山・文は絵を使わないので、絵が無くても読める。
// 一度の失敗で、その回ずっと欠けたままにしない（2026-12-25、iPhone の録画：表紙の満月だけが出ず、開き直すと出た）：間をあけて
// 2 回まで読み直し、読めたら出す。
// 画面に組み込まれる前に失敗した絵は、失敗の知らせがここまで届かない。組み込んだ直後に、もう一度だけ読ませて聞く（読めている絵は
// ブラウザの覚えから返るので、取りに行き直さない）。
// 読めたかどうかは絵ごとに書かず、物語の一番外で 1 度だけ聞く（場面を足しても、書き忘れない）。
import { type RefObject, useLayoutEffect } from "react";

/** 読み直すまでの間（ミリ秒）。この数だけ読み直す。 */
export const RETRY_MS = [600, 3000];

/** SVG の <image> は href、<img> は src。 */
const attrOf = (el: Element) => (el.hasAttribute("href") ? "href" : "src");

/** 同じ絵をもう一度読ませる。同じ値を書くだけでは読み直さないブラウザがあるので、一度外す。 */
export function reread(el: Element): void {
  const attr = attrOf(el);
  const url = el.getAttribute(attr);
  if (!url) return;
  el.removeAttribute(attr);
  el.setAttribute(attr, url);
}

/** 絵が読めなかった・読めたときにすること。later は「あとで」（試験で差し替える）。 */
export function artWatch(later: (f: () => void, ms: number) => void): { error: (el: Element) => void; load: (el: Element) => void } {
  const tried = new WeakMap<Element, number>();
  return {
    error: (el) => {
      el.setAttribute("data-broken", ""); // 見た目は styles.css の [data-broken]。
      const attr = attrOf(el);
      const url = el.getAttribute(attr);
      const n = tried.get(el) ?? 0;
      if (!url || n >= RETRY_MS.length) return;
      tried.set(el, n + 1);
      // 待つ間に別の絵に替わっていたら、触らない。
      later(() => el.getAttribute(attr) === url && reread(el), RETRY_MS[n]);
    },
    load: (el) => el.removeAttribute("data-broken"),
  };
}

export function useHideBrokenArt(root: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const el = root.current;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const watch = artWatch((f, ms) => timers.push(setTimeout(f, ms)));
    // error も load も上へ伝わらないので、下りてくるとき（capture）に聞く。
    const on = (e: Event) => e.target instanceof Element && watch[e.type as "error" | "load"](e.target);
    el?.addEventListener("error", on, true);
    el?.addEventListener("load", on, true);
    el?.querySelectorAll("image, img").forEach((x) => (x instanceof HTMLImageElement && !(x.complete && x.naturalWidth === 0) ? undefined : reread(x)));
    return () => {
      timers.forEach(clearTimeout);
      el?.removeEventListener("error", on, true);
      el?.removeEventListener("load", on, true);
    };
  }, [root]);
}
