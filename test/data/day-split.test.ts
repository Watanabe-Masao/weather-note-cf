// 今日の雨と日照を「ここまでの観測」と「このあとの予報」に分ける（12/25 渡辺さんの実機 7:56：日の予報は 30.8mm、観測 22.0mm と残りの予報 16.5mm を
// 足すと 38.5mm で食い違っていた）。値は実機の画面の棒から。期待値は手で書いた固定の答え。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { splitHours, splitOf } from "../../shared/daySplit";
import { dayInsights } from "../../shared/insightText";
import { fromWire, toWire } from "../../shared/insights/wire";
import type { DayInput } from "../../shared/insights/types";
import type { WeatherRow } from "../../shared/types";
import { overlayObserved } from "../../src/data/observed";
import { valueSource } from "../../src/sourceTag";
import { SoFarBar } from "../../src/ui/figures/figures";
import { summaryLines } from "../support/daySummaryText";
import { hours, row } from "../support/weather";

const D = "2026-12-25";
const RAIN = [0, 0.5, 1.5, 3, 5, 6.5, 5.5, 2.5, 2.6, 3, 8.3, 0.1];
const day = (over: Partial<WeatherRow> = {}) => row({ date: D, n: 25, type: "forecast", provider: "Open-Meteo", max: 18, min: 9, rain: 30.8, sun: 4.2, ...over });
/** upTo 時までが観測、その先が予報の 24 時間。 */
const day24 = (upTo: number, rain: (n: number) => number | null = (n) => RAIN[n - 1] ?? 0, sun: (n: number) => number | null = (n) => (n >= 13 && n <= 15 ? 1 : n === 16 ? 0.1 : 0)) =>
  hours(D, { type: "forecast", provider: "Open-Meteo" }, (n) => ({ rain: rain(n), sun: sun(n), temp: 12, ...(n <= upTo ? { type: "actual", provider: "JMA-amedas" } : {}) }));

describe("ここまでとこのあとに分ける", () => {
  it("12/25 7:56：7 時までの観測 22.0mm、このあとの予報 16.5mm、1 日の量は 38.5mm", () => {
    const r = overlayObserved(day(), day24(7))!;
    expect(splitOf(r, "rain")).toEqual({ upTo: 7, seen: 22, rest: 16.5 });
    expect(r.rain).toBe(38.5);
    expect(splitOf(r, "sun")).toEqual({ upTo: 7, seen: 0, rest: 3.1 });
    expect(r.sun).toBe(3.1);
    expect(valueSource(r, "rain")).toBe("気象庁 アメダスの観測（今日 7時まで）と、そのあとの Open-Meteo の1時間ごとの予報の合計");
  });
  it("1 時間でも値が欠けたら分けない（欠けを 0 と数えず、日の予報の値のまま）", () => {
    const at = (hole: number) => overlayObserved(day(), day24(7, (n) => (n === hole ? null : (RAIN[n - 1] ?? 0)), () => null))!;
    for (const hole of [3, 7, 20]) expect([at(hole).rain, splitOf(at(hole), "rain")]).toEqual([30.8, null]);
    expect(splitHours(day24(7).filter((r) => r.n !== 24), "rain")).toBeNull();
  });
  it("観測の途中に予報の時間が挟まる・まだ観測が無い・資料不足がある日も分けない", () => {
    const hs = day24(7);
    expect(splitHours(hs.map((r) => (r.n === 4 ? { ...r, type: "forecast" as const } : r)), "rain")).toBeNull();
    expect(splitHours(day24(0), "rain")).toBeNull();
    expect(splitHours(hs.map((r) => (r.n === 4 ? { ...r, quality: { rain: "insufficient" as const } } : r)), "rain")).toBeNull();
  });
  it("過ぎた日の行は触らない", () => {
    const past = row({ date: D, n: 25, type: "actual", provider: "JMA", rain: 30, sun: 1 });
    expect(overlayObserved(past, day24(7))).toBe(past);
  });
});

