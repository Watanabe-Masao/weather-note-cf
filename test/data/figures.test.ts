// 図の辞書の部品（src/ui/figures、design-system 4.1a）：値が無い・0・予報・比べる日を、形で取り違えない。
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FIGURE } from "../../src/design/figure";
import { heatFill } from "../../src/design/heat";
import { FactCard } from "../../src/ui/figures/FactCard";
import { nowAt } from "../support/now";
import { AmountBars, AmountPair, FlowFigure, PositionFigure, RangeFigure, RankFigure, ShareRing } from "../../src/ui/figures/figures";
import { CellStrip } from "../../src/ui/figures/cell";
import { HeatGrid } from "../../src/ui/figures/heat";

const html = (el: ReactElement) => renderToStaticMarkup(el);
const count = (s: string, part: string) => s.split(part).length - 1;
const C = "#ea7742";

describe("図の部品：3 つの大きさ", () => {
  it("小は字なし、中・大はものさしの両端の字が出る。高さは FIGURE.size のとおり", () => {
    for (const size of ["s", "m", "l"] as const) {
      const s = html(createElement(PositionFigure, { size, color: C, scale: { lo: 14, hi: 28 }, target: 20, compare: 23.8, band: { lo: 21.5, hi: 25 }, bandLabel: "ふつう", unit: "℃", label: "x" }));
      expect(s).toContain(`height="${FIGURE.size[size].height}"`);
      expect(count(s, "<text")).toBe(size === "s" ? 0 : 3);
      expect(s.includes("28℃")).toBe(size !== "s");
    }
  });
});

describe("点と帯", () => {
  const draw = (target: number | null, compare: number | null) => html(createElement(PositionFigure, { color: C, scale: { lo: 0, hi: 10 }, target, compare, band: { lo: 4, hi: 6 }, label: "x" }));
  it("この日は塗りの点、比べる日は枠の点。2 つあるときだけ間の線", () => {
    const s = draw(2, 8);
    expect(count(s, 'data-dot="target"')).toBe(1);
    expect(count(s, 'data-dot="compare"')).toBe(1);
    expect(s).toMatch(/data-dot="compare"[^>]*class="fig-hollow"/);
    expect(count(s, "data-gap")).toBe(1);
    expect(count(draw(2, null), "data-gap")).toBe(0);
  });
  it("値が無いと点を描かず、ものさしが点線になる（0 の位置に点を置かない）", () => {
    const s = draw(null, 8);
    expect(count(s, 'data-dot="target"')).toBe(0);
    expect(s).toContain('class="fig-none"');
  });
  it("ものさしの外の値は端で止まる（図の外へ出ない）", () => {
    const s = html(createElement(PositionFigure, { color: C, scale: { lo: 0, hi: 10 }, target: 99, label: "x" }));
    expect(s).toMatch(/data-dot="target" cx="154"/);
  });
});

describe("棒 2 本", () => {
  const draw = (target: number | null, compare: number | null) => html(createElement(AmountPair, { color: C, max: 10, target, compare, label: "x" }));
  it("0 は「0 の印」、値が無いは点線：同じに見せない", () => {
    expect(draw(0, 5)).toMatch(/data-bar="target" data-zero/);
    expect(draw(null, 5)).toMatch(/data-bar="target" data-none/);
    expect(count(draw(3, 5), "data-zero") + count(draw(3, 5), "data-none")).toBe(0);
  });
  it("この日は塗り、比べる日は枠", () => {
    const s = draw(3, 5);
    expect(s).toMatch(new RegExp(`data-bar="target"[^>]*fill="${C}"`));
    expect(s).toMatch(/data-bar="compare"[^>]*fill="none"/);
  });
});

describe("時間の棒・折れ線：予報は網かけ、値が無い所はつながない", () => {
  it("時間の棒：予報の番号から右に網かけ、0 の棒は描かない、値なしは点線", () => {
    const s = html(createElement(AmountBars, { color: C, max: 5, values: [0, 1, null, 9], forecastFrom: 3, label: "x" }));
    expect(count(s, 'data-hatch="forecast"')).toBe(1);
    expect(count(s, "data-bar=")).toBe(2);
    expect(count(s, "data-none")).toBe(1);
    expect(count(html(createElement(AmountBars, { color: C, max: 5, values: [1, 2], label: "x" })), "data-hatch")).toBe(0);
  });
  it("折れ線：欠けで線が切れ、1 つだけ残った値は点。比べる日は破線", () => {
    const s = html(createElement(FlowFigure, { color: C, scale: { lo: 0, hi: 10 }, points: [1, 2, null, 4, null, 6, 7], compare: [2, 3, 4, 5, 6, 7, 8], now: nowAt(6, 6), label: "x" }));
    expect(count(s, 'data-line="target"')).toBe(2);
    expect(count(s, 'data-lone="target"')).toBe(1);
    expect(s).toMatch(/data-line="compare"[^>]*stroke-dasharray/);
    expect(s).not.toMatch(/data-line="target"[^>]*stroke-dasharray/);
    expect(count(s, "data-now")).toBe(1);
  });
});

