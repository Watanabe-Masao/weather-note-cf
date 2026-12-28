// @vitest-environment jsdom
// 発表と実績の面で時点を選んでいる間、印（この時点の最新）・上の枠・時間帯のグラフに渡す発表が、いつも同じ発表か（12/28 外部レビュー F03）。
// 前は、選んだときに 1 度だけ発表を決めていたので、日を移ったとき・あとから発表が届いたときに、印と上の枠が別の発表になった。
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { addDays } from "../../shared/dates";
import type { ForecastHistoryResponse } from "../../shared/forecastHistory";
import { pickedIssue, pickIssue } from "../../src/data/forecastPick";
import { ForecastHistoryPanel } from "../../src/ui/forecastHistory/ForecastHistory";
import "../support/renderPart";

const ST = "47893";
const DAY = "2026-11-10";
const NEXT = "2026-11-11";
const TEXT = readFileSync("e2e/forecast-history.json", "utf8");

/** 作りものの履歴を対象日 `day` に置きかえ、`now` までに出た発表だけにする。 */
function history(day: string, now: string): ForecastHistoryResponse {
  const shift = day === DAY ? 0 : 1;
  const h = JSON.parse(TEXT.replace(/\d{4}-\d{2}-\d{2}/g, (d) => addDays(d, shift))) as ForecastHistoryResponse & { issues: { issue_id: string; issued_at: string }[]; entries: { issue_id: string }[] };
  const out = new Set(h.issues.filter((i) => Date.parse(i.issued_at) <= Date.parse(now)).map((i) => i.issue_id));
  return { ...h, issues: h.issues.filter((i) => out.has(i.issue_id)), entries: h.entries.filter((e) => out.has(e.issue_id)) } as ForecastHistoryResponse;
}

function open(day: string, now: string) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(now));
  vi.stubGlobal("fetch", () => Promise.reject(new Error("この試験は取らない")));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  const put = (d: string, at: string) => client.setQueryData(["forecast-history", ST, d], history(d, at));
  for (const d of [DAY, NEXT]) put(d, now);
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  const show = (date: string) => act(() => root.render(createElement(QueryClientProvider, { client }, createElement(ForecastHistoryPanel, { store: null, station: ST, date }))));
  show(day);
  const flat = (e: Element | null) => (e?.textContent ?? "").replace(/[\u200b\u2060\s]/g, "");
  return {
    show,
    press: (label: string) => act(() => [...el.querySelectorAll<HTMLElement>(".fh-point .chip")].find((c) => flat(c) === label.replace(/\s/g, ""))!.click()),
    arrive: (d: string, at: string) => act(async () => {
      vi.setSystemTime(new Date(at));
      put(d, at);
      await new Promise((r) => setTimeout(r, 5)); // 取り置きの知らせは、次の回に届く
    }),
    /** 時点の文・印の行と選んだ行（同じ 1 行か）。 */
    seen: () => ({ say: flat(el.querySelector(".fh-point-say")), marked: el.querySelectorAll(".fh-drow.point").length, same: el.querySelector(".fh-drow.point") === el.querySelector(".fh-drow.on"), split: flat(el.querySelector(".fh-split")) }),
    close: () => {
      act(() => root.unmount());
      el.remove();
    },
  };
}
afterEach(() => {
  for (const d of [DAY, NEXT]) pickIssue(ST, d, null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("日を移っても「前日 14時」のまま、印と上の枠が同じ発表", () => {
  const p = open(DAY, "2026-11-11T12:00:00+09:00");
  p.press("前日 14時");
  expect(p.seen()).toMatchObject({ marked: 1, same: true });
  expect(p.seen().split).toContain("11/911時");
  p.show(NEXT);
  const s = p.seen();
  expect(s).toMatchObject({ marked: 1, same: true });
  expect(s.say).toContain("前日14時の時点");
  expect(s.split).toContain("11/1011時");
  expect(pickedIssue(ST, NEXT)).toContain("2026-11-10T11:00");
  p.close();
});

it("時点までの新しい発表があとから届いたら、上の枠もその発表に", async () => {
  const p = open(NEXT, "2026-11-10T12:00:00+09:00");
  p.press("前日 18時");
  expect(p.seen().split).toContain("11/1011時");
  await p.arrive(NEXT, "2026-11-10T17:30:00+09:00");
  const s = p.seen();
  expect(s).toMatchObject({ marked: 1, same: true });
  expect(s.split).toContain("11/1017時");
  expect(pickedIssue(ST, NEXT)).toContain("2026-11-10T17:00");
  p.close();
});
