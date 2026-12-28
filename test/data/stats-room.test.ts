// 統計の面の図で、線・棒と字を重ねない（2026-12-28）。値で動く線なので、日によって出る重なりを、値を振って見る。
// 12/13 は「この1週間」に、12/5 は「上がった方から4番目」に縦の線がかかり、12/13 の「13.4℃」は日々の流れの線の下、12/5 の「+1.3」は隣の棒の上だった。
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { usualScaleAt } from "../../shared/usual";
import { TYPE_SIZE } from "../../src/design/tokens";
import { ChangeBars, signed, signedTick } from "../../src/ui/ChangeBars";
import { tickWidth } from "../../src/ui/figures/figures";
import { lineAround } from "../../src/ui/figures/scale";
import { type FlowDay, StandFlow } from "../../src/ui/StandFlow";
import { type RulerRow, StandRulers } from "../../src/ui/StandRulers";

/** 図の幅：画面の幅 320・360・390 の統計の面での、おおよその幅。 */
const WIDTHS = [205, 240, 270];
let drawn = WIDTHS[0]!;
vi.mock("../../src/ui/useDrawnWidth", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useDrawnWidth: () => drawn }));

type Tag = { at: Record<string, string>; text: string };
const tags = (html: string, name: string): Tag[] => [...html.matchAll(new RegExp(`<${name}([^>]*)>([^<]*)`, "g"))].map((m) => ({ at: Object.fromEntries([...m[1]!.matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]])), text: m[2]! }));
const sizeOf = (cls = "") => (cls.includes("day-curve-num") ? TYPE_SIZE.base : /stand-(name|say)/.test(cls) ? TYPE_SIZE.sm : TYPE_SIZE.xs);
const dateAt = (i: number) => `2026-11-${String(i + 1).padStart(2, "0")}`;
/** 字の場所（数字の高さ＝字の大きさの 7 割で見る。e2e の overlaps.js と同じ）。 */
const boxOf = ({ at, text }: Tag) => {
  const w = tickWidth(text, sizeOf(at.class)), x = Number(at.x), y = Number(at.y);
  const l = at["text-anchor"] === "end" ? x - w : at["text-anchor"] === "middle" ? x - w / 2 : x;
  return { text, l, r: l + w, t: y - sizeOf(at.class) * 0.7, b: y };
};
const html = (el: ReactElement) => renderToStaticMarkup(el).replaceAll("<!-- -->", "");

it("ものさしの図：この日の線も 0 の点線も、行の名前・日の数・言葉にかからない。帯の所では途切れない", () => {
  const out: string[] = [];
  for (const say of ["ふつう", "いちばん大きく下がった", "予報の値なら高い方から13番目"]) for (const around of [undefined, { self: "前の日から", tick: signedTick, ends: { low: "下", high: "上", lowColor: "a", highColor: "b" } }]) for (let v = -10; v <= 10; v += 0.5) {
    const rows: RulerRow[] = ["この1週間", "この1か月", "この3か月"].map((name) => ({ key: name, name, count: "30日の中で", lo: -10, q1: -4, median: 0, q3: 4, hi: 10, say }));
    const s = html(createElement(StandRulers, { rows, v, forecast: false, color: "red", label: "x", around }));
    const lines = tags(s, "line").filter((l) => "data-self-line" in l.at || "data-zero" in l.at).map((l) => ({ x: Number(l.at.x1), a: Number(l.at.y1), b: Number(l.at.y2) }));
    for (const w of tags(s, "text").filter((t) => /stand-/.test(t.at.class ?? "")).map(boxOf)) for (const l of lines) if (l.x > w.l && l.x < w.r && l.a < w.b && l.b > w.t) out.push(`${v}：${w.text}`);
    for (const dot of tags(s, "circle")) if (!lines.some((l) => Math.abs(l.x - Number(dot.at.cx)) < 0.01 && l.a < Number(dot.at.cy) - 10 && l.b > Number(dot.at.cy))) out.push(`${v}：点の所で線が切れる`);
  }
  expect(out).toEqual([]);
});

