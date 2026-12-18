// @vitest-environment jsdom
// rd-23：日の帯（src/ui/Strip.tsx）は、外から日が変わると（◀ ▶・今日へ・カレンダー）その日へ滑り、滑りが止まったかを
// 少し待ってから確かめる（settle、0.14 秒）。前の滑りの確かめが残ったまま次の日へ変わると、新しい滑りが動き出す前に
// 前の位置で「止まった」と見て、前の日を選び直していた（e2e の H4〜H7 で ◀ の Enter が効かなかった形）。
// 実際に壊れた道筋をそのまま作る：滑りが止まる → 0.1 秒後に ◀（日が変わる）→ 新しい滑りがまだ動かないうちに前の確かめの時刻が来る。
// jsdom には配置もスクロールも無いので、帯の幅（列 100px）とスクロールの位置・滑りを手で動かす（滑りの途中の位置は試験が決める）。
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { addDays, daysBetween } from "../../shared/dates";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as Record<string, unknown>).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
// test の型の確かめは jsx を読まないので、部品は名前を式で作って読み込む（test/quality/comparisons.test.ts と同じ）。
const Strip = (await import(/* @vite-ignore */ `../../src/ui/${"Strip"}.tsx`)).Strip as (p: Record<string, unknown>) => null;

const COL = 100; // 列の幅（帯の幅 700px ÷ 7 列）
const START = "2026-11-01";
const DATES = daysBetween(START, addDays(START, 20));
const at = (d: string) => DATES.indexOf(d) * COL; // その日が真ん中に来るスクロールの位置（scrollFor）

// 帯のスクロールを手で持つ。scrollTo は「どこへ・滑るか」を覚えるだけで、位置は試験が動かす（instant だけはその場で動く）。
const pos = new WeakMap<Element, number>();
const calls: { left: number; behavior: string }[] = [];
const saved: Record<string, PropertyDescriptor | undefined> = {};
beforeAll(() => {
  const p = HTMLElement.prototype;
  for (const k of ["clientWidth", "scrollLeft", "scrollTo"]) saved[k] = Object.getOwnPropertyDescriptor(p, k) ?? Object.getOwnPropertyDescriptor(Element.prototype, k);
  Object.defineProperty(p, "clientWidth", { configurable: true, get: () => 7 * COL });
  Object.defineProperty(p, "scrollLeft", {
    configurable: true,
    get(this: Element) {
      return pos.get(this) ?? 0;
    },
    set(this: Element, v: number) {
      pos.set(this, v);
    },
  });
  Object.defineProperty(p, "scrollTo", {
    configurable: true,
    value(this: HTMLElement, o: { left: number; behavior: string }) {
      calls.push(o);
      if (o.behavior === "instant") scrollEl(this, o.left);
    },
  });
});
afterAll(() => {
  for (const [k, d] of Object.entries(saved)) if (d) Object.defineProperty(HTMLElement.prototype, k, d);
  else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k];
});
afterEach(() => {
  vi.useRealTimers();
  calls.length = 0;
  document.body.innerHTML = "";
});

/** 位置を動かして、ブラウザと同じく scroll を知らせる。 */
function scrollEl(el: Element, left: number) {
  pos.set(el, left);
  el.dispatchEvent(new Event("scroll"));
}
/** 滑り：from から to まで、16ms ごとに 10 こまで動く（最後のこまで to に着く）。 */
function glide(el: Element, from: number, to: number) {
  for (let i = 1; i <= 10; i++) {
    act(() => scrollEl(el, from + ((to - from) * i) / 10));
    act(() => vi.advanceTimersByTime(16));
  }
}

function mount(center: string, onSettle: (d: string) => void) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const props = (c: string) => ({ id: "target", dates: DATES, center: c, onSettle, onGesture: () => {}, renderColumn: (d: string) => d });
  act(() => root.render(createElement(Strip, props(center))));
  const el = host.querySelector(".strip")!;
  return { el, move: (c: string) => act(() => root.render(createElement(Strip, props(c)))) };
}

describe("rd-23 日の帯：前の滑りの確かめが、次の日の滑りを前の日に戻さない", () => {
  it("滑りが止まった 0.1 秒後に日が変わり、新しい滑りが動き出す前に前の確かめの時刻が来ても、前の日を選び直さない", () => {
    vi.useFakeTimers();
    const settled: string[] = [];
    const D10 = DATES[10];
    const D11 = DATES[11];
    const s = mount(D10, (d) => settled.push(d));
    act(() => vi.advanceTimersByTime(500)); // 最初の配置（その場で置く）の確かめを済ませる
    expect(s.el.scrollLeft).toBe(at(D10));

    // 今日へ（D11）：滑って止まる。
    s.move(D11);
    expect(calls.at(-1)).toEqual({ left: at(D11), behavior: "smooth" });
    glide(s.el, at(D10), at(D11));
    // 止まってから 0.1 秒（確かめの 0.14 秒より前）に ◀ の Enter：日は D10 へ。
    act(() => vi.advanceTimersByTime(100 - 16));
    s.move(D10);
    expect(calls.at(-1)).toEqual({ left: at(D10), behavior: "smooth" });
    // 新しい滑りがまだ動かないうちに、前の滑りの確かめの時刻（止まってから 0.14 秒）を過ぎる。
    act(() => vi.advanceTimersByTime(60));
    expect(settled, "前の滑りの確かめが、まだ D11 にいる帯を見て D11 を選び直した").toEqual([]);
    // そのあと新しい滑りが D10 に着いて止まっても、日は選び直さない（外から決めた日へ着いただけ）。
    glide(s.el, at(D11), at(D10));
    act(() => vi.advanceTimersByTime(500));
    expect(settled).toEqual([]);
  });

  it("対照：指で動かして止めたときは、止まった所の日を選ぶ（確かめそのものは残っている）", () => {
    vi.useFakeTimers();
    const settled: string[] = [];
    const s = mount(DATES[10], (d) => settled.push(d));
    act(() => vi.advanceTimersByTime(500));
    act(() => s.el.dispatchEvent(new Event("touchstart", { bubbles: true })));
    glide(s.el, at(DATES[10]), at(DATES[12]));
    act(() => s.el.dispatchEvent(new Event("touchend", { bubbles: true })));
    act(() => vi.advanceTimersByTime(500));
    expect(settled).toEqual([DATES[12]]);
  });
});
