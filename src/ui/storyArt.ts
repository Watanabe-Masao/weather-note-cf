// 物語の絵が読めなかったとき（圏外で、まだ端末に無いなど）：その絵を出さない（2026-12-24、コールドムーンの独立検証）。前は、
// 「読めない画像」の印が、絵の大きさに引きのばされて出ていた。空・山・文は絵を使わないので、絵が無くても読める。
// 読めたかどうかは絵ごとに書かず、物語の一番外で 1 度だけ聞く（場面を足しても、書き忘れない）。
import { type RefObject, useLayoutEffect } from "react";

export function useHideBrokenArt(root: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const el = root.current;
    // error は上へ伝わらないので、下りてくるとき（capture）に聞く。見た目は styles.css の [data-broken]。
    const hide = (e: Event) => e.target instanceof Element && e.target.setAttribute("data-broken", "");
    el?.addEventListener("error", hide, true);
    return () => el?.removeEventListener("error", hide, true);
  }, [root]);
}
