// @vitest-environment jsdom
// 読みものの図の再生の速さ（2027-01-02 渡辺さん「全部のスライダーに共通で、再生スピードを規格化」、24 秒を選んだ）。
// 守る物：目盛りの数がちがう図でも、端から端まで同じ時間。途中から押したら残りのぶん。ほかの操作で動かされたら止まる。
import { act, createElement, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAY_MS, Scrub } from "../../src/reading/playFigs";

// 使っている図の目盛りの数：春分の図 2 が 20、道のり 50、冬至の扉が 92 と 152、立秋 95、一年 365、時刻 1001。27 は年
const COUNTS = [20, 27, 50, 92, 95, 152, 365, 1001];
let now = 0, jump = (_: number) => {};
const box = document.createElement("div");
let root: ReturnType<typeof createRoot> | undefined;
function Host({ count, first }: { count: number; first: number }) {
  const [v, set] = useState(first);
  now = v;
  jump = set;
  return createElement(Scrub, { count, value: v, set, label: String, ticks: [], name: "図" });
}
const show = (count: number, first: number) => {
  root = createRoot(box);
  act(() => root!.render(createElement(Host, { count, first })));
};
const press = () => act(() => box.querySelector<HTMLButtonElement>(".rd-scrub-play")!.click());
const pass = (ms: number) => {
  for (let t = 0; t < ms; t += 20) act(() => void vi.advanceTimersByTime(20));
};
const playing = () => box.querySelector(".rd-scrub-play")!.getAttribute("aria-pressed") === "true";

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
});
afterEach(() => {
  act(() => root?.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("図の再生の速さ", () => {
  it("決まりは 24 秒", () => expect(PLAY_MS).toBe(24_000));
  it.each(COUNTS)("目盛り %i の図：半分の時間でまん中、24 秒で右の端に着いて止まる", (count) => {
    show(count, 0);
    press();
    pass(PLAY_MS / 2);
    expect(Math.abs(now / (count - 1) - 0.5)).toBeLessThanOrEqual(1 / (count - 1) + 0.01);
    pass(PLAY_MS / 2 - PLAY_MS / (count - 1) - 200);
    expect(now).toBeLessThan(count - 1);
    pass(PLAY_MS / (count - 1) + 300);
    expect([now, playing()]).toEqual([count - 1, false]);
  });
  it("途中から押すと残りのぶんだけ。右の端で押すと、はじめから", () => {
    show(101, 75);
    press();
    pass(PLAY_MS / 4 + 100);
    expect([now, playing()]).toEqual([100, false]);
    press();
    pass(PLAY_MS / 2);
    expect(Math.abs(now - 50)).toBeLessThanOrEqual(1);
  });
  it("止めると動かず、もう一度押すと続きから", () => {
    show(101, 0);
    press();
    pass(2500);
    press();
    const at = now;
    pass(3000);
    expect([at > 5, now, playing()]).toEqual([true, at, false]);
    press();
    pass(2500);
    expect([now >= at + 9, now <= at + 11]).toEqual([true, true]);
  });
  it("別のアプリへ移って戻っても、いなかったぶんを飛ばさない", () => {
    show(101, 0);
    press();
    pass(2500);
    const at = now, real = performance.now.bind(performance);
    vi.spyOn(performance, "now").mockImplementation(() => real() + 60_000);
    pass(1000);
    vi.restoreAllMocks();
    expect([now > at, now <= at + 6, playing()]).toEqual([true, true, true]);
  });
  it("再生のあいだに、図の札でほかの所へ動かされたら、そこで止まる", () => {
    show(101, 0);
    press();
    pass(2000);
    act(() => jump(60));
    pass(2000);
    expect([now, playing()]).toEqual([60, false]);
  });
});
