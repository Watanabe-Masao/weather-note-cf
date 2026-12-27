// @vitest-environment jsdom
// 下の帯のズレ（2026-12-27 渡辺さんの録画）：キーボードのあとに縮んだままの「見えている範囲」を、測り直させて戻す。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { healViewport, remeasure, takesInput, viewportIsOff } from "../../src/viewportHeal";

const SCREEN = 844;
const KEYBOARD = 336; // 録画で測ったずれ

let vv: EventTarget & { height: number; offsetTop: number; scale: number };
let root: HTMLElement;
const $ = (id: string) => document.getElementById(id)!;
let flips: number;
let stop: () => void;

/** root が外れて戻った回数を数え、heals なら、そのとき縮みも直る端末のまね。 */
function start({ standalone = true, heals = true } = {}) {
  Object.defineProperty(navigator, "standalone", { value: standalone, configurable: true });
  let display = "";
  Object.defineProperty(root.style, "display", {
    configurable: true,
    get: () => display,
    set: (v: string) => {
      if (v === "none") {
        flips++;
        if (heals) Object.assign(vv, { height: SCREEN, offsetTop: 0 });
      }
      display = v;
    },
  });
  stop = healViewport(root);
}
const fire = (el: EventTarget, type: string, more: object = {}) => el.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), more));
const stuck = () => Object.assign(vv, { height: SCREEN - KEYBOARD, offsetTop: KEYBOARD });

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="root"><div id="strip"></div><button id="b"></button></div><input id="i"><input id="r" type="range"><select id="s"></select>';
  vv = Object.assign(new EventTarget(), { height: SCREEN, offsetTop: 0, scale: 1 });
  vi.stubGlobal("visualViewport", vv);
  vi.stubGlobal("innerHeight", SCREEN);
  vi.stubGlobal("scrollTo", vi.fn());
  root = $("root");
  flips = 0;
  stop = () => {};
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("縮んだままかの判断", () => {
  it("キーボードの分だけ縮んだ・ずれたら、ずれと見る", () => {
    expect(viewportIsOff({ height: SCREEN - KEYBOARD, offsetTop: 0, scale: 1 }, SCREEN)).toBe(true);
    expect(viewportIsOff({ height: SCREEN, offsetTop: KEYBOARD, scale: 1 }, SCREEN)).toBe(true);
  });
  it("ふだんの画面と、指で広げている間は、ずれと見ない", () => {
    expect(viewportIsOff({ height: SCREEN, offsetTop: 0, scale: 1 }, SCREEN)).toBe(false);
    expect(viewportIsOff({ height: SCREEN / 2, offsetTop: 200, scale: 2 }, SCREEN)).toBe(false);
  });
  it("字を打つ所・選ぶ所だけを、入力中と見る", () => {
    expect([$("i"), $("s"), $("r"), $("b"), null].map(takesInput)).toEqual([true, true, false, false, false]);
  });
});

describe("測り直し", () => {
  it("入力が終わっても縮んだままなら、1回で戻す", () => {
    start();
    $("i").focus();
    stuck();
    fire(vv, "resize");
    vi.advanceTimersByTime(1000);
    expect(flips, "入力中は触らない").toBe(0);
    $("i").blur();
    vi.advanceTimersByTime(2000);
    expect(flips).toBe(1);
    expect(root.style.display).toBe("");
  });
  it("指が付いている間は待ち、離れてから戻す", () => {
    start();
    stuck();
    fire(document, "touchstart", { touches: [1] });
    fire(vv, "scroll");
    vi.advanceTimersByTime(1000);
    expect(flips).toBe(0);
    fire(document, "touchend", { touches: [] });
    vi.advanceTimersByTime(1000);
    expect(flips).toBe(1);
  });
  it("直らない端末では2回でやめ、次に入力したらまた試す", () => {
    start({ heals: false });
    stuck();
    for (let i = 0; i < 10; i++) {
      fire(vv, "scroll");
      vi.advanceTimersByTime(1000);
    }
    expect(flips).toBe(2);
    $("i").focus();
    $("i").blur();
    vi.advanceTimersByTime(5000);
    expect(flips).toBe(4);
  });
  it("縮んでいなければ何もしない。ブラウザのタブでも何もしない", () => {
    start();
    fire(vv, "scroll");
    vi.advanceTimersByTime(1000);
    expect(flips).toBe(0);
    stop();
    start({ standalone: false });
    stuck();
    fire(vv, "scroll");
    vi.advanceTimersByTime(1000);
    expect(flips).toBe(0);
  });
  it("画面と、中の横に送る欄の位置を戻す", () => {
    const strip = $("strip");
    strip.scrollLeft = 120;
    vi.stubGlobal("scrollY", 500);
    const to = vi.fn();
    strip.scrollTo = to; // jsdom には無い
    remeasure(root);
    expect(to).toHaveBeenCalledWith({ top: 0, left: 120, behavior: "instant" });
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 500, left: 0, behavior: "instant" });
  });
});
