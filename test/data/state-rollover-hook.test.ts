// @vitest-environment jsdom
// 開いたまま日付が変わったとき（12/14 渡辺さん b）の、画面の状態のつなぎ（useViewState が 1 分ごとに日付を確かめて rollover を呼ぶ）。
// 時計を 12/13 23:59（日本時間）から 12/14 0:01 へ進める。開いたときの対象日は今日（12/13）なので、12/14 へ移る。
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useViewState } from "../../src/state";

let seen: { target: string; today: string } | null = null;
function Probe() {
  const s = useViewState();
  seen = { target: s.view.target, today: s.today };
  return null;
}

describe("開いたまま日付が変わったとき：画面の状態のつなぎ", () => {
  afterEach(() => vi.useRealTimers());
  it("今日（12/13）を見ていたら、0 時を過ぎて 1 分以内に今日と対象日が 12/14 になる", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date("2026-12-13T14:59:00Z")); // 12/13 23:59 日本時間
    localStorage.clear();
    sessionStorage.clear();
    const root = createRoot(document.createElement("div"));
    await act(async () => root.render(createElement(Probe)));
    expect(seen).toEqual({ target: "2026-12-13", today: "2026-12-13" });
    vi.setSystemTime(new Date("2026-12-13T15:01:00Z")); // 12/14 0:01
    await act(async () => vi.advanceTimersByTime(60_000));
    expect(`${seen?.today} ${seen?.target}`).toBe("2026-12-14 2026-12-14");
    root.unmount();
  });
});
