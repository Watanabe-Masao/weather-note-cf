// @vitest-environment jsdom
// 今日のページの最高気温の札（src/ui/todayAnswer/NearWords.tsx）：Worker の続きの札があれば入れ替え、無い・取れないときは前からの札。
// 2 枚は並べない。答えを待つ間は、どちらも出さない。
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CardWire } from "../../shared/cardWire";
import type { WeatherRow } from "../../shared/types";
import { NearWords } from "../../src/ui/todayAnswer/NearWords";
import { RunTile } from "../../src/ui/todayAnswer/RunCard";
import { todayCards } from "../../src/data/todayCards";
import "../support/renderPart";
import { fakeStore } from "../support/store";

const T = "2026-12-14";
const ST = "47893";
const row = (date: string, type: "actual" | "forecast", max: number): WeatherRow => ({ date, n: 0, type, provider: "JMA", raw: {}, quality: {}, temp: 10, max, min: 5, rain: 3, sun: 5 });
const official = (date: string, v: number) => ({ date, weather: null, min: null, popDay: null, pop6: [], reliability: null, max: { v, from: { kind: "VPFW50", issuedAt: `${T}T05:00:00+09:00`, issueId: "x", place: "390010", placeName: "中部" } } });
const store = fakeStore({
  days: { "2026-12-12": row("2026-12-12", "actual", 13), "2026-12-13": row("2026-12-13", "actual", 14), [T]: row(T, "forecast", 15), "2026-12-15": row("2026-12-15", "forecast", 18) },
  other: "ready",
  kind: "fixed",
  fetchedAt: Date.parse(`${T}T00:00:00+09:00`),
  official: { [T]: official(T, 15), "2026-12-15": official("2026-12-15", 18) },
});
(store as unknown as { prefetch: () => void }).prefetch = () => {};
const WIRE: CardWire = {
  day: T,
  station: ST,
  cards: [
    {
      card: "maxFlow",
      main: "6日間連続で最高気温が上がりました",
      more: ["明日は下がる見込みです"],
      basis: ["数えたのは12/9〜今日の観測（今日は速報値）"],
      figure: {
        day: T,
        points: [
          ...[10, 11, 12, 13, 14].map((v, i) => ({ date: `2026-12-${String(9 + i).padStart(2, "0")}`, v, how: "observed" as const })),
          { date: T, v: 16, how: "observed", upTo: 17 },
          { date: T, v: 19, how: "forecast" },
          { date: "2026-12-15", v: 18, how: "forecast" },
        ],
      },
    },
  ],
};

/** 札の道だけが答える通信で描き、最高気温の札の文字を並びで返す。 */
async function maxTiles(answer: () => Promise<Response>): Promise<string[]> {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${T}T09:30:00+09:00`));
  vi.stubGlobal("fetch", (path: string) => (path.startsWith("/api/today-cards") ? answer() : Promise.reject(new Error("この試験は取らない"))));
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  const client = new QueryClient();
  const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
  act(() => root.render(createElement(QueryClientProvider, { client }, createElement(NearWords, { store, station: ST, today: T }))));
  // 札の道の答えが描き終わるまで（答えない道は、待っている間の画面を見る）。
  for (let i = 0; i < 20 && client.isFetching({ queryKey: ["worker-cards"] }) > 0; i++) await wait(5);
  await wait(5);
  const out = [...el.querySelectorAll('[data-key="max"]')].map((x) => x.textContent ?? "");
  act(() => root.unmount());
  el.remove();
  return out;
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("最高気温の札の入れ替え", () => {
  it("Worker の続きの札があれば、それ 1 枚だけ", async () => {
    const [tile, ...rest] = await maxTiles(async () => Response.json(WIRE));
    expect(rest).toEqual([]);
    expect(tile).toContain("6日間連続で最高気温が上がりました明日は下がる見込みです");
    expect(tile).not.toContain("一昨日より");
  });
  it("続きの札が無い日・取れないとき・違う日の返事は、前からの札 1 枚", async () => {
    const before = await maxTiles(async () => Response.json({ ...WIRE, cards: [] }));
    expect(before).toHaveLength(1);
    expect(before[0]).toContain("一昨日より 1.0℃ 高かった");
    expect(before[0]).not.toContain("連続で");
    expect(await maxTiles(() => Promise.reject(new TypeError("Load failed")))).toEqual(before);
    expect(await maxTiles(async () => Response.json({ error: "x" }, { status: 502 }))).toEqual(before);
    expect(await maxTiles(async () => Response.json({ ...WIRE, day: "2026-12-13" }))).toEqual(before);
  });
  it("答えを待つ間は、どちらも出さない（届いてから入れ替わって見えないように）", async () => {
    expect(await maxTiles(() => new Promise(() => {}))).toEqual([]);
  });
});

/** 図の幅を決めて、続きの札を描く。 */
async function figureOf(wire: CardWire, width: number) {
  const [card] = await todayCards(T, ST, (async () => Response.json(wire)) as unknown as typeof fetch);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  act(() => root.render(createElement(RunTile, { card: card! })));
  const xs = (how: string) => [...el.querySelectorAll(`[data-point="${how}"] circle`)].map((c) => c.getAttribute("cx"));
  const out = {
    observed: xs("observed"),
    forecast: xs("forecast"),
    dash: ["observed", "forecast"].map((k) => el.querySelector(`[data-line="${k}"]`)!.getAttribute("stroke-dasharray")),
    ticks: [...el.querySelectorAll("text.chart-tick")].map((t) => [...t.querySelectorAll("tspan")].map((x) => x.textContent).join(" ")),
    nums: [...el.querySelectorAll("text.day-curve-num")].map((t) => t.textContent),
    strong: [...el.querySelectorAll(".nw-say b")].map((b) => b.textContent),
  };
  act(() => root.unmount());
  el.remove();
  vi.restoreAllMocks();
  return out;
}

describe("続きの札の図", () => {
  it("観測は塗りの点と実線、予報は白抜きの点と点線。同じ日の観測と予報は同じ列で、日の字は 1 つ", async () => {
    const f = await figureOf(WIRE, 340);
    expect([f.observed.length, f.forecast.length]).toEqual([6, 2]);
    expect(f.forecast[0]).toBe(f.observed.at(-1));
    expect(f.dash[0]).toBeNull();
    expect(f.dash[1]).not.toBeNull();
    expect(f.ticks).toEqual(["12/9", "12/10", "12/11", "12/12", "昨日", "今日 〜17時", "明日 予報"]);
    expect(f.nums).toEqual(["10.0", "11.0", "12.0", "13.0", "14.0", "16.0", "19.0", "18.0"]);
    expect(f.strong).toEqual(["6"]);
  });
  it("続きが長くて列が狭いとき：点は全部置き、数と日の字だけを間引く。今日と明日の字と、終わりの 2 つの数は残す", async () => {
    const days = Array.from({ length: 8 }, (_, i) => ({ date: `2026-12-${String(6 + i).padStart(2, "0")}`, v: 11 + i, how: "observed" as const }));
    const points = [...days, { date: T, v: 20, how: "forecast" as const }, { date: "2026-12-15", v: 21.5, how: "forecast" as const }];
    const f = await figureOf({ ...WIRE, cards: [{ ...WIRE.cards[0]!, figure: { day: T, points } }] }, 250);
    expect([f.observed.length, f.forecast.length]).toEqual([8, 2]);
    expect(f.ticks).toEqual(["12/6", "12/8", "12/10", "12/12", "今日 予報", "明日 予報"]);
    expect(f.nums).toEqual(["12.0", "14.0", "16.0", "18.0", "20.0", "21.5"]);
  });
});