describe("ます・ヒートマップ", () => {
  it("ます：起きた・起きない・値なし・これから を 4 つの見た目に分ける", () => {
    const s = html(createElement(CellStrip, { color: C, cells: ["on", "off", "none", "pending"], label: "x" }));
    for (const k of ["on", "off", "none", "pending"]) expect(count(s, `data-cell="${k}"`)).toBe(1);
  });
  it("ヒートマップ：0 は地の色、段は濃さ、負は低い側の色、null は値なし", () => {
    const s = html(createElement(HeatGrid, { color: C, lowColor: "#409ded", steps: 3, rows: [{ label: "a", cells: [0, 1, 3, -2, null, "pending"] }], label: "x" }));
    expect(count(s, 'data-cell="level"')).toBe(3);
    expect(count(s, 'data-cell="off"')).toBe(1);
    expect(count(s, 'data-cell="none"')).toBe(1);
    expect(count(s, 'data-cell="pending"')).toBe(1);
    expect(s).toContain(heatFill("#409ded", 2, 3).replace(/, /g, ",").slice(0, 20).replace(/,/g, ", "));
  });
  it("濃さの段は薄い → 濃いの順で、段の外は端に丸める", () => {
    const pct = (s: string) => Number(/ (\d+)%/.exec(s)![1]);
    expect([1, 2, 3, 4, 5].map((l) => pct(heatFill(C, l)))).toEqual([...FIGURE.heat[5]]);
    expect(pct(heatFill(C, 9))).toBe(100);
    expect(pct(heatFill(C, 0))).toBe(FIGURE.heat[5][0]);
  });
});

describe("幅の棒・順に並べた棒・輪", () => {
  it("幅の棒：この日だけ項目の色、値の無い日は点線", () => {
    const s = html(createElement(RangeFigure, { color: C, scale: { lo: 0, hi: 30 }, days: [{ lo: 5, hi: 15 }, { lo: 8, hi: 20, on: true }, null], label: "x" }));
    expect(count(s, 'data-range="on"')).toBe(1);
    expect(count(s, 'data-range="other"')).toBe(1);
    expect(count(s, "data-none")).toBe(1);
  });
  it("順に並べた棒：この日 1 本だけ色", () => {
    const s = html(createElement(RankFigure, { color: C, scale: { lo: 0, hi: 30 }, values: [25, 20, 15], on: 1, label: "x" }));
    expect(count(s, 'data-rank="on"')).toBe(1);
    expect(count(s, 'data-rank="other"')).toBe(2);
  });
  it("輪：0 は輪だけ、値が無いは点線の輪", () => {
    expect(count(html(createElement(ShareRing, { color: C, share: 0.5, compare: 0.4, label: "x" })), "data-share")).toBe(2);
    expect(count(html(createElement(ShareRing, { color: C, share: 0, label: "x" })), "data-share")).toBe(0);
    expect(html(createElement(ShareRing, { color: C, share: null, label: "x" }))).toContain('class="fig-none"');
  });
});

describe("札の骨組み", () => {
  it("段の順はいつも ①見出し ②答え ③図 ④根拠。値が無いときは単位を出さない", () => {
    const s = html(createElement(FactCard, { label: "最高", answer: "20.0", unit: "℃", delta: "↓3.8", figure: createElement("i", { id: "fig" }), basis: "前年 23.8℃", note: "条件" }));
    const at = (p: string) => s.indexOf(p);
    expect(at("fact-head")).toBeLessThan(at("fact-answer"));
    expect(at("fact-answer")).toBeLessThan(at('id="fig"'));
    expect(at('id="fig"')).toBeLessThan(at("fact-basis"));
    const none = html(createElement(FactCard, { label: "気圧", answer: "—", unit: "hPa", none: true }));
    expect(none).not.toContain("hPa");
    expect(none).toContain("fact-v none");
  });
});

