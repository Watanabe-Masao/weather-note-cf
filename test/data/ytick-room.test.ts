// @vitest-environment jsdom
// 縦のものさしの数字どうしは重ねない（2026-12-28、日ごとの気圧の札で 12/6 の 1012・1014・1016・1018 が重なって読めなかった）。
// 値の幅を振って、いちばん近い 2 つの数字の間を見る。e2e の BR3 は作りものの 1 日しか見ないので、日によって出る重なりはここで見る。
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { FlowFigure, RangeFigure, tickWidth } from "../../src/ui/figures/figures";
import { clearTexts, ruled } from "../../src/ui/figures/scale";
import { axisOf } from "../../src/ui/todayAnswer/tiles";
import { renderPart } from "../support/renderPart";
import { day, STATION } from "../support/stage2Examples";
import { FIXED, storeWith } from "../support/store";

vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: true }) }));
Object.defineProperty(Element.prototype, "clientWidth", { configurable: true, get: () => 135 });
const { DayTiles } = await import("../../src/ui/day/DayTiles");

/** 11px の数字の高さは 8。上下に 1 ずつ空ける。 */
const ROOM = 10;
const gapOf = (html: string) => {
  const ys = [...html.matchAll(/data-ytick="[^"]*">.*?<text[^>]* y="([^"]+)"/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
  return { n: ys.length, gap: Math.min(...ys.slice(1).map((y, i) => y - ys[i]!)) };
};
const D = "2026-12-06";
const row = day(D, "actual", 13.3, 4.6, 0, {}) as unknown as WeatherRow;
/** 気圧がその日 lo から hi まで動いたときの、気圧の札。 */
function pressure(lo: number, hi: number): string {
  const store = storeWith(FIXED, { [D]: row });
  const rows = Array.from({ length: 24 }, (_, i) => ({ n: i + 1, pressure: Math.round((lo + ((hi - lo) * i) / 23) * 10) / 10 }));
  const seen = new Proxy(store, { get: (t, k) => (k === "getHours" ? () => ({ state: "ready", rows }) : Reflect.get(t, k, t)) });
  return renderPart(DayTiles, { store: seen, row, station: STATION, date: D, today: "2026-12-28", item: "temp", onPick: () => undefined }, null, (b) => [...b.querySelectorAll(".fact")].find((x) => x.querySelector(".fact-head")?.textContent === "気圧")!.innerHTML);
}

it("日ごとの気圧の札：一日の動きが 0.1hPa でも 40hPa でも、数字は上下の 2 つで、重ならない", () => {
  const out: string[] = [];
  for (const lo of [970.3, 1008.2, 1013.3, 1024.6]) for (const w of [0.1, 1, 2.8, 3.1, 4.4, 6.5, 8.2, 12.7, 20, 40]) {
    const { n, gap } = gapOf(pressure(lo, lo + w));
    if (n !== 2 || gap < ROOM) out.push(`${lo}〜+${w}：${n} つ、間 ${gap}`);
  }
  expect(out).toEqual([]);
});

it("日ごとの気圧の札：4 桁の数字の左が、図の外に出ない（2026-01-01〜09 で「1020」の左が 2px 切れた）", () => {
  for (const [lo, hi] of [[985, 992], [1008.2, 1014.6], [1020, 1024]] as const) {
    const ends = [...pressure(lo, hi).matchAll(/data-ytick="[^"]*">.*?<text[^>]* x="([^"]+)"[^>]*>([^<]*)</g)].map((m) => Number(m[1]) - tickWidth(m[2]!));
    expect(ends.length).toBe(2);
    expect(Math.min(...ends)).toBeGreaterThanOrEqual(0);
  }
});

it("今日の気温の流れと、前後 3 日の幅：寒暖差がいくつでも重ならない", () => {
  const html = (el: ReactElement) => renderToStaticMarkup(el);
  const out: string[] = [];
  for (let lo = -8; lo < 30; lo += 1.3) for (let w = 0; w < 30; w += 0.7) {
    const r = ruled(axisOf([lo, lo + w], 1), 4, 2)!; // TodayBoard と同じ頼み方
    const figs = [
      createElement(FlowFigure, { size: "l", color: "red", scale: r.scale, ticks: r.ticks, points: [lo, lo + w], label: "x" }),
      createElement(RangeFigure, { size: "l", color: "red", scale: r.scale, ticks: r.ticks, days: [{ lo, hi: lo + w }], label: "x" }),
    ];
    for (const f of figs) if (gapOf(html(f)).gap < ROOM) out.push(`${lo.toFixed(1)}〜+${w.toFixed(1)}：間 ${gapOf(html(f)).gap}（${r.ticks.join("・")}）`);
  }
  expect(out).toEqual([]);
});

it("横に並ぶ目盛りの字：両端は残し、近すぎる途中の字だけ書かない（統計の幅 320 で「24」と「25℃」が重なった）", () => {
  const row = (step: number) => Array.from({ length: 6 }, (_, i) => ({ x: i * step, anchor: i === 0 ? ("start" as const) : i === 5 ? ("end" as const) : ("middle" as const), width: i === 5 ? 24 : 13 }));
  expect(clearTexts(row(40))).toEqual([true, true, true, true, true, true]);
  expect(clearTexts(row(30))).toEqual([true, true, true, true, false, true]);
  expect(clearTexts(row(2))).toEqual([true, false, false, false, false, true]);
});
