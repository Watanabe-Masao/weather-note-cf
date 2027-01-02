// @vitest-environment jsdom
// 秋分の図を動かした途中の、字・向き・町（読み手の指摘：はじめの状態だけでは「長い／短い」「早い／遅い」の逆が見つからない）。
// 期待値は、shared/sunTimes の計算を、図の部品を通さずに数えた物。
import { act, createElement, type FunctionComponent } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import { solarNoon, solarTimes, stationLatLon } from "../../shared/sunTimes";
import { addDays } from "../../src/reading/playFigs";
import { SHUBUN_DAYS as D } from "../../src/reading/shubun";
import { BandShiftFig, NoonYearFig, NOON_MARKS } from "../../src/reading/shubunFigs";
import { SHUBUN_READING } from "../../src/reading/ShubunSheet";

beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); });
function open(Fig: FunctionComponent) {
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  act(() => createRoot(host).render(createElement(Fig)));
  const all = (q: string) => [...host.querySelectorAll(q)];
  return {
    svg: () => host.querySelector("svg")!,
    words: () => all("svg text").map((t) => t.textContent!),
    cells: () => all(".rd-scrub-says > span").map((c) => [c.children[0]!.textContent, c.children[1]!.textContent]),
    says: () => host.querySelector(".sr-only")!.textContent!,
    town: () => all("button").find((b) => b.getAttribute("aria-pressed") === "true")?.textContent,
    pick: (w: string) => act(() => (all("button").find((b) => b.textContent === w) as HTMLButtonElement).click()),
    to: (i: number) => act(() => {
      const e = host.querySelector<HTMLInputElement>("input[type=range]")!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(e, String(i));
      e.dispatchEvent(new Event("input", { bubbles: true }));
    }),
  };
}
const clock = (m: number) => `${Math.floor(Math.round(m) / 60)}:${String(Math.round(m) % 60).padStart(2, "0")}`;
const sun = (date: string, no: string) => { const at = stationLatLon(no)!, { rise, set } = solarTimes(date, at.lat, at.lon); return [rise, solarNoon(date, at.lon), set]; };
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

it("図 1：はじめは高知の秋分。夏至では、昼は長く、朝は早く、夕方は遅い。窓の見出し・時刻・向き・「窓の外」の矢印がそろう", () => {
  const f = open(BandShiftFig);
  expect(f.svg().getAttribute("aria-label")).toMatch(/^高知、9月23日/);
  f.to(days(D.shunbun, D.geshi));
  const a = sun(D.shunbun, "47893"), c = sun(D.geshi, "47893");
  const w = f.words(), from = w.indexOf("日の出");
  expect(w.slice(from)).toEqual([
    "日の出", "春分", "← 窓の外", clock(c[0]!), `${Math.round(a[0]! - c[0]!)}分早い`,
    "真昼", "春分", clock(c[1]!), `${Math.round(a[1]! - c[1]!)}分早い`,
    "日の入り", "春分", "窓の外 →", clock(c[2]!), `${Math.round(c[2]! - a[2]!)}分遅い`,
  ]);
  expect(f.cells().slice(1)).toEqual([["春分とくらべた昼", `${Math.round(c[2]! - c[0]! - a[2]! + a[0]!)}分長い`], ["くらべた夕方", `${Math.round(c[2]! - a[2]!)}分遅い`]]);
  // 帯は時刻の向き（左が朝）。6 時・12 時・18 時の字も左から
  expect(w.slice(0, 3)).toEqual(["6時", "12時", "18時"]);
  const hour = [...f.svg().querySelectorAll("text")].slice(0, 3).map((t) => Number(t.getAttribute("x")));
  expect(hour[0]! < hour[1]! && hour[1]! < hour[2]!).toBe(true);
  const band = f.svg().querySelector(".rd-band-now")!, x = (k: string) => Number(band.getAttribute(k));
  const at = (px: number) => 360 + ((px - hour[0]!) * 720) / (hour[2]! - hour[0]!);
  expect([Math.round(at(x("x1"))), Math.round(at(x("x2")))]).toEqual([Math.round(c[0]!), Math.round(c[2]!)]);
});
it("図 1：春分の日は、「同じ」と言う。町を選ぶと、その町の時刻になる", () => {
  const f = open(BandShiftFig);
  f.to(0);
  expect(f.cells().slice(1).map((x) => x[1])).toEqual(["同じ", "同じ"]);
  f.pick("札幌");
  expect(f.says()).toMatch(/^札幌、3月21日、春分。/);
  expect(sun(D.shunbun, "47412").map(clock).filter((t) => !f.words().includes(t))).toEqual([]);
});
it("図 2：升の 3 つは、真昼・速さ・傾きの順で、向きも合う。点は真昼の線の上。上が遅い、下が早い", () => {
  const f = open(NoonYearFig);
  const k = days("2027-01-01", "2027-11-03"), noon = solarNoon(addDays("2027-01-01", k), 135) - 720;
  f.to(k);
  // 11 月 3 日：真昼は約 16.5 分早い。速さの分も傾きの分も早い（NOAA の式を別に数えた値：−6.6 と −9.8）
  const v = f.cells().map(([w, t]) => [w, t!.slice(-2), parseFloat(t!)] as const);
  expect(v.map(([w, t]) => [w, t])).toEqual([["真昼は、平均より", "早い"], ["進む速さの分", "早い"], ["自転軸の傾きの分", "早い"]]);
  expect(v[0]![2]).toBeCloseTo(-noon, 1);
  expect(v[1]![2] < 7.5 && v[2]![2] > 9).toBe(true);
  const text = (w: string) => [...f.svg().querySelectorAll("text")].find((t) => t.textContent!.includes(w))!, y = (e: Element, k = "y") => Number(e.getAttribute(k));
  expect(y(text("遅い（分）"))).toBeLessThan(y(text("平均")));
  expect(y(text("↓ 早い"))).toBeGreaterThan(y(text("平均")));
  const tens = [...f.svg().querySelectorAll("text")].filter((t) => t.textContent === "10").map((t) => y(t));
  const shown = ((y(f.svg().querySelector(".rd-dr-sun")!, "cy") + 4 - y(text("平均"))) * 20) / (tens[1]! - tens[0]!);
  expect(shown).toBeCloseTo(-noon, 1);
  // 凡例：見本の線の型と名前の組が、本文の図の線と同じ（破線＝傾き）
  const key = [...f.svg().querySelectorAll("g")].filter((g) => /の分$|^真昼$/.test(g.textContent!)).map((g) => [g.querySelector("line")!.getAttribute("class"), g.textContent]);
  expect(key).toEqual([["rd-dr-year", "真昼"], ["rd-dr-thin", "進む速さの分"], ["rd-dr-thin rd-dr-dash", "自転軸の傾きの分"]]);
  f.to(NOON_MARKS[0][1]);
  expect(f.says()).toMatch(/^3月21日、春分。.*[^、]。$/);
  expect(f.says()).not.toContain("真昼は、春分の日");
});
it("図の説明と表の見出しの向き・日付", () => {
  const { figs } = SHUBUN_READING;
  expect(figs.bandShift!.caption).toContain("ひと目盛りが 15 分です");
  expect(figs.noonYear!.caption).toContain("上が遅い、下が早い");
  const f = open(() => SHUBUN_READING.tables as never);
  expect(f.svg()).toBeNull();
  expect([...document.querySelectorAll("th")].map((t) => t.textContent).slice(0, 4)).toEqual(["高知", "春分（3/21）", "秋分（9/23）", "差"]);
});
