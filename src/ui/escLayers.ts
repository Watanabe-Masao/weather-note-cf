// 重ねて開いた物（シート・全画面の物語・吹き出し）の順番（2026-12-24、コールドムーンの独立検証）。Esc は、いちばん手前の 1 つだけを
// 閉じる。それぞれが自分で Esc を聞いていたときは、物語で Esc を押すと後ろの説明まで一緒に閉じていた（全画面の空・吹き出しも同じ形）。
// 聞くのはここの 1 か所だけにする：閉じた物がすぐ外れても、同じ 1 回の Esc が次の物へ届かない。
import { useLayoutEffect, useRef } from "react";

export type EscLayer = {
  close: () => void;
  /** Tab を中で回す物（シート・物語）の要素。吹き出しのように、中に押す物が無いなら省く。 */
  trap?: () => HTMLElement | null;
};

const layers: EscLayer[] = [];

/** 手前に 1 つ重ねる。返した関数で外す。 */
export function pushLayer(l: EscLayer): () => void {
  layers.push(l);
  return () => {
    const i = layers.lastIndexOf(l);
    if (i >= 0) layers.splice(i, 1);
  };
}

/** Esc を押したとき：いちばん手前だけを閉じる。 */
export const closeTop = () => layers[layers.length - 1]?.close();

/** el が、Tab を中で回す物のうちいちばん手前か。 */
export const isTopTrap = (el: HTMLElement) => [...layers].reverse().find((l) => l.trap)?.trap?.() === el;

let listening = false;

/** 開いている間（active）、いちばん手前に重ねる。 */
export function useEscLayer(close: () => void, { active = true, trap }: { active?: boolean; trap?: () => HTMLElement | null } = {}): void {
  const latest = useRef({ close, trap });
  latest.current = { close, trap };
  const traps = !!trap;
  useLayoutEffect(() => {
    if (!active) return;
    if (!listening) window.addEventListener("keydown", (e) => e.key === "Escape" && closeTop());
    listening = true;
    return pushLayer({ close: () => latest.current.close(), trap: traps ? () => latest.current.trap?.() ?? null : undefined });
  }, [active, traps]);
}
