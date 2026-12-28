// 日別のグラフの値の数は、隣の日の数にも重ねない（2026-12-28。幅 320 の気圧で、同じ「1015.0」が並ぶと横に重なっていた。見張りが同じ文字どうしを見ていなかった）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { tickWidth } from "../../src/ui/figures/figures";
import { ValueLabels } from "../../src/ui/ValueLabels";

const place = (step: number, vs: number[]) => {
  const html = renderToStaticMarkup(createElement(ValueLabels, { items: [{ key: "p", side: "auto", color: "red", digits: 1, points: vs.map((v, i) => ({ x: 40 + i * step, v })) }], yOf: (v) => 100 - (v - 1015) * 4, top: 0, bottom: 200, tagAt: -1 }));
  return [...html.matchAll(/<text x="([^"]*)" y="([^"]*)"[^>]*>([^<]*)</g)].map(([, x, y, text]) => ({ x: Number(x), y: Number(y), wide: tickWidth(text!) }));
};

it("日の間が字の幅より狭いとき、隣の日の数と重ならない。広いときは動かさない", () => {
  for (const vs of [Array(7).fill(1015), [1015, 1015.2, 1014.9, 1015, 1013, 1012.8, 1015]]) {
    const near = place(34, vs);
    expect(near.length).toBe(7);
    near.forEach((a, i) => { for (const b of near.slice(i + 1)) expect(Math.abs(a.x - b.x) >= (a.wide + b.wide) / 2 || Math.abs(a.y - b.y) >= 9).toBe(true); });
  }
  expect(new Set(place(50, Array(7).fill(1015)).map((p) => p.y)).size).toBe(1);
});
