// @vitest-environment jsdom
// 季節の空（下書き）の、文・図・シート。図の期待値は、資料から写した数（下の RECORD・AIR。soraFigs とは別に書いた）から数える。
import { act, createElement, type FunctionComponent } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { termOf } from "../../shared/solarTerms";
import stations from "../../shared/stations.json";
import { solarAltitude, solarNoon, stationLatLon } from "../../shared/sunTimes";
import { SORA, soraSentences } from "../../src/reading/sora";
import { BlueYear, VaporFall } from "../../src/reading/soraFigs";
import { FOUR, SORA_FIGS, SoraSheet } from "../../src/reading/SoraSheet";

/** 宇都宮の色見本の番号（1931 年 6 月から）と、高知の蒸気圧の平年値（8〜11 月）。 */
const RECORD = { 6: 2.8, 7: 2.9, 8: 2.9, 9: 3.7, 10: 4.7, 11: 4.8, 12: 4.5, 1: 3.6, 2: 3.5, 3: 3.0, 4: 2.9, 5: 2.4 } as Record<number, number>;
const ORDER = [6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5];
const AIR = [[8, 28.3], [9, 23.2], [10, 15.9], [11, 11.2]] as const;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
});
/** 開いた画面は、試験の終わりに片づける（あとから届く描き直しが、画面の無い所で動いて落ちないように）。 */
const roots: Root[] = [];
const close = () => act(() => roots.splice(0).forEach((r) => r.unmount()));
afterEach(close);
function open(Fig: FunctionComponent) {
  close();
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(createElement(Fig)));
  const all = (q: string) => [...document.body.querySelectorAll(q)];
  return {
    all,
    one: (q: string) => document.body.querySelector(q)!,
    text: (w: string) => all("svg text").find((t) => t.textContent === w)!,
    cells: () => all(".rd-scrub-says b").map((c) => c.textContent),
    pick: (w: string) => act(() => (all(".rd-picks button").find((b) => b.textContent === w) as HTMLButtonElement).click()),
    to: (i: number) => act(() => {
      const e = host.querySelector<HTMLInputElement>("input[type=range]")!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(e, String(i));
      e.dispatchEvent(new Event("input", { bubbles: true }));
    }),
  };
}
const num = (e: Element, k: string) => Number(e.getAttribute(k));
const mix = (e: Element) => parseFloat((e as SVGElement).style.getPropertyValue("--rd-sora-mix"));
const textOf = (id: string) => soraSentences().find((s) => s.id === id)!.text.replaceAll("\u200b", "");

