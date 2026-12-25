// @vitest-environment jsdom
// 出どころの札の言葉は「予報」「観測」「暫定」の 3 つだけ（12/18 渡辺さん、design-system 9 章）。細かい種類（府県・週間・補完・確定・速報）は
// title と ⓘ に。文字のまとめのシートの上だけ、種類の名前（kindLabel）をそのまま描いて「府県」が出ていた（12/25 実機）。答えは手で書いた。
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { DayDetail } from "../../src/ui/DayDetail";
import { renderPart } from "../support/renderPart";
import { day, STATION } from "../support/stage2Examples";
import { FIXED, storeWith, VARIABLE } from "../support/store";

const TODAY = "2026-12-25";
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T09:21:00+09:00`));
});
afterAll(() => vi.useRealTimers());

const noop = () => undefined;
const src = (kind: string) => ({ jmaSources: { max: { kind, issuedAt: "2026-12-25T05:00:00+09:00" } } });
const CASES: [string, typeof FIXED | typeof VARIABLE, WeatherRow, string][] = [
  ["府県", VARIABLE, day(TODAY, "forecast", 18, 9, 28.9, src("VPFD51")), "予報"],
  ["週間", VARIABLE, day(TODAY, "forecast", 18, 9, 28.9, src("VPFW50")), "予報"],
  ["補完", VARIABLE, day(TODAY, "forecast", 18, 9, 28.9), "予報"],
  ["確定", FIXED, day(TODAY, "actual", 18, 9, 28.9), "観測"],
  ["暫定", VARIABLE, day(TODAY, "actual", 18, 9, 28.9), "暫定"],
  ["速報", VARIABLE, day(TODAY, "actual", 18, 9, 28.9, { provider: "JMA-recent" }), "暫定"],
];

describe("文字のまとめのシートの出どころの言葉", () => {
  it.each(CASES)("%s の日", (tag, kept, row, want) => {
    const seen = renderPart(
      DayDetail,
      { store: storeWith(kept, { [TODAY]: row }), station: STATION, date: TODAY, today: TODAY, metric: "temp" as never, summary: true, onPickItem: noop, onPickSummary: noop, onPickAirq: noop, onOpenFeel: noop, onToggleSun: noop },
      (body) => body.querySelector<HTMLElement>(".dg-lead-btn")!.click(),
      (body) => {
        const at = body.querySelector(".day-text-sheet .dd-kind > span");
        return `${at?.textContent}／${at?.getAttribute("title")?.split("：")[0]}`;
      },
    );
    expect(seen).toBe(`${want}／${tag}`);
  });
});

it("種類の名前（kindLabel・sourceTag）を、そのまま文字に描く所が無い（KindWord か Badge を通す）", () => {
  const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : f.endsWith(".tsx") ? [join(d, f)] : []));
  const bare = files("src/ui").filter((f) => /(?<![=\w])\{\s*(?:kindLabel|sourceTag)\(/.test(readFileSync(f, "utf8")));
  expect(bare).toEqual([]);
});
