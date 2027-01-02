// @vitest-environment jsdom
// 独立ページの図（年ごとの春分・秋分の瞬間）と、太陽の通り道の図を、動かして描いた絵から確かめる。点・線・字・升が、表の値と同じ所・同じ意味にあるか。
// 故障の想定：点や線の置き違い、塗りと白ぬきの逆、切りかえが効かない、入口の 1 行が消える。計算そのものは equinox-days・sun-path の試験が見る。
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { equinoxYears, EquinoxYearsFig, isLeap, KINDS } from "../../src/reading/equinoxYears";
import { ShubunSheet } from "../../src/reading/ShubunSheet";
import { ShunbunSheet } from "../../src/reading/ShunbunSheet";
import { northOf, SunPathFig } from "../../src/reading/sunPath";
import { SEKKI_LIGHT } from "../../src/koyomi/sekkiLight";
import { SekkiLightPart } from "../../src/koyomi/SekkiLightPart";

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
});
const roots: Root[] = [];
const close = () => act(() => roots.splice(0).forEach((r) => r.unmount()));
afterEach(close);
function open(el: ReactElement) {
  close();
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(el));
  const all = (q: string) => [...document.body.querySelectorAll(q)];
  return {
    all,
    one: (q: string) => document.body.querySelector(q)!,
    text: (w: string) => all("svg[role=img] text").filter((t) => t.textContent!.replaceAll("\u200b", "") === w),
    cells: () => all(".rd-scrub-says b").map((c) => c.textContent!.replaceAll("\u200b", "")),
    said: () => document.body.querySelector(".sr-only")!.textContent!.replaceAll("\u200b", ""),
    label: () => document.body.querySelector("svg[role=img]")!.getAttribute("aria-label")!,
    pick: (w: string) => act(() => (all(".rd-picks button").find((b) => b.textContent!.replaceAll("\u200b", "") === w) as HTMLButtonElement).click()),
    to: (i: number) => act(() => {
      const e = host.querySelector<HTMLInputElement>("input[type=range]")!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(e, String(i));
      e.dispatchEvent(new Event("input", { bubbles: true }));
    }),
  };
}
const num = (e: Element, k: string) => Number(e.getAttribute(k));

it("年ごとの瞬間の図：点・線・塗り・日の字・升が、その年の値と合う（春分と秋分、うるう年、0 時を越えた年、端の年）", () => {
  const f = open(createElement(EquinoxYearsFig));
  for (const kind of KINDS) {
    f.pick(kind.ja);
    const rows = equinoxYears(kind);
    for (const i of [0, 2, 3, 4, 17, 26]) {
      f.to(i);
      const now = rows[i]!, [left, right] = [`${kind.month}月${kind.left}日`, `${kind.month}月${kind.left + 1}日`];
      // 目盛りの字（左の 0 時・12 時・まん中の 0 時・12 時・右の 0 時）が等間隔で、点はその目盛りで読んだ時刻にある
      const mid = num(f.text("日本の夜の0時")[0]!, "x"), noon = f.text("12時").map((t) => num(t, "x")), zero = f.text("0時").map((t) => num(t, "x"));
      const per = (zero[1]! - zero[0]!) / 48;
      expect([mid, ...noon].map((x) => Math.round((x - zero[0]!) / per))).toEqual([24, 12, 36]);
      expect(num(f.one("line.rd-dr-tick"), "x1")).toBeCloseTo(mid, 5);
      const dots = f.all("svg[role=img] circle");
      expect(dots).toHaveLength(i + 1);
      dots.forEach((d, k) => {
        expect((num(d, "cx") - zero[0]!) / per, `${kind.ja}${rows[k]!.year}`).toBeCloseTo(rows[k]!.hour, 3);
        expect(d.classList.contains("rd-dr-sun")).toBe(rows[k]!.official);
        expect(d.classList.contains("rd-dr-ring-fill")).toBe(!rows[k]!.official);
        if (k) expect(num(d, "cy")).toBeGreaterThan(num(dots[k - 1]!, "cy"));
      });
      // つなぐ線は、前の年の点から次の年の点まで
      const ways = f.all("line.rd-dr-before");
      expect(ways).toHaveLength(i);
      ways.forEach((w, k) => expect([num(w, "x1"), num(w, "y1"), num(w, "x2"), num(w, "y2")]).toEqual([num(dots[k]!, "cx"), num(dots[k]!, "cy"), num(dots[k + 1]!, "cx"), num(dots[k + 1]!, "cy")]));
      // 日の字：左右の置き場所と、その年の日だけ太い。薄い面は 0 時の右
      expect([num(f.text(left)[0]!, "x") < mid, num(f.text(right)[0]!, "x") > mid]).toEqual([true, true]);
      expect([left, right].map((w) => f.text(w)[0]!.classList.contains("rd-dt-strong"))).toEqual([now.hour < 24, now.hour >= 24]);
      expect(num(f.one("rect.rd-dr-shade"), "x")).toBeCloseTo(mid, 5);
      const year = f.text(String(now.year))[0]!;
      expect(Math.abs(num(year, "y") - num(dots[i]!, "cy"))).toBeLessThan(6);
      expect(f.cells().slice(1)).toEqual([now.hour < 24 ? left : right, now.year <= 2027 ? "発表された暦" : "計算の予想"]); // 暦要項の表に 2028 年を足したら、ここも足す
      expect(f.label()).toContain(`左なら ${kind.left} 日、右なら ${kind.left + 1} 日`);
      expect(f.said()).toContain(i === 0 ? "" : isLeap(now.year) ? "うるう年。前の年より、およそ18時間はやい。" : "前の年より、およそ6時間おそい。");
    }
    // つまみの印は、うるう年の所だけ
    f.to(26);
    const marks = f.all("span.tick").map((e) => (e as HTMLElement).style.left);
    const thumbAt = (k: number) => Number.parseFloat(marks[0]!) + ((Number.parseFloat(marks.at(-1)!) - Number.parseFloat(marks[0]!)) * k) / 24; // 印の両端は 2024 年と 2048 年
    expect(marks.map(Number.parseFloat)).toEqual(rows.flatMap((r, k) => (isLeap(r.year) ? [expect.closeTo(thumbAt(k), 3)] : [])));
    expect(Number.parseFloat(marks[0]!)).toBeCloseTo(0, 3);
    expect(Number.parseFloat(marks.at(-1)!)).toBeCloseTo((24 / 26) * 100, 3);
  }
});

