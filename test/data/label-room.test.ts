// 図の中の字の置き場（12/25 渡辺さんの iPhone の録画で重なっていた所）。本当の画面での重なりは e2e の BR3（e2e/overlaps.js）が見る。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { say } from "../../shared/said";
import { DayCurve } from "../../src/ui/day/DayCurve";
import { GuideLines } from "../../src/ui/kit";
import { nowAt } from "../support/now";
import { DiffFigure } from "../../src/ui/nearBars/DiffFigure";

const curve = (peak: number, now: number) =>
  renderToStaticMarkup(
    createElement(DayCurve, { scale: { lo: 0, hi: 20 }, temp: Array.from({ length: 24 }, (_, i) => 20 - Math.abs(i - peak)), sun: [], rain: [], rainTop: 1, peak, trough: null, rainPeak: null, now: nowAt(now + 1, 20 - Math.abs(now - peak)), label: "試し" }),
  );
const peakAnchor = (h: string) => /data-mark="peak".*?text-anchor="(\w+)"/.exec(h)?.[1];

describe("図の中の字の置き場", () => {
  it("1 日の流れ：いちばん高い時の数は、すぐ横の「いま」の線をまたがない側へ寄せる。離れていれば真ん中のまま", () => {
    expect(peakAnchor(curve(14, 15))).toBe("end");
    expect(peakAnchor(curve(14, 13))).toBe("start");
    expect(peakAnchor(curve(14, 6))).toBe("middle");
  });
  it("軸の値の札は、いちばん上でも軸の上の単位に触れない所に置く", () => {
    const h = renderToStaticMarkup(createElement("svg", null, createElement(GuideLines, { x: 100, top: 20, bottom: 200, left: 40, points: [{ y: 20, color: "red", label: "20.0+" }] })));
    const y = Number(/translate\([^,]+, ([\d.]+)\)/.exec(h)?.[1]);
    expect(y).toBeGreaterThan(20 - 6); // 単位の字は top の 6 上に立つ
  });
  it("差の棒：予報の行の左に出る数は、長い 2 段目の上（名前の段）に置く", () => {
    const row = (fc: boolean) => ({ key: "next", name: "明日", sub: say`予報 9.0（今日の予報 18.0）`, d: -9, word: "9.0℃低い", fc });
    const y = (fc: boolean) => Number(/y="([\d.]+)" text-anchor="end" class="nb-d"/.exec(renderToStaticMarkup(createElement(DiffFigure, { id: "t", caption: "", here: say`今日`, hereValue: null, rows: [row(fc)], label: [] })))?.[1]);
    expect(y(true)).toBeLessThan(y(false));
  });
});
