// 記事の面の図（src/ui/lookback）の字の置き場：図の中の字どうしは重ねず、図の外に出さない（2026-12-27、12/12・14・15 の記事で重なった）。
// 値を大きく振って、どの日の形でも守られるかを見る。字の幅は見積もり（tickWidth）なので、本当の画面では e2e/lookback.py が見る。
import { readFileSync } from "node:fs";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LOOKBACK_LIMITS, type LookbackArticle, type LookbackPosGraph, readLookbackArticle } from "../../shared/lookback";
import { tickWidth } from "../../src/ui/figures/figures";
import { pairAt } from "../../src/ui/figures/scale";
import { DaySkyFigure, SkyKey } from "../../src/ui/lookback/DaySkyFigure";
import { PosFig } from "../../src/ui/lookback/PosFig";
import { ForecastAxisFig, PrevFig } from "../../src/ui/lookback/SideFigs";

const made = JSON.parse(readFileSync("e2e/lookback-article.json", "utf8")) as { article: LookbackArticle; table: { cols: string[]; rows: string[][] }; variants: Record<string, LookbackPosGraph> };
const WIDTH = 320;
const TALL = 8; // 数字の高さ（11px の字の 7 割あまり。e2e/overlaps.js と同じ見方）

/** 重なっている字の組と、図の外に出ている字。 */
function bad(el: ReactElement): string[] {
  const html = renderToStaticMarkup(el).replace(/\u200b/g, "");
  const texts = [...html.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)].map(([, attrs, text]) => {
    const get = (k: string) => new RegExp(`(?:^| )${k}="([^"]*)"`).exec(attrs!)?.[1];
    const w = tickWidth(text!), x = Number(get("x")), y = Number(get("y")), a = get("text-anchor");
    const l = a === "middle" ? x - w / 2 : a === "end" ? x - w : x;
    return { text: text!, l, r: l + w, t: y - TALL, b: y };
  });
  expect(texts.length).toBeGreaterThan(1);
  const out = texts.filter((q) => q.l < -1 || q.r > WIDTH + 1).map((q) => `外「${q.text}」`);
  texts.forEach((p, i) => {
    for (const q of texts.slice(i + 1)) if (Math.min(p.r, q.r) - Math.max(p.l, q.l) > 1 && Math.min(p.b, q.b) - Math.max(p.t, q.t) > 0.5) out.push(`「${p.text}」と「${q.text}」`);
  });
  return out;
}
/** 値の字（.lb-num）が、棒か気温の線に重なっている所。 */
function covered(el: ReactElement): string[] {
  const html = renderToStaticMarkup(el).replace(/\u200b/g, "");
  const get = (attrs: string, k: string) => new RegExp(`(?:^| )${k}="([^"]*)"`).exec(attrs)?.[1];
  const bars = [...html.matchAll(/<rect( class="lb-(?:rain|rad)[^>]*)>/g)].map(([, a]) => ({ l: Number(get(a!, "x")), t: Number(get(a!, "y")), r: Number(get(a!, "x")) + Number(get(a!, "width")), b: Number(get(a!, "y")) + Number(get(a!, "height")) }));
  const dots = [...html.matchAll(/ points="([^"]*)"/g)].flatMap(([, p]) => {
    const q = p!.split(" ").map((s) => s.split(",").map(Number) as [number, number]);
    return q.slice(1).flatMap(([x, y], i) => Array.from({ length: 21 }, (_, k) => [q[i]![0] + ((x - q[i]![0]) * k) / 20, q[i]![1] + ((y - q[i]![1]) * k) / 20] as const));
  });
  const words = [...html.matchAll(/<text( class="lb-num[^>]*)>([^<]*)</g)].map(([, a, text]) => ({ text: text!, x: Number(get(a!, "x")), b: Number(get(a!, "y")), half: tickWidth(text!) / 2 }));
  expect(words.length).toBeGreaterThan(1);
  return words.flatMap(({ text, x, b, half }) => [
    ...(bars.some((r) => Math.min(x + half, r.r) - Math.max(x - half, r.l) > 0.5 && Math.min(b, r.b) - Math.max(b - TALL, r.t) > 0.5) ? [`「${text}」と棒`] : []),
    ...(dots.some(([dx, dy]) => dx > x - half && dx < x + half && dy > b - TALL && dy < b) ? [`「${text}」と線`] : []),
  ]);
}
/** 決まった並びの乱数（毎回同じ）。 */
const rand = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const r1 = (v: number) => Math.round(v * 10) / 10;
const pos = (graph: LookbackPosGraph) => createElement(PosFig, { fig: { cap: "題", graph, ...made.table } });

describe("記事の面の図の字の置き場", () => {
  it("作りものの記事は、アプリが受け取る形", () => {
    for (const [name, graph] of Object.entries(made.variants)) expect(readLookbackArticle({ ...made.article, posFig: { cap: name, graph, ...made.table } }), name).toMatchObject({ ok: true });
  });
  it.each(Object.entries(made.variants))("位置の図：%s", (_, graph) => {
    expect(bad(pos(graph))).toEqual([]);
  });
  it("図の中の数：数えた物（回・日）は整数、測った値と端数のある平均は小数 1 桁", () => {
    const text = (v: number, unit: string) => renderToStaticMarkup(pos({ kind: "series", unit, s: [{ d: "1/5", v: 11 }, { d: "1/6", v }], marks: [1] }));
    expect(text(24, "回")).toContain("1/6 24回");
    expect(text(4.9, "日")).toContain("1/6 4.9日");
    expect(text(13, "℃")).toContain("1/6 13.0℃");
    expect(text(9, "時間")).toContain("1/6 9.0時間");
  });
  it("一日の空の帯：みぞれは雪と分けて、名前も印も「みぞれ」", () => {
    const day = { ...made.article.day, sky: made.article.day.sky.map((_, i) => (i === 20 ? ("sleet" as const) : ("clear" as const))) };
    const html = renderToStaticMarkup(createElement(DaySkyFigure, { day })) + renderToStaticMarkup(createElement(SkyKey, { day }));
    expect(html).toContain("21時 みぞれ");
    expect(html).toContain('class="lb-sky sleet"');
    expect(html).not.toContain("雪");
    const fc = { ...made.article.forecast!, three: [{ h: 0, sky: "みぞれ", wind: "", as: "sleet" as const }] };
    expect(renderToStaticMarkup(createElement(SkyKey, { day: made.article.day, fc }))).toContain("みぞれ");
  });
  it("位置の図：この日が幅のどこにあっても（端・すぐ外・まん中）", () => {
    const out: string[] = [];
    for (let v = 0; v <= 100; v++) for (const band of [[52, 90], [5, 20], [40, 60]]) out.push(...bad(pos({ kind: "ruler", unit: "時間", v: v / 10, band: [band[0]! / 10, band[1]! / 10], axis: [0, 10] })));
    expect(out).toEqual([]);
  });
  it("位置の図：この日が何番目でも", () => {
    const vals = Array.from({ length: 38 }, (_, i) => r1(60 * 0.88 ** i));
    expect(vals.flatMap((v, i) => bad(pos({ kind: "rank", unit: "mm", vals, v, at: i, clip: 45 })))).toEqual([]);
  });
  it("位置の図：何本並べても棒が消えず、この日の棒は 3 より細くならない", () => {
    for (let n = 1; n <= LOOKBACK_LIMITS.posRank; n++) {
      const vals = Array.from({ length: n }, (_, i) => r1(9.7 * (1 - i / n)));
      for (const at of new Set([0, Math.floor(n / 2), n])) {
        const g = { kind: "rank" as const, unit: "時間", vals, v: at === n ? 0 : vals[at]!, at };
        const bars = [...renderToStaticMarkup(pos(g)).matchAll(/<rect class="lb-pos-bar( me)?" x="([^"]*)" y="[^"]*" width="([^"]*)" height="([^"]*)"/g)].map(([, me, x, w, h]) => ({ me: !!me, x: Number(x), w: Number(w), h: Number(h) }));
        expect(bars.length).toBe(n + 1);
        expect(bars.filter((b) => !(b.w > 0.5 && b.h > 0 && b.x >= 0 && b.x + b.w <= WIDTH))).toEqual([]);
        expect(bars.filter((b) => b.me).map((b) => b.w >= 3)).toEqual([true]);
        expect(bad(pos(g))).toEqual([]);
      }
    }
  });
  it("予報と記録の図：線・点・帯は、右の目盛りの字の手前で終わる", () => {
    const html = renderToStaticMarkup(createElement(ForecastAxisFig, { fc: made.article.forecast!, day: made.article.day }));
    const xs = [...html.matchAll(/ points="([^"]*)"/g)].flatMap(([, p]) => p!.split(" ").map((q) => Number(q.split(",")[0])));
    const ticks = [...html.matchAll(/<text class="lb-axis" x="320" [^>]*text-anchor="end">([^<]*)</g)].map(([, t]) => 320 - tickWidth(t!.replace(/\u200b/g, "")));
    expect(ticks.length).toBeGreaterThan(0);
    expect(Math.max(...xs)).toBeLessThan(Math.min(...ticks));
  });
  it("予報と記録の図：記録の線は、予報と同じ 0 時から始まる（前の日の 24 時の値）。値の無い記事では 1 時から", () => {
    const draw = (day: LookbackArticle["day"]) => renderToStaticMarkup(createElement(ForecastAxisFig, { fc: made.article.forecast!, day })).replace(/\u200b/g, "");
    const line = (html: string, cls: string) => new RegExp(`class="${cls}" points="([^"]*)"`).exec(html)![1]!.split(" ").map((q) => q.split(",").map(Number));
    const { temp0: _, ...without } = made.article.day;
    const hot = Math.max(...without.temp.filter((v): v is number => v != null)) + 1;
    const [withZero, before] = [draw({ ...without, temp0: hot }), draw(without)];
    expect([line(withZero, "lb-temp").length, line(withZero, "lb-temp")[0]![0], line(withZero, "lb-fc-line")[0]![0]]).toEqual([25, 0, 0]);
    expect(line(before, "lb-temp").length).toBe(24);
    expect(line(before, "lb-temp")[0]![0]).toBeGreaterThan(0);
    // 0 時がいちばん高い日（12/26 など）は、0 時と書く。
    expect(withZero).toContain(`記録 0時 ${hot.toFixed(1)}℃`);
  });
  it("位置の図：印が 1〜4 つ、どの日にあっても", () => {
    const next = rand(7), out: string[] = [];
    for (let k = 0; k < 600; k++) {
      const n = 10 + Math.floor(next() * 40);
      const s = Array.from({ length: n }, (_, i) => ({ d: `${i < 30 ? 11 : 12}/${(i % 30) + 1}`, v: r1(5 + next() * 15) }));
      const marks = [...new Set([n - 1, ...Array.from({ length: Math.floor(next() * 4) }, () => Math.floor(next() * n))])];
      out.push(...bad(pos({ kind: "series", unit: "℃", ...(k % 3 ? { tone: k % 3 === 1 ? ("hot" as const) : ("cold" as const) } : {}), ...(k % 2 ? { line: { v: 12, label: "12℃" } } : {}), s, marks })));
    }
    expect(out).toEqual([]);
  });
  it("前の日との比べ：寒暖差が 0.1℃ の日も", () => {
    const next = rand(11), out: string[] = [];
    for (let k = 0; k < 600; k++) {
      const min = r1(-3 + next() * 20), max = r1(min + 0.1 + next() * (k % 2 ? 3 : 14)), prevMax = r1(max - 9 + next() * 18), lo = r1(max - 6 + next() * 8);
      out.push(...bad(createElement(PrevFig, { prev: { ...made.article.prev!, max: prevMax, ...(k % 3 ? { band: [lo, r1(lo + 3)] as [number, number] } : {}) }, max, min })));
    }
    expect(out).toEqual([]);
  });
  it("一日の空と、予報と記録の図：いちばん高い時・日差し・雨がどの時刻でも", () => {
    const next = rand(13), out: string[] = [];
    for (let k = 0; k < 600; k++) {
      const top = Math.floor(next() * 24), wide = 1 + next() * 14, wet = Math.floor(next() * 24), sun = 7 + Math.floor(next() * 9), most = 10 + next() * 900;
      const day: LookbackArticle["day"] = {
        ...made.article.day,
        ...(k % 2 ? { temp0: r1(16 - (top / 24) * wide + (next() * 4 - 1)) } : {}),
        temp: Array.from({ length: 24 }, (_, i) => r1(16 - (Math.abs(i - top) / 24) * wide)),
        rain: Array.from({ length: 24 }, (_, i) => r1(Math.max(0, 5 - Math.abs(i - wet)))),
        rad: Array.from({ length: 24 }, (_, i) => (i < 7 || i > 17 ? 0 : Math.round(most / (1 + Math.abs(i - sun))))),
      };
      const fcTop = Math.floor(next() * 8);
      const fc = { ...made.article.forecast!, three: made.article.forecast!.three.map((t, i) => ({ ...t, temp: Math.round(15 + next() * 4 - Math.abs(i - fcTop)) })) };
      out.push(...bad(createElement(DaySkyFigure, { day })), ...bad(createElement(ForecastAxisFig, { fc, day })));
    }
    expect(out).toEqual([]);
  });
  it("一日の空：値の字は、棒にも気温の線にも重ねない（12/14 は、1 時の雨の「4.0mm」が棒に重なった）", () => {
    const next = rand(17), out: string[] = [];
    for (let k = 0; k < 24 * 30; k++) {
      const wet = k % 24, top = Math.floor(next() * 24), wide = 1 + next() * 14, sun = 7 + Math.floor(next() * 9), most = 10 + next() * 900;
      const day: LookbackArticle["day"] = {
        ...made.article.day,
        temp: Array.from({ length: 24 }, (_, i) => r1(16 - (Math.abs(i - top) / 24) * wide + next())),
        rain: Array.from({ length: 24 }, (_, i) => (i === wet ? r1(4 + next() * 40) : next() < 0.5 ? 0 : r1(next() * 4))),
        // 日の出は、冬は 8 時の欄から、夏は 6 時の欄から（「5時までは0」の字の左に余りが無い）。
        rad: Array.from({ length: 24 }, (_, i) => (i < 5 + (k % 3) || i > 17 ? 0 : i < 7 ? 3 + 40 * (i - 5) : Math.round(most * (i === sun ? 1 : next())))),
      };
      out.push(...covered(createElement(DaySkyFigure, { day })), ...bad(createElement(DaySkyFigure, { day })));
    }
    expect(out).toEqual([]);
  });
  it("同じ段の 2 つの字は、離れていれば動かさず、近ければ左右へ同じだけ離す", () => {
    const within = { x0: 0, x1: 320 };
    expect(pairAt({ x: 100, width: 40 }, { x: 200, width: 40 }, within)).toEqual([100, 200]);
    expect(pairAt({ x: 150, width: 40 }, { x: 160, width: 40 }, within, 4)).toEqual([133, 177]);
    expect(pairAt({ x: 5, width: 40 }, { x: 10, width: 40 }, within, 4)).toEqual([20, 64]);
    expect(pairAt({ x: 310, width: 40 }, { x: 315, width: 40 }, within, 4)).toEqual([256, 300]);
  });
});
