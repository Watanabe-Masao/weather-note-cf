// 日別の図の場所を測る：幅と、引き出しに残っている高さ。
import { type RefObject, useLayoutEffect, useState } from "react";

export function useChartRoom(ref: RefObject<HTMLDivElement | null>) {
  const [w, setW] = useState(320);
  // The graph fills what the sheet has left, so the whole face fits without scrolling: the sheet's
  // body less everything else in it (the card, the switches, the legend, the chips, the notes) —
  // measured, not guessed. Null until measured (then `height` from the sheet's size is used).
  const [fit, setFit] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const body = el.closest<HTMLElement>(".sheet-body");
    const measure = () => {
      setW(el.clientWidth);
      const svg = el.querySelector<SVGSVGElement>(":scope > svg");
      if (!body || !svg) return;
      // The content's foot, margins and all, from the body's top (scrolled or not).
      const top = body.getBoundingClientRect().top - body.scrollTop;
      const foot = Math.max(...[...body.children].map((c) => c.getBoundingClientRect().bottom));
      const content = Math.ceil(foot - top + parseFloat(getComputedStyle(body).paddingBottom));
      const others = content - svg.getBoundingClientRect().height;
      setFit(Math.floor(body.clientHeight - others));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (body) ro.observe(body);
    measure();
    return () => ro.disconnect();
  }, []);
  return { w, fit };
}
