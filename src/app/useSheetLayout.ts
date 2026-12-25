// 引き出し（GraphSheet）の高さの段と、下の帯の高さを画面から測る。中の図の高さ（hourHeight・chartHeight）もここで決める。
import { useLayoutEffect, useRef, useState } from "react";
import { MIN_HEIGHT, sheetHeights } from "../ui/GraphSheet";

/**
 * The 24-hour graph's height in the sheet: its height minus the tabs, the day line, readout and
 * legend, at most 300 — taller made the readout and the strips under it (明るさと空) scroll out of
 * reach (渡辺さん, 2026-11-13: "縦軸サイズが若干大きすぎる").
 */
export const hourHeight = (sheet: number) =>
  Math.round(Math.min(300, Math.max(170, sheet - 330)));

/** The graph fills the sheet: its height minus the tabs, notes and legend. */
export function chartHeight(
  sheet: number,
  m: {
    forecastOnly?: boolean;
    emptyNote?: string;
    spread?: string;
    under?: unknown[];
  },
) {
  const chrome =
    136 +
    (m.forecastOnly || m.emptyNote ? 22 : 0) +
    (m.spread ? 54 : 0) +
    (m.under ? 22 : 0);
  // With the spread rows the plot needs more room; the sheet scrolls if it is short.
  return Math.round(
    Math.min(480, Math.max(m.spread ? 220 : 150, sheet - chrome)),
  );
}

/** `parts`：比べる・日ごとの部品（読めると表が現れるので、測り直す）。 */
export function useSheetLayout(full: boolean, onToday: boolean, parts: unknown) {
  // The item bar at the bottom (its height lifts the graph sheet).
  const metricsRef = useRef<HTMLElement>(null);

  // Measure the space under the comparison table: that is the sheet's middle height.
  const boardRef = useRef<HTMLDivElement>(null);
  const [spaceBelow, setSpaceBelow] = useState(320);
  useLayoutEffect(() => {
    const el = boardRef.current;
    if (!el) return; // 「今日」のページ・部品を読んでいる間（表が無い）
    const measure = () =>
      setSpaceBelow(window.innerHeight - (el.offsetTop + el.offsetHeight) - 8);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [full, onToday, parts]);
  // The item bar is fixed at the bottom; the sheet stands on it and may rise to the top of the screen.
  const [barH, setBarH] = useState(0);
  const [safeTop, setSafeTop] = useState(0);
  useLayoutEffect(() => {
    const el = metricsRef.current;
    if (!el) return;
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;top:0;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
    const measure = () => {
      // From the bar's top to the bottom of the screen (a floating bar has a gap under it).
      setBarH(Math.round(window.innerHeight - el.getBoundingClientRect().top));
      setSafeTop(Math.round(probe.getBoundingClientRect().height));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      probe.remove();
      window.removeEventListener("resize", measure);
    };
  }, [onToday]);
  useLayoutEffect(() => {
    document.documentElement.style.setProperty("--itembar-h", `${barH}px`);
    // いちばん低いシートの高さ：比較日のまとめの下に、この分の空きを取る（最後の行までシートの上に送れるように）。
    document.documentElement.style.setProperty("--sheet-min", `${MIN_HEIGHT}px`);
  }, [barH]);
  const heights = sheetHeights(spaceBelow - barH, window.innerHeight - barH, safeTop + 8);
  // Overlay sheets open to the same height as the graph sheet at its highest (rule: 重なり順と高さ).
  useLayoutEffect(() => {
    document.documentElement.style.setProperty(
      "--sheet-max",
      `${heights.max}px`,
    );
  }, [heights.max]);
  return { metricsRef, boardRef, barH, heights };
}