it("文の番号は重ならず、資料の印は出典の表にあり、どの出典も使われている", () => {
  const ids = soraSentences().map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
  const used = new Set(soraSentences().flatMap((s) => (s.support ?? []).map((x) => (x.type === "計算" ? "N5" : x.id))));
  expect([...used].sort()).toEqual(SORA.sources.map((s) => s.id).sort());
  for (const s of SORA.sources) if (s.id !== "N5") expect(s.url, s.id).toMatch(/^https?:\/\//);
});

it("影の長さの文は、全地点・2025〜2027 年の計算で成り立つ", () => {
  expect(textOf("ka-2")).toContain("夏の真昼の影は短く、冬の真昼の影は長くなります");
  expect(textOf("ka-3")).toContain("春分のころと秋分のころの真昼の影は、同じくらいの長さ");
  const bad: string[] = [];
  for (const year of [2025, 2026, 2027]) {
    for (const { blockNo: no } of stations) {
      const at = stationLatLon(no)!;
      const shadow = (date: string) => 1 / Math.tan((solarAltitude(date, solarNoon(date, at.lon), at.lat, at.lon) * Math.PI) / 180);
      const [haru, natsu, aki, fuyu] = (["spring", "summer", "autumn", "winter"] as const).map((t) => shadow(termOf(year, t)!.date!)) as [number, number, number, number];
      if (!(natsu < haru && natsu < aki && fuyu > haru && fuyu > aki)) bad.push(`${year} ${no} 夏と冬`);
      if (Math.abs(haru / aki - 1) > 0.03) bad.push(`${year} ${no} 春と秋 ${haru / aki}`);
    }
  }
  expect(bad).toEqual([]);
});

it("本文と補足の数は、記録と平年値から出る", () => {
  const max = Math.max(...Object.values(RECORD));
  expect(ORDER.filter((m) => RECORD[m]! > max - 0.15)).toEqual([10, 11]);
  expect(textOf("ao-9")).toContain("十月と十一月に、いちばん濃く");
  // 九月からの 1 か月の増え方が、一年でいちばん大きい 2 つ
  const step = ORDER.slice(1).map((m, k) => [RECORD[m]! - RECORD[ORDER[k]!]!, m] as const).sort((a, b) => b[0] - a[0]);
  expect(step.slice(0, 2).map((x) => x[1]).sort((a, b) => a - b)).toEqual([9, 10]);
  expect(AIR[3][1] / AIR[0][1]).toBeCloseTo(0.4, 1);
  expect(soraSentences().some((s) => s.text.replaceAll("\u200b", "").includes("八月の四割ほどまで減る町"))).toBe(true);
  expect(textOf("no-5")).toMatch(/新潟56時間、高知191時間/);
  expect(191 / 56).toBeGreaterThan(3);
  expect(191 / 56).toBeLessThan(4);
  expect(textOf("fu-5")).toContain("三倍あまり");
});

it("図 1：どの月も、点の高さ・四角の色・升が記録の数と合い、左は八月のまま", () => {
  const f = open(BlueYear);
  expect(f.one(".rd-scrub-date").textContent).toBe("8月");
  const y = (w: string) => num(f.text(w), "y");
  const perOne = (y("0") - y("5")) / 5;
  const [lo, hi] = [Math.min(...Object.values(RECORD)), Math.max(...Object.values(RECORD))];
  ORDER.forEach((m, k) => {
    f.to(k);
    const v = RECORD[m]!;
    const prev = k ? RECORD[ORDER[k - 1]!]! : null;
    expect(f.cells(), `${m}月`).toEqual([
      v.toFixed(1),
      prev === null ? "はじめの月" : Math.round(Math.abs(v - prev) * 10) <= 1 ? "同じくらい" : v > prev ? "濃い" : "淡い",
      v === hi ? "いちばん濃い" : m === 10 ? "濃いころ" : v === lo ? "いちばん淡い" : [3, 4, 6, 7, 8].includes(m) ? "淡いころ" : "あいだ",
    ]);
    const now = f.one("circle.rd-dr-sun");
    expect((y("0") - 4 - num(now, "cy")) / perOne, `${m}月の点`).toBeCloseTo(v, 5);
    expect(num(now, "cx")).toBe(num(f.one(".rd-dr-now"), "x1"));
    const [left, right, ...small] = f.all(".rd-so-sky") as [Element, Element, ...Element[]];
    const want = (q: number) => ((q - lo) / (hi - lo)) * 100;
    expect(mix(left)).toBeCloseTo(want(RECORD[8]!), 3);
    expect(mix(right)).toBeCloseTo(want(v), 3);
    expect(num(right, "x")).toBeGreaterThan(num(left, "x"));
    expect(small.map((e) => +mix(e).toFixed(2))).toEqual(ORDER.map((n) => +want(RECORD[n]!).toFixed(2)));
    // 月の字は、点と小さな四角の真下。いまの月だけが強い字
    const keys = f.all("text.rd-dt-key").map((t) => t.textContent);
    expect(keys).toEqual([`${m}月`, String(m)]);
    expect(num(f.all("text.rd-dt-key")[1]!, "x")).toBe(num(now, "cx"));
    expect(num(small[k]!, "x") + num(small[k]!, "width") / 2).toBeCloseTo(num(now, "cx"), 5);
  });
  expect(f.one(".sr-only").textContent).toBe("5月。青の濃さは2.4、前の月とくらべては淡い、一年の中ではいちばん淡い。");
  expect(f.one("svg").getAttribute("aria-label")).toMatch(/六月から八月は淡く、九月から急に濃くなり、十月と十一月がいちばん濃い/);
});

it("図 2：箱の高さと線は蒸気圧に比例し、割合は八月を 100 とした数", () => {
  const f = open(VaporFall);
  const base = num(f.text("0"), "y");
  const full = num(f.one(".rd-so-vapor"), "height");
  expect(f.all(".rd-picks button").map((b) => b.textContent)).toEqual(["8月", "9月", "10月", "11月"]);
  expect(f.all("input[type=range]")).toHaveLength(0);
  AIR.forEach(([m, v], k) => {
    f.pick(`${m}月`);
    expect(f.all(".rd-picks button[aria-pressed=true]").map((b) => b.textContent)).toEqual([`${m}月`]);
    expect(f.cells()).toEqual([`${v.toFixed(1)}hPa`, `${[100, 82, 56, 40][k]}％`]);
    const box = f.one(".rd-so-vapor");
    expect(num(box, "height") / full).toBeCloseTo(v / AIR[0][1], 5);
    expect(num(box, "y") + num(box, "height")).toBeCloseTo(base, 5);
    expect(num(f.one("line.rd-dr-main"), "y1")).toBeCloseTo(num(box, "y"), 5);
    expect(f.one("text.rd-dt-key").textContent).toBe(`${m}月`);
    expect(f.all("line.rd-dr-before")).toHaveLength(3);
  });
  expect(full).toBeGreaterThan(0);
  // 読み上げの「十とすると、八・六・四」
  expect(AIR.map(([, v]) => Math.round((v / AIR[0][1]) * 10))).toEqual([10, 8, 6, 4]);
  expect(f.one("svg").getAttribute("aria-label")).toContain("八月を十とすると、九月は八、十月は六、十一月は四ほど");
  expect(f.one(".sr-only").textContent).toBe("11月。地上の水蒸気（蒸気圧）は11.2hPa、8月を100％とした割合は40％。");
});

it("シート：節 8 つ、図は青・水蒸気の順、四枚の空は初めと終わりの 2 回で、名前は終わりだけ。問い・補足・出典が出る", () => {
  const f = open(() => createElement(SoraSheet, { onClose: () => {} }));
  const words = (q: string) => f.all(q).map((e) => e.textContent!.replaceAll("\u200b", ""));
  expect(words(".rd-sora .rd-tz-title")).toEqual(["四枚の、空", "雲の、かたち", "青の、濃さ", "影の、長さ", "二つの、冬", "夏から、帰ってくる", "馬の、肥えるころ", "もう一度、四枚の空"]);
  const figs = f.all("figure.rd-fig");
  expect(figs).toHaveLength(2);
  expect(figs[0]!.textContent).toContain("青が濃い");
  expect(figs[0]!.textContent!.replaceAll("\u200b", "")).toContain(SORA_FIGS.blueYear.caption);
  expect(figs[1]!.textContent).toContain("hPa");
  expect(figs[1]!.textContent!.replaceAll("\u200b", "")).toContain(SORA_FIGS.vaporFall.caption);
  const four = f.all("figure.rd-four");
  expect(four.map((e) => e.querySelectorAll("img").length)).toEqual([4, 4]);
  expect(four.map((e) => [...e.querySelectorAll("li span")].map((x) => x.textContent!.replaceAll("\u200b", "")))).toEqual([[], FOUR.map((x) => x.name)]);
  for (const e of four) expect([...e.querySelectorAll("img")].map((i) => [i.getAttribute("src")!.match(/sora-(\w+)/)![1], i.alt])).toEqual([["cumulus", "上へ積み重なる白い雲"], ["overcast", "空をふさぐ灰色の雲"], ["pale", "少し白い青い空"], ["deep", "青い空に並ぶ小さな雲"]]);
  expect(four[1]!.closest("section")).toBe(f.all(".rd-sora section")[7]);
  expect([f.all(".rd-q").length, f.all(".rd-fold").length, f.all(".rd-sources a").length]).toEqual([4, 2, 16]);
  // 印：本文は段落ごとにまとめた番号、補足は文ごと。押す所の名前に番号が出る
  const marks = (q: string) => f.all(q).map((e) => e.getAttribute("aria-label")!.replace("出典 ", ""));
  expect(marks(".rd-sora > .rd-section .rd-ref")).toEqual(["S1、S2", "S1", "S1", "S1", "S1、S15", "S4", "S5", "S6", "S3、S6", "N5", "N5", "S7", "S8、S9", "S10", "S8", "S11", "S3", "S8", "S6、S10", "S12", "S13", "S14", "S6", "S16"]);
  expect(marks(".rd-fold .rd-ref")).toEqual(["S3", "S1", "S10", "S6", "S8、S9、S11", "S12、S13、S14"]);
  expect(words(".rd-go b")).toEqual(["「季節の、ものさし」四章へ", "秋分「同じ昼の、ちがう時刻」へ"]);
  expect(f.all(".rd-go button").map((b) => b.getAttribute("aria-haspopup"))).toEqual(["dialog", "dialog"]);
  // 段落の中の行は、原稿の改行のまま（空白の行や、行の頭の空きを作らない）
  for (const s of soraSentences()) expect(s.text, s.id).toMatch(/^\n?\S[^\n]*$/);
});