it("lineAround：またがない字では切らず、またぐ字の所だけ切る", () => {
  const word = { l: 10, r: 50, t: 20, b: 30 };
  expect(lineAround(80, 0, 100, [word])).toEqual([[0, 100]]);
  expect(lineAround(30, 0, 100, [word])).toEqual([[0, 20], [30, 100]]);
  expect(lineAround(30, 0, 100, [{ ...word, t: 28, b: 40 }, word])).toEqual([[0, 20], [40, 100]]);
});

it("前の日との差の棒：この日の数は、隣の長い棒にも重ならない", () => {
  const out: string[] = [];
  for (const d of [-6, -1.3, -0.1, 0.1, 1.3, 6]) for (const near of [-6, -3, 3, 6]) {
    const days = Array.from({ length: 30 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, d: i === 29 ? d : i % 2 ? near : -near, v: 10, row: null }));
    const s = html(createElement(ChangeBars, { days, self: "2026-11-30", reach: 6, name: "最高", selfName: "この日", station: null, upColor: "a", downColor: "b", label: "x" }));
    const w = boxOf(tags(s, "text").find((t) => t.text === signed(d))!);
    for (const { at } of tags(s, "rect").filter((r) => "data-change" in r.at)) {
      const [x, y, wide, high] = [at.x, at.y, at.width, at.height].map(Number) as [number, number, number, number];
      if (x < w.r && x + wide > w.l && y < w.b && y + high > w.t) out.push(`${d}・隣 ${near}`);
    }
  }
  expect([...new Set(out)]).toEqual([]);
});

it("日々の流れ：この日・高い日・低い日の数は、線にも、ほかの数にも、縦の目盛りの字にも重ならない", () => {
  const out: string[] = [];
  // 図の幅（狭い画面では、帯の名前がどこに置いても数に触れることがある）・帯のあるなし・終わりの下がり方・上がり方と、いちばん高い日・低い日の場所（左端も）を振る。
  for (const px of WIDTHS) for (const n of [7, 30]) for (const banded of [false, true]) for (const end of [-8, -4, 0, 4, 8]) for (const at of [0, 3, n >> 1, n - 4, n - 2]) for (const spike of [-7, 7]) {
    drawn = px;
    const days: FlowDay[] = Array.from({ length: n }, (_, i) => ({ date: dateAt(i), v: i === n - 1 ? 18 + end : i === at ? 18 + spike : 18 + (i % 3), ins: false, ahead: false, scale: banded ? usualScaleAt("47893", "max", dateAt(i)) : null, word: null, row: null }));
    const s = html(createElement(StandFlow, { days, self: dateAt(n - 1), selfName: "この日", name: "最高", station: null, color: "red", label: "x" }));
    const all = tags(s, "text");
    const nums = all.filter((t) => "data-self-v" in t.at || "data-end" in t.at).map(boxOf);
    const rest = all.map(boxOf);
    const why = `幅 ${px}・${n}日・帯 ${banded}・終わり ${end}・${at + 1}日目 ${spike}`;
    for (const n of nums) for (const o of rest) if (n.text !== o.text && n.l < o.r && o.l < n.r && n.t < o.b && o.t < n.b) out.push(`${why}：${n.text} と ${o.text}`);
    const d = /<path data-line="true" d="([^"]+)"/.exec(s)![1]!;
    const pts = [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)(?=[CL]|$)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
    expect(pts.length).toBe(n);
    for (const n of nums) for (let i = 1; i < pts.length; i++) for (let k = 0; k <= 20; k++) {
      const [x, y] = [pts[i - 1]!.x + ((pts[i]!.x - pts[i - 1]!.x) * k) / 20, pts[i - 1]!.y + ((pts[i]!.y - pts[i - 1]!.y) * k) / 20];
      if (x > n.l && x < n.r && y > n.t && y < n.b) out.push(`${why}：${n.text} に線`);
    }
  }
  expect([...new Set(out)]).toEqual([]);
});