describe("統計の図", () => {
  it("箱ひげ図：箱・真ん中の線・ひげ、この日は塗りの点。まとめられないときは点線で、点だけ残る", async () => {
    const { BoxFigure } = await import("../../src/ui/figures/statFigures");
    const box = { min: 15, q1: 20, median: 22, q3: 24, max: 27 };
    const s = html(createElement(BoxFigure, { color: C, scale: { lo: 14, hi: 28 }, box, target: 20, compare: 23.8, boxLabel: "真ん中の半分", label: "x" }));
    for (const k of ["data-box", "data-median", "data-whisker", 'data-dot="target"', 'data-dot="compare"']) expect(count(s, k)).toBe(1);
    expect(s).toContain("真ん中の半分");
    const none = html(createElement(BoxFigure, { color: C, scale: { lo: 14, hi: 28 }, box: null, target: 20, label: "x" }));
    expect(count(none, "data-box")).toBe(0);
    expect(count(none, "data-none")).toBe(1);
    expect(count(none, 'data-dot="target"')).toBe(1);
  });
  it("ヒストグラム：この日の区切りだけ色、比べる日は枠、0 日の区切りは描かない（この日の区切りは 0 日でも印）", async () => {
    const { HistogramFigure } = await import("../../src/ui/figures/statFigures");
    const s = html(createElement(HistogramFigure, { color: C, counts: [1, 0, 5, 3, 0], max: 5, on: 4, compareOn: 2, label: "x" }));
    expect(count(s, 'data-bin="on"')).toBe(1);
    expect(count(s, 'data-bin="compare"')).toBe(1);
    expect(count(s, 'data-bin="other"')).toBe(2);
  });
  it("散布図：日ごとの点とこの日の点。傾きの線は渡したときだけ", async () => {
    const { ScatterFigure } = await import("../../src/ui/figures/statFigures");
    const base = { color: C, x: { lo: 0, hi: 10 }, y: { lo: 0, hi: 10 }, points: [{ x: 1, y: 2 }, { x: 5, y: 6 }], on: { x: 3, y: 3 }, label: "x" };
    const s = html(createElement(ScatterFigure, base));
    expect(count(s, 'class="fig-point"')).toBe(2);
    expect(count(s, "data-point-on")).toBe(1);
    expect(count(s, "data-trend")).toBe(0);
    expect(count(html(createElement(ScatterFigure, { ...base, trend: { x1: 0, y1: 0, x2: 10, y2: 10 } })), "data-trend")).toBe(1);
  });
  it("ずれの棒：上は上の色・下は下の色、0 は棒なし、値が無いは点線、予報は網かけ", async () => {
    const { DeviationBars } = await import("../../src/ui/figures/statFigures");
    const s = html(createElement(DeviationBars, { color: C, lowColor: "#409ded", max: 5, values: [2, -3, 0, null, 1], forecastFrom: 4, label: "x" }));
    expect(count(s, 'data-dev="high"')).toBe(2);
    expect(count(s, 'data-dev="low"')).toBe(1);
    expect(count(s, "data-none")).toBe(1);
    expect(count(s, 'data-hatch="forecast"')).toBe(1);
    expect(s).toMatch(/data-dev="low"[^>]*fill="#409ded"/);
  });
});

describe("吹き出し（FloatNote）", () => {
  it("閉じているとき・押した所が無いときは何も出さない（サーバー側の描画でも落ちない）", async () => {
    const { FloatNote } = await import("../../src/ui/figures/FloatNote");
    expect(html(createElement(FloatNote, { anchor: null, open: true, onClose: () => {}, children: "x" }))).toBe("");
    expect(html(createElement(FloatNote, { anchor: null, open: false, onClose: () => {}, children: "x" }))).toBe("");
  });
});

