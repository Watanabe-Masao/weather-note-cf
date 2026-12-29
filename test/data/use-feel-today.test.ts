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
const answer = (over: Partial<FeelToday> = {}): FeelToday => ({ version: FEEL_COMPARE_VERSION, station: "47893", today: TODAY, yesterday: null, previous: null, ...over });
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
  expect(seen).toMatchObject({ answer: { version: FEEL_COMPARE_VERSION }, old: clock("08:12") });
  expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ answer: answer(), got: clock("08:12") });
});
it("同じ版の新しい答えが届けば、それに替えて残す", async () => {
  keep(answer({ version: FEEL_COMPARE_VERSION - 1 }), "08:12");
  await open("17:00", async () => Response.json(answer()));
  await pass(100);
  expect(seen).toMatchObject({ answer: answer(), waiting: false, old: null });
  expect(JSON.parse(localStorage.getItem(KEY)!).answer).toEqual(answer());
});
