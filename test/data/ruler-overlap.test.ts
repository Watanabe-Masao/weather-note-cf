// @vitest-environment jsdom
// 図の下の字が重ならない（12/20 渡辺さん：Safari・Chrome・PWA の 3 枚とも、気温の流れの「いま」と「24時」が重なった）。
// 動く真ん中の字（いま・ふつう・箱の名前）は、みな Ruler の 1 か所（midFits）で両端の字とのすき間を確かめ、足りなければ書かない。
// 帯の意味は根拠の行にいつも書く（withBandNote）。答えは手で書いた。
import { createElement, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { nowAt } from "../support/now";
import { FlowFigure, midFits, PositionFigure, tickWidth, withBandNote } from "../../src/ui/figures/figures";
import { BoxFigure } from "../../src/ui/figures/statFigures";
import { FIGURE } from "../../src/design/figure";

// jsdom は幅を測らないので、図の幅を 320px（390 幅の画面の全幅の札）に。
class NoResize { observe() {} disconnect() {} }
(globalThis as { ResizeObserver?: unknown }).ResizeObserver = NoResize;
Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 320 });

async function ticks(el: ReactElement): Promise<{ text: string; x: number; anchor: string }[]> {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(el));
  const out = [...host.querySelectorAll("text.chart-tick")].map((t) => ({ text: t.textContent ?? "", x: Number(t.getAttribute("x")), anchor: t.getAttribute("text-anchor") ?? "" }));
  root.unmount();
  return out;
}
const box = (t: { text: string; x: number; anchor: string }) => {
  const w = tickWidth(t.text);
  const lo = t.anchor === "start" ? t.x : t.anchor === "end" ? t.x - w : t.x - w / 2;
  return [lo, lo + w] as const;
};
// 下の行（y が同じ）の字が、すき間を空けて並ぶか。
const apart = (ts: { text: string; x: number; anchor: string }[]) => {
  const b = ts.map(box).sort((p, q) => p[0] - q[0]);
  return b.every((p, i) => i === 0 || p[0] - b[i - 1][1] >= FIGURE.tickText.gap);
};

describe("真ん中の字の確かめ（midFits）", () => {
  const g = { x0: 6, x1: 300 };
  it("真ん中ならいまを書く", () => expect(midFits(g, "いま", 150, "1時", "24時")).toBe(true));
  it("右端の 24時 にかかるなら書かない（22時ごろ）", () => expect(midFits(g, "いま", 282, "1時", "24時")).toBe(false));
  it("左端の 1時 にかかるなら書かない（1時ごろ）", () => expect(midFits(g, "いま", 8, "1時", "24時")).toBe(false));
  it("字の幅：全角 11px・半角 6.6px", () => expect(tickWidth("24時")).toBeCloseTo(24.2));
});

describe("どの位置でも、図の下の字は重ならない", () => {
  const pts = Array.from({ length: 24 }, (_, i) => 10 + Math.sin(i / 4));
  it("気温の流れ：いまが 0〜23 時のどこにあっても", async () => {
    for (let now = 0; now < 24; now++) {
      const ts = await ticks(createElement(FlowFigure, { size: "l", color: "#f80", scale: { lo: 0, hi: 20 }, points: pts, now: nowAt(now + 1, 10), start: "1時", mid: "いま", end: "24時", label: "x" }));
      expect(apart(ts), `now=${now} ${JSON.stringify(ts)}`).toBe(true);
    }
    const mid = await ticks(createElement(FlowFigure, { size: "l", color: "#f80", scale: { lo: 0, hi: 20 }, points: pts, now: nowAt(13, 10), start: "1時", mid: "いま", end: "24時", label: "x" }));
    expect(mid.map((t) => t.text)).toContain("いま");
  });
  it("点と帯：帯がどこにあっても（ふつう）", async () => {
    for (let lo = 0; lo <= 18; lo += 1) {
      const ts = await ticks(createElement(PositionFigure, { size: "m", color: "#f80", scale: { lo: 0, hi: 20 }, unit: "°C", bandLabel: "ふつう", band: { lo, hi: lo + 2 }, target: 13, label: "x" }));
      expect(apart(ts), `lo=${lo} ${JSON.stringify(ts)}`).toBe(true);
    }
  });
  it("箱の図：箱がどこにあっても", async () => {
    for (let q1 = 0; q1 <= 16; q1 += 2) {
      const ts = await ticks(createElement(BoxFigure, { size: "m", color: "#f80", scale: { lo: 0, hi: 20 }, unit: "°C", boxLabel: "真ん中の半分", box: { min: q1, q1, median: q1 + 1, q3: q1 + 2, max: q1 + 3 }, label: "x" }));
      expect(apart(ts), `q1=${q1} ${JSON.stringify(ts)}`).toBe(true);
    }
  });
});

describe("帯の意味は根拠の行にいつも書く", () => {
  it("帯があれば「帯＝ふつう」を足す、無ければ足さない", async () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () => root.render(createElement("p", null, withBandNote("○ 15.8°C", { lo: 1, hi: 2 }, "ふつう"))));
    expect(host.textContent).toBe("○ 15.8°C帯＝ふつう");
    await act(async () => root.render(createElement("p", null, withBandNote("○ 15.8°C", null, "ふつう"))));
    expect(host.textContent).toBe("○ 15.8°C");
    root.unmount();
  });
});