describe("ものさしと曲線（d3-scale・d3-shape）", () => {
  it("niceScale：両端をきりのいい値にし、目盛りは両端の中", async () => {
    const { niceScale } = await import("../../src/ui/figures/scale");
    const { scale, ticks } = niceScale(9.8, 24.8);
    expect(scale).toEqual({ lo: 5, hi: 25 });
    expect(ticks).toEqual([5, 10, 15, 20, 25]);
  });
  it("linePath：滑らかな線は点を必ず通り、点の値より上にも下にも膨らまない（無い山や谷を作らない）", async () => {
    const { linePath } = await import("../../src/ui/figures/scale");
    const pts = [{ x: 0, y: 10 }, { x: 10, y: 10 }, { x: 20, y: 0 }, { x: 30, y: 0 }];
    const d = linePath(pts);
    expect(d.startsWith("M0,10")).toBe(true);
    const ys = [...d.matchAll(/-?\d+(?:\.\d+)?,(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    expect(ys.every((y) => y >= 0 && y <= 10)).toBe(true);
    expect(linePath(pts, false)).toBe("M0,10L10,10L20,0L30,0");
  });
});

describe("動きの基本", () => {
  it("viewTransition：使えない所では、そのまま切り替える（結果は同じ）", async () => {
    const { viewTransition } = await import("../../src/ui/figures/motion");
    let n = 0;
    viewTransition(() => n++);
    expect(n).toBe(1);
  });
});

describe("縦のものさし（12/19 渡辺さん「物差しを入れて欲しい」）", () => {
  const days = [{ lo: 5, hi: 15 }, { lo: 8, hi: 20, on: true }];
  it("目盛りを渡すと、その高さの線と数が出る（m・l）", () => {
    const s = html(createElement(RangeFigure, { size: "l", color: C, scale: { lo: 0, hi: 30 }, ticks: [0, 10, 20, 30], format: (v: number) => `${v}℃`, days, label: "x" }));
    expect((s.match(/data-ytick=/g) ?? []).length).toBe(4);
    expect(s).toContain(">20℃<");
  });
  it("s は字を出さないので、目盛りも出さない／目盛りを渡さなければ今までどおり", () => {
    expect(html(createElement(RangeFigure, { size: "s", color: C, scale: { lo: 0, hi: 30 }, ticks: [0, 10], days, label: "x" }))).not.toContain("data-ytick");
    expect(html(createElement(RangeFigure, { size: "l", color: C, scale: { lo: 0, hi: 30 }, days, label: "x" }))).not.toContain("data-ytick");
  });
  it("折れ線・時間の棒・順の棒も同じ形で受け取る", () => {
    const t = [0, 10];
    expect(html(createElement(FlowFigure, { size: "l", color: C, scale: { lo: 0, hi: 10 }, ticks: t, points: [1, 5, 9], label: "x" }))).toContain('data-ytick="10"');
    expect(html(createElement(AmountBars, { size: "m", color: C, max: 10, ticks: t, values: [1, 5], label: "x" }))).toContain('data-ytick="10"');
    expect(html(createElement(RankFigure, { size: "m", color: C, scale: { lo: 0, hi: 10 }, ticks: t, values: [1, 5], on: 0, label: "x" }))).toContain('data-ytick="10"');
  });
});

describe("帯の濃さの段（stepOf：見せ方の刻み）", () => {
  it("0 以下は地の色、0〜上の端を等分、上の端以上はいちばん濃い段、値が無ければ null", async () => {
    const { stepOf } = await import("../../src/ui/figures/scale");
    expect([null, 0, 0.1, 0.99, 1, 2.5, 4.99, 5, 30].map((v) => stepOf(v, 5))).toEqual([null, 0, 1, 1, 2, 3, 5, 5, 5]);
  });
  it("答えの無いカード（図が答え）は、答えの段を置かない", () => {
    expect(html(createElement(FactCard, { label: "1 日の流れ", answer: null, figure: createElement("i") }))).not.toContain("fact-answer");
  });
});

describe("1 日の流れの図（DayCurve：線と色の面）", () => {
  const T = [8, 7, 6, null, 9, 12, 15, 18, 20, 19, 16, 12];
  const R = [0, 0, null, 0, 0, 0, 0, 0, 2.5, 9, 0, 0];
  const S = [0, 0, 0, 0, 0.4, 1, 1, 0.6, 0, 0, 0, 0];
  const draw = async (over: object = {}) => {
    const { DayCurve } = await import("../../src/ui/day/DayCurve");
    return html(createElement(DayCurve, { scale: { lo: 6, hi: 20 }, temp: T, sun: S, rain: R, rainTop: 5, peak: 8, trough: 2, rainPeak: 9, label: "x", ...over }));
  };
  it("いちばん高い時・低い時に数を置き、雨のいちばん多い時はそのままの量を書く（棒は上の端で止まる）", async () => {
    const s = await draw();
    expect(s).toMatch(/data-mark="peak">.*?>20\.0℃</);
    expect(s).toMatch(/data-mark="trough">.*?>6\.0℃</);
    expect(s).toContain(">9.0mm<");
    expect(s).toContain(`height="${FIGURE.dayCurve.rain}"`);
  });
  it("値の無い時間は線でつながない。0 の雨・0 の日照は描かない。値の無い時に数を置かない", async () => {
    const s = await draw({ peak: 3 });
    expect(count(s, 'data-line="observed"')).toBe(2);
    expect(count(s, "data-rain")).toBe(2);
    expect(count(s, "data-sun")).toBe(4);
    expect(s).not.toContain('data-mark="peak"');
  });
  it("予報の時間は網かけと点線、いまには値を書く。予報が無ければどちらも無い", async () => {
    const s = await draw({ forecastFrom: 8, now: nowAt(8, 18) });
    expect(s).toContain('data-hatch="forecast"');
    expect(count(s, 'data-line="forecast"')).toBe(1);
    expect(s).toMatch(/いま(<!-- -->)? 18\.0℃/);
    expect(await draw({ forecastFrom: 9, now: nowAt(9, 20) })).toMatch(/いま<\/text>/);
    const plain = await draw();
    expect(plain).not.toContain("data-hatch");
    expect(plain).not.toContain("data-now");
  });
});
