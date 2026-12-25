// @vitest-environment jsdom
// ひと目の気温の欄の見出し（12/16 渡辺さん、案 A）：今日の札で予報の値は「最高の見込み」「最低の見込み」「平均の見込み」。
// 今日ここまでの観測は「ここまでの最高・最低」。同じ札に観測と予報が並ぶとき、予報の数を観測に読ませない（決定 ①：「見込み」は予報の値にだけ）。
// きっかけ：12/16 9:46 の iPhone の画面で、「最高 15.0（予報）」と「ここまでの最低 9.8（観測）」が同じ形で並んでいた。答えは手で書いた。
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { overlayObserved } from "../../src/data/observed";
import { DayGlance } from "../../src/ui/DayGlance";
import type { WeatherRow } from "../../shared/types";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { day, STATION } from "../support/stage2Examples";

const TODAY = "2026-12-13";
const TOMORROW = "2026-12-14";
const obs = (n: number, temp: number) => ({ ...day(TODAY, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
// 6 時 3.2℃・9 時 8.1℃（予報は最高 15・最低 5）：最低だけ観測に替わる（ここまでの最低 3.2）。最高と平均は予報のまま。
const hours = [obs(6, 3.2), obs(9, 8.1)];
const minSeen = overlayObserved({ ...day(TODAY, "forecast", 15, 5, 3), temp: 10 } as WeatherRow, hours)!;
const heads = (t: string) => [...t.matchAll(/(\S*(?:最高|最低|平均)\S*) ([\d.—]+)℃/g)].slice(0, 3).map((m) => [m[1], m[2]]);

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-13T09:46:00+09:00"));
});
afterAll(() => vi.useRealTimers());

describe("ひと目の気温の見出し：今日の札で予報の値に「見込み」", () => {
  it("最低だけ観測（12/16 の画面の形）：最高の見込み 15.0・ここまでの最低 3.2・平均の見込み 10.0", () => {
    const t = renderPart(DayGlance, { store: storeWith(FIXED, { [TODAY]: minSeen }, { [TODAY]: hours }), station: STATION, date: TODAY, kind: "pref" });
    expect(heads(t)).toEqual([["最高の見込み", "15.0"], ["ここまでの最低", "3.2"], ["平均の見込み", "10.0"]]);
  });
  it("観測が予報の最高と同じ値（12/16 23:32 の実機：14 時 17.0℃・予報の最高 17）：ここまでの最高 17.0、「見込み」は付かない", () => {
    const h = [obs(6, 9.8), obs(14, 17.0)];
    const eq = overlayObserved({ ...day(TODAY, "forecast", 17, 5, 3), temp: 10 } as WeatherRow, h)!;
    const t = renderPart(DayGlance, { store: storeWith(FIXED, { [TODAY]: eq }, { [TODAY]: h }), station: STATION, date: TODAY, kind: "pref" });
    expect(heads(t)[0].join(" ")).toBe("ここまでの最高 17.0");
  });
  it("今日がまるごと予報：3 つとも「見込み」", () => {
    const t = renderPart(DayGlance, { store: storeWith(FIXED, { [TODAY]: { ...day(TODAY, "forecast", 15, 5, 3), temp: 10 } as WeatherRow }), station: STATION, date: TODAY, kind: "pref" });
    expect(heads(t)).toEqual([["最高の見込み", "15.0"], ["最低の見込み", "5.0"], ["平均の見込み", "10.0"]]);
  });
  it("明日の札（まるごと予報）と過ぎた日の札：見出しはそのまま", () => {
    const fc = renderPart(DayGlance, { store: storeWith(FIXED, { [TOMORROW]: { ...day(TOMORROW, "forecast", 11, 3, 0), temp: 7 } as WeatherRow }), station: STATION, date: TOMORROW, kind: "pref" });
    const past = renderPart(DayGlance, { store: storeWith(FIXED, { "2026-12-06": { ...day("2026-12-06", "actual", 12, 4, 0), temp: 8 } as WeatherRow }), station: STATION, date: "2026-12-06", kind: "fixed" });
    expect(heads(fc)).toEqual([["最高", "11.0"], ["最低", "3.0"], ["平均", "7.0"]]);
    expect(heads(past)).toEqual([["最高", "12.0"], ["最低", "4.0"], ["平均", "8.0"]]);
  });
});

// 比べのまとめ（CompareSummary）の最高・最低の見出しも、ひと目の札と同じ言葉（12/17 07:11 渡辺さん「おすすめで」：同じ値に同じ言葉。
// 今日の予報は「最高の見込み」、今日ここまでの観測は「ここまでの最高」、ほかの日はそのまま）。札と同じ入力で、2 つの見出しを並べて見る。
import { CompareSummary } from "../../src/ui/CompareSummary";

describe("比べのまとめの最高・最低の見出しは、ひと目の札と同じ言葉", () => {
  const PAST = "2026-12-06";
  const pastRow = { ...day(PAST, "actual", 12, 4, 0), temp: 8 } as WeatherRow;
  const both = (todayRow: WeatherRow, h: WeatherRow[] = []) => {
    const store = storeWith(FIXED, { [TODAY]: todayRow, [PAST]: pastRow }, { [TODAY]: h });
    const glance = heads(renderPart(DayGlance, { store, station: STATION, date: TODAY, kind: "pref" }))
      .slice(0, 2)
      .map((x) => x[0]);
    const sum = renderPart(CompareSummary as never, { store, station: STATION, target: TODAY, other: PAST, today: TODAY, all: true } as never);
    const rows = ["最高", "最低"].map((k) => new RegExp(`(\\S*${k}\\S*)℃`).exec(sum)?.[1] ?? `（${k}の行なし）`);
    return `${glance.join("・")}｜${rows.join("・")}`;
  };
  it("今日がまるごと予報：どちらも「最高の見込み・最低の見込み」", () => {
    expect(both({ ...day(TODAY, "forecast", 15, 5, 3), temp: 10 } as WeatherRow)).toBe("最高の見込み・最低の見込み｜最高の見込み・最低の見込み");
  });
  it("最低だけ観測：どちらも「最高の見込み・ここまでの最低」", () => {
    expect(both(minSeen, hours)).toBe("最高の見込み・ここまでの最低｜最高の見込み・ここまでの最低");
  });
});
