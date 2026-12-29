// @vitest-environment jsdom
// 「比べる」のまとめの、体感が変わったわけの札（src/ui/FeelPairCard.tsx）：日の名前・わけの言い方・比べられないわけ・出さない日。札の本体の動きは feel-reason-card.test.ts。
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type FeelBaseDay, type FeelPair, FEEL_COMPARE_VERSION, feelPairOf } from "../../shared/claims/feelReason";
import type { WeatherRow } from "../../shared/types";
import { readSaid } from "../../shared/said";
import { daysSaid } from "../../shared/words/feelReason";
import { FeelPairCard } from "../../src/ui/FeelPairCard";
import { dumpCards } from "../support/cardDump";
import "../support/renderPart";

const KOCHI = "47893";
const TARGET = "2026-11-28";
const TODAY = "2026-12-29";
const hours = (date: string, over: Record<string, unknown> = {}) =>
  Array.from({ length: 24 }, (_, i) => ({ date, n: i + 1, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 17, humidity: 45, wind: 2, rain: 0, sun: i > 6 && i < 16 ? 1 : 0, ...over }) as WeatherRow);
const answerOf = (base: string, target: string, over: Record<string, unknown> = { temp: 19, wind: 11 }): FeelPair => {
  const r = feelPairOf(KOCHI, base, target, hours(base), hours(target, over));
  const head = { version: FEEL_COMPARE_VERSION, station: KOCHI, base, target };
  return "refused" in r ? { ...head, reason: null, refused: r.refused } : { ...head, reason: r, refused: null };
};
const asked: string[] = [];
let close = () => {};
afterEach(() => {
  close();
  vi.unstubAllGlobals();
  asked.length = 0;
});
/** 札を開き、答えが届いた後の面を返す。 */
async function open(base: string | null, answer: FeelPair | null, { target = TARGET, station = KOCHI, today = TODAY } = {}) {
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(String(url));
    return answer ? new Response(JSON.stringify(answer), { headers: { "content-type": "application/json" } }) : new Response("{}", { status: 500 });
  });
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const draw = (b: string | null) => act(async () => root.render(createElement(QueryClientProvider, { client }, createElement(FeelPairCard, { station, base: b, target, today }))));
  close = () => { act(() => root.unmount()); el.remove(); client.clear(); close = () => {}; };
  await draw(base);
  await act(async () => { await vi.waitFor(() => { if (client.isFetching() || el.textContent!.includes("比べています")) throw new Error("読み込み中"); }); });
  dumpCards(() => el.innerHTML);
  return el;
}
const say = (el: HTMLElement) => el.querySelector(".fwhy-say:not(.unseen)")?.textContent;
const span = (el: HTMLElement) => el.querySelector(".fwhy-span:not(.unseen)")?.textContent;
const values = (el: HTMLElement) => [...el.querySelectorAll("[data-value] > [role=rowheader]")].map((e) => e.textContent);

