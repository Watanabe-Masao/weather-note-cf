// @vitest-environment jsdom
// 日付の指定はその日かぎり（12/20 渡辺さん）の、開いたときのつなぎ：前の日に選んだカスタムが保存に残っていても、次の日に開くと
// 決まった比べ方で比べる日を決める。その日のうちなら、選んだ日付のまま。
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useViewState } from "../../src/state";

let seen: { mode: string; compare: string | null } | null = null;
function Probe() {
  const s = useViewState();
  seen = { mode: s.view.mode, compare: s.compareDate };
  return null;
}

async function openOn(utc: string, saved: unknown) {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(utc));
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("weather-note:view", JSON.stringify(saved));
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(createElement(Probe)));
  root.unmount();
  return seen;
}

describe("開いたとき：日付の指定はその日かぎり", () => {
  afterEach(() => vi.useRealTimers());
  const pick = { day: "2026-12-20", linked: true, mode: "custom", offset: -379, compare: "2025-12-06" };
  it("12/20 に選んだ 379日前：12/20 に開くと 2025/12/6", async () => {
    expect(await openOn("2026-12-20T03:00:00Z", { linked: true, mode: "sameWeekday", offset: -364, single: false, pick })).toEqual({ mode: "custom", compare: "2025-12-06" });
  });
  it("12/20 に選んだ 379日前：12/21 に開くと前年の同じ曜日（2025/12/22）", async () => {
    expect(await openOn("2026-12-21T03:00:00Z", { linked: true, mode: "sameWeekday", offset: -364, single: false, pick })).toEqual({ mode: "sameWeekday", compare: "2025-12-22" });
  });
  it("前の版の保存（カスタムだけ、日の印なし）：前年の同じ日付（2025/12/21）", async () => {
    expect(await openOn("2026-12-21T03:00:00Z", { linked: true, mode: "custom", offset: -379, single: false })).toEqual({ mode: "sameDate", compare: "2025-12-21" });
  });
});