describe("雨の一言", () => {
  const input = (r: WeatherRow): DayInput => ({ date: D, today: D, row: r, prev: null, next: null, prevWeek: null, nextWeek: null, before: [], after: [], typhoon: null, rest: null });
  const say = (x: DayInput) => dayInsights(x).find((i) => i.kind === "day.rain")?.text;
  const of = (upTo: number, rain?: (n: number) => number) => overlayObserved(day({ sun: 0 }), day24(upTo, rain, () => 0))!;
  it("降った分とこのあとの分を分けて言う", () => expect(say(input(of(7)))).toBe("まとまった雨。7時までに 22.0mm、このあと 16.5mm の見込み。"));
  it("まだ降っていなければ、今までどおり見込みだけ", () => expect(say(input(of(1)))).toBe("まとまった雨（38.5mm）の見込み。"));
  it("このあとの予報が 0.0mm なら、降った分だけを言い、見込みと言わない", () => expect(say(input(of(12)))).toBe("まとまった雨。12時までに 38.5mm。"));
  it("少ない雨も同じ分け方で言う", () => expect(say(input(of(7, (n) => (n === 5 ? 4 : n === 10 ? 2 : 0))))).toBe("7時までに雨 4.0mm、このあと 2.0mm の見込み。"));
  it("Worker が作り直す文も同じ。範囲の外・知らない欄・実績の日の分け方は断る", () => {
    const wire = JSON.parse(JSON.stringify(toWire(input(of(7)))));
    expect(say(fromWire(wire).input as DayInput)).toBe("まとまった雨。7時までに 22.0mm、このあと 16.5mm の見込み。");
    const odd = (r: object, t = "f") => ({ ...wire, days: [{ ...wire.days[0], t, r }] });
    for (const bad of [odd({ h: 25, a: 1, b: 1 }), odd({ h: 7, a: -1, b: 1 }), odd({ h: 7, a: 1 }), odd({ h: 7, a: 1, b: 1, c: 1 }), odd({ h: 7, a: 1, b: 1 }, "a")]) expect(() => fromWire(bad)).toThrow();
  });
});

describe("日照の文", () => {
  const sky = (r: WeatherRow, today = true) =>
    summaryLines({ row: r, hours: [], sun: { rise: "7:07", set: "17:03" }, daytime: { from: 427, to: 1023 }, past: false, feelWord: "", nextMin: null, today }).find((l) => l.label === "空・光")!.text.split("。")[0];
  const sun = (upTo: number, of: (n: number) => number) => overlayObserved(day(), day24(upTo, () => 0, of))!;
  const bright = (n: number) => (n >= 10 && n <= 15 ? 1 : 0);
  it("まだ照っていない朝は「このあと」", () => expect(sky(sun(7, (n) => (n >= 13 && n <= 15 ? 1 : n === 16 ? 0.1 : 0)))).toBe("日照 このあと 3.1時間の見込み"));
  it("照り始めたら「ここまで」と「このあと」", () => expect(sky(sun(12, bright))).toBe("日照 ここまで 3.0時間、このあと 3.0時間の見込み"));
  it("このあとの予報が 0.0 時間なら、見込みと言わない", () => expect(sky(sun(16, bright))).toBe("日照 6.0時間"));
  it("時間がそろわない今日は、1 日の予報の「見込み」", () => expect(sky(day())).toBe("日照 4.2時間の見込み"));
  it("日差しの少ない日も、このあとの予報が残るうちは「見込み」", () => {
    expect(sky(sun(9, () => 0))).toBe("日差しはほとんどなし"); // このあとの予報も 0.0
    expect(sky(sun(9, (n) => (n === 13 ? 0.4 : 0)))).toBe("日差しはほとんどない見込み");
  });
});

describe("1 本の棒", () => {
  const draw = (seen: number, rest: number) => renderToStaticMarkup(createElement(SoFarBar, { color: "#0af", seen, rest, start: "7時まで", end: "このあと", label: "x" }));
  it("塗り＝ここまで、網かけ＝このあと。無い側は描かない", () => {
    expect(draw(22, 16.5)).toMatch(/data-part="seen".*data-part="rest"/);
    expect(draw(0, 16.5)).not.toContain('data-part="seen"');
    expect(draw(22, 0)).not.toContain('data-part="rest"');
    expect(draw(22, 16.5)).toMatch(/7時まで.*このあと/);
  });
});
