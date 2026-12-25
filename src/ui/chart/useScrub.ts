// 日別の図をなぞって日を読む：長押し（マウスは乗せるだけ）で、指の下の日を返す。
import { type RefObject, useEffect, useRef, useState } from "react";

/** Days drawn beyond each edge, so a swipe reveals real data instead of blank space. */
export const BUFFER = 4;
/** Hold this long (ms) without moving to scrub instead of panning. */
const LONG_PRESS = 280;

/** `scrubbing`：なぞっている間 true（日を送る動き useDrumPan が、その間は動かないために読む）。 */
export function useScrub(ref: RefObject<HTMLDivElement | null>, scrubbing: RefObject<boolean>, step: number, left: number) {
  const [scrub, setScrub] = useState<number | null>(null);
  const scrubbedAt = useRef(0);
  const dayAt = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const i = Math.floor((clientX - r.left - left) / step) + BUFFER;
    return Math.max(BUFFER, Math.min(BUFFER + 6, i));
  };
  useEffect(() => {
    const el = ref.current!;
    let timer = 0;
    let start: { x: number; y: number } | null = null;
    const stop = () => {
      window.clearTimeout(timer);
      start = null;
      if (scrubbing.current) {
        scrubbing.current = false;
        scrubbedAt.current = performance.now();
        setScrub(null);
      }
    };
    const ts = (e: TouchEvent) => {
      if (e.touches.length !== 1) return stop();
      const t = e.touches[0];
      start = { x: t.clientX, y: t.clientY };
      timer = window.setTimeout(() => {
        if (!start) return;
        scrubbing.current = true;
        setScrub(dayAt(start.x));
        navigator.vibrate?.(8);
      }, LONG_PRESS);
    };
    const tm = (e: TouchEvent) => {
      const t = e.touches[0];
      if (scrubbing.current) {
        e.preventDefault();
        setScrub(dayAt(t.clientX));
      } else if (start && Math.hypot(t.clientX - start.x, t.clientY - start.y) > 8) {
        window.clearTimeout(timer);
        start = null;
      }
    };
    const pm = (e: PointerEvent) => e.pointerType === "mouse" && !e.buttons && setScrub(dayAt(e.clientX));
    const pl = (e: PointerEvent) => e.pointerType === "mouse" && setScrub(null);
    el.addEventListener("touchstart", ts, { passive: true });
    el.addEventListener("touchmove", tm, { passive: false });
    el.addEventListener("touchend", stop);
    el.addEventListener("touchcancel", stop);
    el.addEventListener("pointermove", pm);
    el.addEventListener("pointerleave", pl);
    return () => {
      stop();
      el.removeEventListener("touchstart", ts);
      el.removeEventListener("touchmove", tm);
      el.removeEventListener("touchend", stop);
      el.removeEventListener("touchcancel", stop);
      el.removeEventListener("pointermove", pm);
      el.removeEventListener("pointerleave", pl);
    };
    // dayAt reads the current layout through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  return { scrub, scrubbedAt };
}
