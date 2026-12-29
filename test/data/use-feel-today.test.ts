// @vitest-environment jsdom
// 札「体感が変わったわけ」の答えの取り直し（src/data/useFeelToday.ts）：本物の取り直しの動き（取っている間・失敗・時間切れ）で確かめる。
// 札の試験（feel-reason-card.test.ts）は取り直しを止めて描くので、状態の移り変わりはここで見る。
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FEEL_COMPARE_VERSION, type FeelToday } from "../../shared/claims/feelReason";
import { useFeelToday } from "../../src/data/useFeelToday";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const TODAY = "2026-11-26";
const KEY = "weather-note:feel-today";
const clock = (at: string) => Date.parse(`${TODAY}T${at}:00+09:00`);
const answer = (over: Partial<FeelToday> = {}): FeelToday => ({ version: FEEL_COMPARE_VERSION, station: "47893", today: TODAY, yesterday: null, flow: null, cozy: null, previous: null, ...over });
const keep = (a: FeelToday, at: string) => localStorage.setItem(KEY, JSON.stringify({ answer: a, got: clock(at) }));

let seen: ReturnType<typeof useFeelToday>;
let close = () => {};
const Probe = () => ((seen = useFeelToday("47893", TODAY, true)), null);
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
async function open(at: string, fetcher: () => Promise<Response>) {
  vi.useFakeTimers({ now: clock(at) });
  vi.stubGlobal("fetch", fetcher);
  const root = createRoot(document.createElement("div"));
  const client = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
  await act(async () => root.render(createElement(QueryClientProvider, { client }, createElement(Probe))));
  close = () => act(() => root.unmount());
}
beforeEach(() => localStorage.clear());
afterEach(() => {
  close();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("届いた答えの版が違えば使わず、残してある答えも上書きしない", async () => {
  keep(answer(), "08:12");
  await open("17:00", async () => Response.json(answer({ version: FEEL_COMPARE_VERSION + 1 })));
  await pass(5_000);
  expect(seen).toMatchObject({ answer: { version: FEEL_COMPARE_VERSION }, old: { at: clock("08:12") } });
  expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ answer: answer(), got: clock("08:12") });
});
it("同じ版の新しい答えが届けば、それに替えて残す", async () => {
  keep(answer({ version: FEEL_COMPARE_VERSION - 1 }), "08:12");
  await open("17:00", async () => Response.json(answer()));
  await pass(100);
  expect(seen).toMatchObject({ answer: answer(), waiting: false, old: null });
  expect(JSON.parse(localStorage.getItem(KEY)!).answer).toEqual(answer());
});
it("古い答えは、取り直している間も古いまま。新しい答えが届くまで、取れた時刻が消えない", async () => {
  keep(answer(), "08:12");
  await open("17:00", () => new Promise((_ok, no) => setTimeout(() => no(new Error("時間切れ")), 35_000)));
  const again = new Set<boolean | undefined>();
  for (let s = 0; s < 1_500; s += 5) {
    expect(seen.old?.at, `${s} 秒`).toBe(clock("08:12"));
    again.add(seen.old!.again);
    await pass(5_000);
  }
  expect(again).toEqual(new Set([true, false]));
});
it("新しい答えも、取り直せないまま 20 分たてば古くなる", async () => {
  let ok = true;
  await open("12:00", async () => (ok ? Response.json(answer()) : Response.error()));
  await pass(100);
  ok = false;
  await pass(19 * 60_000);
  expect(seen.old).toBeNull();
  await pass(2 * 60_000);
  expect(seen.old?.at).toBeGreaterThanOrEqual(clock("12:00"));
});
