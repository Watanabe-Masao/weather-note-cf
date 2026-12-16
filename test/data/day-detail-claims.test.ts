// @vitest-environment jsdom
// 段2 工程3（移すだけ）：1 日の画面（DayDetail）が日の最高・最低を主張から子に渡す所の、親の側の試験（設計 第5版 5 章：
// 「親が別の日・側・項目の主張を渡す」変更を、子が注記を落とす変更と別に試す）。答えは手で書いた。
// 入力：今日の日の行は最高 23.0・最低 14.0（予報を含む日の値）、時間ごとの観測は 1〜2 時に 18.0・17.0、予報は 3〜4 時に 19.0・16.0。
// 12/16 外部の点検 B02 から、今日の分け方（TodaySplit）のこのあとは残りの時間の予報：最高は 19.0、最低は 16.0 のはず（日の値 23.0・14.0 を入れない）。
// 前は日の値に合わせていた（withDay、親が日の主張を渡した）。親はもう日の値を渡さない。
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { DayDetail } from "../../src/ui/DayDetail";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { day, STATION } from "../support/stage2Examples";

const TODAY = "2026-12-13";
// 時計は入力に合わせて 12/13 の 2 時台（観測は 1〜2 時、このあとは 3 時から。12/16：「このあと」は時計で決める）。
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-13T02:30:00+09:00"));
});
afterAll(() => vi.useRealTimers());
const noop = () => undefined;
const row = day(TODAY, "forecast", 23, 14, 0);
const hours = [18, 17, 19, 16].map((temp, i) => ({ ...day(TODAY, i < 2 ? "actual" : "forecast", 0, 0, 0), n: i + 1, temp }) as unknown as WeatherRow);
const render = () =>
  renderPart(DayDetail, { store: storeWith(FIXED, { [TODAY]: row }, { [TODAY]: hours }), station: STATION, date: TODAY, today: TODAY, metric: "temp" as never, summary: false, onPickItem: noop, onPickSummary: noop, onPickAirq: noop, onOpenFeel: noop, onToggleSun: noop });

describe("1 日の画面：今日の分け方のこのあとは、残りの時間の予報（親の側。日の値を入れない）", () => {
  it("このあとの最高は時間の最高 19.0（日の最高 23.0 ではない）", () => {
    expect(render().match(/予報 このあと \S+ 最高 ([\d.]+)/)?.[1]).toBe("19.0");
  });
  it("このあとの最低は時間の最低 16.0（日の最低 14.0 ではない）", () => {
    expect(render().match(/予報 このあと \S+ 最高 [\d.]+(?: \d+時)? 最低 ([\d.]+)/)?.[1]).toBe("16.0");
  });
});

// 1 日の画面が、今の観測（アメダスのいちばん新しい 10 分）を今日の分け方に渡すこと（#1124 の nowTemp。試験の穴だった所、12/17）。
// 今 15.0℃・明日の最低 12℃：下がる向きで言う。渡さなければ「明日の最低の予報は」になる。
describe("1 日の画面：明日の朝の言い方の決め手（今の観測）を、今日の分け方に渡す（親の側）", () => {
  it("今 15.0℃・明日の最低 12℃ → 今日の分け方は「明日の朝は 12.0℃ まで下がりそう」", () => {
    const TOMORROW = "2026-12-14";
    const base = storeWith(FIXED, { [TODAY]: row, [TOMORROW]: day(TOMORROW, "forecast", 18, 12, 0) }, { [TODAY]: hours });
    const latest = { ...day(TODAY, "actual", 0, 0, 0), n: 2, temp: 15 } as unknown as WeatherRow;
    const store = new Proxy(base as unknown as Record<string, unknown>, { get: (o, k: string) => (k === "getLatest" ? () => latest : o[k]) }) as unknown as typeof base;
    const t = renderPart(DayDetail, { store, station: STATION, date: TODAY, today: TODAY, metric: "temp" as never, summary: false, onPickItem: noop, onPickSummary: noop, onPickAirq: noop, onOpenFeel: noop, onToggleSun: noop });
    expect(t.match(/明日の(?:朝は|最低の予報は) [\d.]+℃(?: まで下がりそう)?/g)?.join("／")).toBe("明日の朝は 12.0℃ まで下がりそう");
  });
});