describe("「比べる」の、体感が変わったわけの札", () => {
  it("前年の同じ日と：一言・図の題・表が、どの日と比べたかを言う。昨日・今日とは言わない", async () => {
    const el = await open("2025-11-28", answerOf("2025-11-28", TARGET));
    expect(asked).toEqual([`/api/feel-pair?station=${KOCHI}&base=2025-11-28&target=${TARGET}`]);
    expect(say(el)).toMatch(/^前年の同じ日より気温は高くても、風が強くて(少し)?寒く感じられたはず$/);
    expect(span(el)).toMatch(/^この日の.+（\d+〜\d+時）と前年の同じ日の体感の差（℃）$/);
    expect(values(el)).toEqual(["前年", "この日"]);
    expect(el.textContent).not.toMatch(/昨日|今日/);
    // 比べる元の切り替え（昨日・1 つ前の時間）は無い
    expect([...el.querySelectorAll("[role=tab]")].map((e) => e.textContent)).toEqual(["日なた", "日かげ"]);
    expect(el.textContent).toContain("色は6℃でいちばん濃くなり");
  });
  it.each([
    ["2025-11-29", "前年の同じ曜日", "前年"],
    ["2026-11-27", "前日", "前日"],
    ["2026-11-21", "前週の同じ曜日", "前週"],
    ["2026-12-05", "翌週の同じ曜日", "翌週"],
    ["2026-11-10", "比較日", "比較日"],
  ])("比べる日が %s なら「%s」", async (base, full, short) => {
    const el = await open(base, answerOf(base, TARGET));
    expect(say(el)).toContain(`${full}より`);
    expect(span(el)).toContain(`と${full}の体感の差`);
    expect(values(el)).toEqual([short, "この日"]);
  });
  it("押しても高さが動かないよう、出うる文を全部重ねておく", async () => {
    const el = await open("2025-11-28", answerOf("2025-11-28", TARGET));
    for (const b of [...el.querySelectorAll<HTMLElement>("[data-band] button")]) {
      act(() => b.click());
      expect([...el.querySelectorAll(".unseen.fwhy-say")].map((e) => e.textContent)).toContain(say(el));
      expect([...el.querySelectorAll(".unseen.fwhy-span")].map((e) => e.textContent)).toContain(span(el));
    }
  });
  it("比べられない 2 日は、わけを言う。取れなかったときと、別の日の答えは「読み込めない」", async () => {
    const gauge = await open("2023-02-20", answerOf("2023-02-20", TARGET));
    expect(gauge.textContent).toContain("2023年3月2日に風速計の場所と高さが変わった");
    close();
    const few = await open("2025-11-28", answerOf("2025-11-28", TARGET, { humidity: null }));
    expect(few.textContent).toContain("1時間ごとの値がそろっていない");
    close();
    const coming = await open("2025-11-28", { ...answerOf("2025-11-28", TARGET), reason: null, refused: "baseForecast" });
    expect(coming.textContent).toContain("比べる日がまだ予報");
    close();
    expect((await open("2025-11-28", null)).textContent).toContain("いまは読み込めない");
    close();
    expect((await open("2025-11-28", answerOf("2025-11-27", TARGET))).textContent).toContain("いまは読み込めない");
  });
  it("高知のほかの地点・比べる日が無い・まだ来ていない日は、聞きもせず、出さない", async () => {
    const a = answerOf("2025-11-28", TARGET);
    for (const [base, o] of [["2025-11-28", { station: "47891" }], [null, {}], ["2025-11-28", { today: "2026-11-27" }], ["2026-12-05", { today: TARGET }]] as const) {
      expect((await open(base, a, o)).textContent).toBe("");
      close();
    }
    expect(asked).toEqual([]);
  });
  it("どの比べ方でも、ほぼ同じ・打ち消しの一言まで、比べた日の名前が入る", () => {
    const names: Record<FeelBaseDay, string> = { sameDate: "前年", sameWeekday: "前年", yesterday: "前日", lastWeek: "前週", nextWeek: "翌週", custom: "比較日" };
    const text = (s: Parameters<typeof daysSaid>[0], m: FeelBaseDay) => daysSaid(s, m, false, true).map(readSaid).join("");
    for (const [m, name] of Object.entries(names) as [FeelBaseDay, string][]) {
      expect(text({ kind: "same" }, m)).toContain(name);
      expect(text({ kind: "unclear" }, m)).toContain(name);
      expect(text({ kind: "cancel", though: "temp", thoughWay: "warmer", by: "wind", byWay: "colder" }, m)).toBe(`${name}より気温は高くても、風が強くて体感はほぼ同じだったはず`);
      expect(text({ kind: "reason", way: "colder", felt: "cold", slight: false, by: "wind", flatTemp: true }, m)).toBe(`${name}と平均気温はほぼ同じでも、風が強くて寒く感じられたはず`);
    }
  });
});