it("通り道の図：太陽は空の輪でも開いた線でもその場所にあり、線の北・南と 45 度の帯が正しい側にある", () => {
  for (const [term, own] of [["risshun", 315], ["shunbun", 0], ["rittou", 225]] as const) {
    const f = open(createElement(SunPathFig, { term }));
    const flatLine = f.all("line.rd-dr-tick").at(-1)!; // 下の、赤道の線
    const mid = num(flatLine, "y1");
    const curve = f.all("path.rd-dr-main").at(-1)!.getAttribute("d")!.match(/-?[\d.]+ -?[\d.]+/g)!.map((p) => p.split(" ").map(Number) as [number, number]);
    for (const i of [0, 90, 135, 180, 270, 315]) {
      f.to(i);
      const lon = own - 180 + i, north = northOf(lon);
      const [sky, flat] = f.all("circle.rd-dr-sun") as [Element, Element];
      // 開いた線：曲線の上にあり、北なら赤道の線より上
      const on = curve[Math.round(i / 3)]!;
      expect(Math.abs(num(flat, "cx") - on[0]) + Math.abs(num(flat, "cy") - on[1]), `${term}${i}`).toBeLessThan(0.2);
      if (Math.abs(north) > 1) expect(Math.sign(mid - num(flat, "cy"))).toBe(Math.sign(north));
      else expect(num(flat, "cy")).toBeCloseTo(mid, 1);
      // 空の輪：春分・夏至・秋分・冬至の場所では、名前の印（小さい輪）に重なる
      if (((lon % 90) + 90) % 90 === 0) {
        const k = (((lon % 360) + 360) % 360) / 90;
        const ring = f.all('circle.rd-dr-ring-fill[r="3"]')[k]!;
        expect(Math.hypot(num(sky, "cx") - num(ring, "cx"), num(sky, "cy") - num(ring, "cy"))).toBeLessThan(0.01);
      }
    }
    // 45 度の帯：その話の節気の両どなり（冬至から立春まで、立春から春分まで）
    const names = f.all("svg[role=img] rect.rd-dr-shade").map((e) => [num(e, "x"), num(e, "x") + num(e, "width")]);
    const xOf = (d: number) => curve[Math.round((d - own + 180) / 3)]![0];
    if (own % 90 === 0) expect(names).toHaveLength(0);
    else [-45, 0].forEach((d, k) => {
      expect(Math.abs(names[k]![0]! - xOf(own + d))).toBeLessThan(2);
      expect(Math.abs(names[k]![1]! - xOf(own + d + 45))).toBeLessThan(2);
    });
  }
});

it("独立ページへの入口：春分・秋分の読みものに 1 行ずつ、暦の扉は春分と秋分だけ", () => {
  const TITLE = "春分の日と秋分の日は、どう決まる？";
  const rows = (f: ReturnType<typeof open>, q: string) => f.all(`${q} b`).map((b) => b.textContent!.replaceAll("\u200b", "")).filter((w) => w === TITLE);
  for (const Sheet of [ShunbunSheet, ShubunSheet]) expect(rows(open(createElement(Sheet, { onClose: () => {} })), ".rd-go"), Sheet.name).toHaveLength(1);
  for (const term of Object.keys(SEKKI_LIGHT)) {
    const f = open(createElement(SekkiLightPart, { term, light: SEKKI_LIGHT[term]! } as Parameters<typeof SekkiLightPart>[0]));
    expect(rows(f, ".koyomi-sekki-link"), term).toHaveLength(term === "春分" || term === "秋分" ? 1 : 0);
  }
});
