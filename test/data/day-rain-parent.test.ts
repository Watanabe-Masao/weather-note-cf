// @vitest-environment jsdom
// 1 日の画面の親の側（実装計画 1f）：まとめの雨の行が、画面の日の主張（useSummaryLines が作って tap に通すもの）から日の量を読むこと。
// 過ぎた日の雨が資料不足 7.5mm。行の文字（「雨 7.5mm]（資料不足）」）は test/data/day-rain-same.test.ts が summaryLines で確かめる。ここは、
// 親が同じ日の主張を作って行に渡すこと（まとめの行は押して開くシートの中なので、描いた文字ではなく照合の口で見る）。答えは手で書いた。
import { afterEach, describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { setClaimTap, type Tapped } from "../../src/claimTap";
import { DayDetail } from "../../src/ui/DayDetail";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { day, STATION } from "../support/stage2Examples";

const TODAY = "2026-12-13";
const DAY = "2026-12-10";
const noop = () => undefined;
const row = { ...day(DAY, "actual", 15, 5, 7.5), quality: { rain: "insufficient" } } as unknown as WeatherRow;
const render = () =>
  renderPart(DayDetail, { store: storeWith(FIXED, { [DAY]: row }, { [DAY]: [] }), station: STATION, date: DAY, today: TODAY, metric: "summary" as never, summary: true, onPickItem: noop, onPickSummary: noop, onPickAirq: noop, onOpenFeel: noop, onToggleSun: noop });

afterEach(() => setClaimTap(null));

describe("1 日の画面：まとめの雨の行は、日の主張の量を「]」つきで（1f、親の側）", () => {
  it("行が読んだ主張は、その日の雨の主張（資料不足の印つき・7.5）", () => {
    const got: Tapped[] = [];
    setClaimTap((t) => got.push(t));
    render();
    const c = got.find((t) => t.site === `summaryLine.${DAY}.rain`)?.value as { value: { v: number }; marks: { insufficient?: true } } | undefined;
    expect([c?.value.v, c?.marks.insufficient]).toEqual([7.5, true]);
  });
});
