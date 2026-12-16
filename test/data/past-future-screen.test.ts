// @vitest-environment jsdom
// 過去と未来を分ける：1 日の画面（DayDetail）が今の時を今日の分け方（TodaySplit）に渡す所の、親の側の試験（12/16 外部の点検 B03）。
// 入力：18:30。観測は 1〜16 時、予報は 17〜24 時（17・18 時は過ぎたのに観測がまだ）。このあとは 19 時から（18〜24時）のはず。答えは手で書いた。
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { DayDetail } from "../../src/ui/DayDetail";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { day, STATION } from "../support/stage2Examples";

const TODAY = "2026-12-13";
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-13T18:30:00+09:00"));
});
afterAll(() => vi.useRealTimers());
const noop = () => undefined;
const hours = Array.from({ length: 24 }, (_, i) => ({ ...day(TODAY, i < 16 ? "actual" : "forecast", 0, 0, 0), n: i + 1, temp: 10 }) as unknown as WeatherRow);

describe("1 日の画面：今の時を、今日の分け方に渡す（親の側）", () => {
  it("このあとは 18〜24時（観測の最後の 16 時の次からではない）", () => {
    const t = renderPart(DayDetail, { store: storeWith(FIXED, { [TODAY]: day(TODAY, "forecast", 12, 8, 0) }, { [TODAY]: hours }), station: STATION, date: TODAY, today: TODAY, metric: "temp" as never, summary: false, onPickItem: noop, onPickSummary: noop, onPickAirq: noop, onOpenFeel: noop, onToggleSun: noop });
    expect(t.match(/予報 このあと (\S+)/)?.[1]).toBe("18〜24時");
  });
});
