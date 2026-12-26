// 今日の雨と日照を「ここまでの観測」と「このあとの予報」に分ける（12/25 渡辺さんの実機 7:56：日の予報は 30.8mm、観測 22.0mm と残りの予報 16.5mm を
// 足すと 38.5mm で食い違っていた）。値は実機の画面の棒から。期待値は手で書いた固定の答え。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { leftHours, splitHours, splitOf } from "../../shared/daySplit";
import { dayInsights } from "../../shared/insightText";
import { fromWire, toWire } from "../../shared/insights/wire";
import type { DayInput } from "../../shared/insights/types";
import type { WeatherRow } from "../../shared/types";
import { splitToday } from "../../shared/claims/todaySplit";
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

// 正時のあとの 10 分ごとの観測も「ここまで」に入れる（12/26 渡辺さん「最新の値がグラフと連動するような設計に」）。8 時の予報は 2.5mm。
describe("正時のあとの観測も「ここまで」に入れる", () => {
  const live = (since: object, over: object = {}) => row({ date: D, n: 7, type: "actual", provider: "JMA-amedas", observedAt: "07:20", rain: 5, since: { from: 7, ...since }, ...over });
  const of = (l: WeatherRow | null) => splitOf(overlayObserved(day(), day24(7), l)!, "rain");
  it("7:20 までに 1.0mm 増えたら、ここまで 23.0・このあと 15.5。1 日の量は 38.5 のまま", () => {
    const r = overlayObserved(day(), day24(7), live({ rain: 1 }))!;
    expect(splitOf(r, "rain")).toEqual({ at: "7:20", upTo: 7, seen: 23, rest: 15.5 });
    expect(r.rain).toBe(38.5);
    expect(valueSource(r, "rain")).toBe("気象庁 アメダスの観測（今日 7:20まで）と、そのあとの Open-Meteo の1時間ごとの予報の合計");
  });
  it("今の 1 時間の予報（2.5mm）より多く降ったら、残りは 0 で、1 日の量が増える", () => {
    expect(of(live({ rain: 4 }))).toEqual({ at: "7:20", upTo: 7, seen: 26, rest: 14 });
    expect(overlayObserved(day(), day24(7), live({ rain: 4 }))!.rain).toBe(40);
  });
  it("10 分が欠けた・正時が合わない・前の日の値なら、正時までのまま", () => {
    for (const l of [null, live({}), live({ rain: 1, from: 6 }), live({ rain: 1 }, { date: "2026-12-24" })]) expect(of(l)).toEqual({ upTo: 7, seen: 22, rest: 16.5 });
  });
  it("日付が変わってすぐは、0 時台の観測だけでも分ける", () => {
    expect(splitHours(day24(0, (n) => (n === 1 ? 2 : 0)), "rain", live({ from: 0, rain: 0.5 }, { observedAt: "00:20" }))).toEqual({ at: "0:20", upTo: 0, seen: 0.5, rest: 1.5 });
  });
  it("「ここまで／このあと」の欄と雨の行のもとも、同じ量になる。風は最新の値も比べに入れる", () => {
    const s = splitToday(day24(7).map((r) => ({ ...r, wind: 3 })), 7, live({ rain: 1 }, { wind: 6 }))!;
    expect([s.obs.rain, s.obs.rainUpTo, s.fc.rain, s.obs.wind]).toEqual([23, "7:20", 15.5, { v: 6, n: 7, at: "7:20" }]);
    expect(leftHours(day24(7), live({ rain: 1 }))[7].rain).toBe(1.5);
  });
  it("一言も Worker が作り直す文も「7:20までに」。時刻の形がおかしい・時と合わないものは断る", () => {
    const x: DayInput = { date: D, today: D, row: overlayObserved(day({ sun: 0 }), day24(7, undefined, () => 0), live({ rain: 1 })), prev: null, next: null, prevWeek: null, nextWeek: null, before: [], after: [], typhoon: null, rest: null };
    const say = (i: DayInput) => dayInsights(i).find((f) => f.kind === "day.rain")?.text;
    const wire = () => JSON.parse(JSON.stringify(toWire(x)));
    for (const i of [x, fromWire(wire()).input as DayInput]) expect(say(i)).toBe("まとまった雨。7:20までに 23.0mm、このあと 15.5mm の見込み。");
    for (const c of ["9:20", "7:99", "<b>", 720]) {
      const w = wire();
      w.days.find((d: { r?: object }) => d.r).r.c = c;
      expect(() => fromWire(w)).toThrow();
    }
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
