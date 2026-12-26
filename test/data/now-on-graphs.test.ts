// @vitest-environment jsdom
// 図の「いま」は、上の「いま」の行と同じ最新の観測（12/26 渡辺さん「今日のグラフはいまの最新の値に合わせるべき」）。
// 値は高知の 12/26 の観測：14:00 が 7.1℃、14:20 が 6.7℃（気象庁の 10 分ごとの観測）。前は図だけが 14 時の 7.1℃ を「いま」と言っていた。
import { globSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { dayLine, nowOf, withNow } from "../../src/nowPoint";
import { DayFlow } from "../../src/ui/day/DayFlow";
import { HourCompare } from "../../src/ui/HourCompare";
import { NowCard } from "../../src/ui/NowCard";
import { TodaySplit } from "../../src/ui/TodaySplit";
import { TodayBoard } from "../../src/ui/today/TodayBoard";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";

const D = "2026-12-26";
const S = "47893";
const row = (n: number, type: "actual" | "forecast", temp: number | null, over: object = {}): WeatherRow => ({ date: D, n, type, provider: "x", raw: {}, quality: {}, temp, rain: 0, ...over }) as unknown as WeatherRow;
/** 1〜14 時は観測（14 時が 7.1）、15〜24 時は予報。 */
const HOURS = Array.from({ length: 24 }, (_, i) => (i < 14 ? row(i + 1, "actual", i === 13 ? 7.1 : 5 + i * 0.1) : row(i + 1, "forecast", 6 - (i - 14) * 0.2)));
const latest = { ...row(26, "actual", 6.7), observedAt: "14:20" } as unknown as WeatherRow;
const store = (l: WeatherRow | null = latest, hours = HOURS) => {
  const base = storeWith(FIXED, { [D]: row(26, "forecast", null, { max: 9, min: 4 }) }, { [D]: hours }) as unknown as Record<string, unknown>;
  return new Proxy(base, { get: (o, k: string) => (k === "getLatest" ? () => l : o[k]) }) as never;
};
// jsdom は幅を測らないので、図の幅を 320px（390 幅の画面の全幅の札）に。
Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 320 });
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${D}T14:29:00+09:00`));
});
afterAll(() => vi.useRealTimers());

const points = (hours = HOURS) => hours.map((r) => ({ hour: r.n, v: r.temp as number | null, forecast: r.type === "forecast" }));
const now = (l: object | null, o: object = {}) => nowOf({ latest: l as never, date: D, today: D, item: "temp", points: points(), ...o });

describe("「いま」を決める 1 か所（nowOf）", () => {
  it("最新の観測の時刻と値。正時の値ではない", () => {
    expect(now(latest)).toMatchObject({ at: "14:20", v: 6.7 });
    expect(now(latest)!.t).toBeCloseTo(14 + 1 / 3, 9);
  });
  it("最新の観測が無い・値が欠けている・前の日の値・正時より古いときは、最後の正時の観測をその時刻で", () => {
    for (const l of [null, { ...latest, temp: null }, { ...latest, date: "2026-12-25" }, { ...latest, observedAt: "13:50" }]) expect(now(l)).toMatchObject({ t: 14, at: "14:00", v: 7.1 });
  });
  it("今日でない日・観測がまだ無い日には「いま」が無い", () => {
    expect(now(latest, { date: "2026-12-25" })).toBeNull();
    expect(now(null, { points: points().map((p) => ({ ...p, forecast: true })) })).toBeNull();
  });
  it("降水・日照・肌感は線の位置だけ（1 時間の量や、10 分ごとに作れない値を、その時刻の値にしない）", () => {
    for (const item of ["rain", "sun", "feel", "radiation"]) expect(now({ ...latest, rain: 3, sun: 1 }, { item })).toMatchObject({ at: "14:20", v: null });
  });
});

describe("線に足す（withNow・dayLine）", () => {
  it("正時の点はそのままで、最新の点が 14 時と 15 時の間に 1 つ増える", () => {
    const out = withNow(points(), now(latest));
    expect(out).toHaveLength(25);
    expect(out.slice(13, 16).map((p) => p.v)).toEqual([7.1, 6.7, 6]);
    expect(points()).toHaveLength(24);
  });
  it("過ぎた時刻に残った予報は線に入れない（14 時の観測がまだ無いとき）", () => {
    const late = points().map((p) => (p.hour === 14 ? { ...p, v: 30, forecast: true } : p));
    expect(withNow(late, now(latest, { points: late })).find((p) => p.hour === 14)!.v).toBeNull();
  });
  it("観測の間に残った予報は線に入れず、予報の始まりは最後の観測の次から", () => {
    const hole = points().map((p) => (p.hour === 5 ? { ...p, v: 30, forecast: true } : p));
    const l = dayLine(hole);
    expect(l.values[4]).toBeNull();
    expect(l.forecastFrom).toBe(14);
  });
});

describe("同じ画面の「いま」は、どこも 14:20 の 6.7℃", () => {
  it("上の「いま」の行・1 日の流れ・24 時間の図", () => {
    expect(renderPart(NowCard, { latest, group: "temp" })).toContain("14:20 観測 気温 6.7 ℃");
    const flow = renderPart(DayFlow, { store: store(), station: S, date: D, today: D });
    expect(flow).toContain("いま 6.7℃");
    expect(flow).toContain("いまは 14:20");
    const strip = renderPart(HourCompare, { store: store(), station: S, date: D, other: null, metricId: "temp", today: D }, null, (b) => b.querySelector(".readout-card")!.textContent!);
    expect(strip).toMatch(/^14:20気温℃6\.7/);
  });
  it("今日のページの線：最新の点が、14 時より右・15 時より左にある", () => {
    const [x, hatch, width, left] = renderPart(TodayBoard, { store: store(), station: S, today: D }, null, (b) => {
      const c = b.querySelector("circle[data-now]")!;
      const svg = c.closest("svg")!;
      const h = svg.querySelector('rect[data-hatch="forecast"]')!;
      const first = [...svg.querySelectorAll("text")].find((t) => t.textContent === "1時")!;
      return [c.getAttribute("cx"), h.getAttribute("x"), h.getAttribute("width"), first.getAttribute("x")].join(",");
    }).split(",").map(Number);
    expect(x).toBe(hatch); // 網かけ（予報）は「いま」から
    // 横は 1 時から 24 時の 23 時間。14:20 は 1 時から 13 と 3 分の 1 時間。
    expect((x - left) / (hatch + width - left)).toBeCloseTo((13 + 1 / 3) / 23, 3);
  });
  it("いまが今日のいちばん低い値なら、低い印は「いま」に付く（正時の値と食い違わない）", () => {
    const t = renderPart(DayFlow, { store: store({ ...latest, temp: 3.2 } as never), station: S, date: D, today: D }, null, (b) => b.querySelector('[data-mark="trough"]')!.textContent!);
    expect(t).toBe("3.2℃");
  });
  // 気象庁のその時点の最高・最低（札の「ここまで」と同じ値）が、線と印にも出る。
  const withEnds = { ...latest, soFar: { max: { v: 9.7, at: "00:30" }, min: { v: 4.1, at: "06:49" } } } as unknown as WeatherRow;
  it("今日ここまでの最高・最低は、1 日の流れの印と「ここまで」の札で同じ値・起きた時刻", () => {
    const peak = renderPart(DayFlow, { store: store(withEnds), station: S, date: D, today: D }, null, (b) => b.querySelector('[data-mark="peak"]')!.textContent!);
    expect(peak).toBe("9.7℃");
    const split = renderPart(TodaySplit, { rows: HOURS, station: S, group: "temp", nextMin: null, latest: withEnds, hourNow: 14 });
    expect(split).toContain("0:00〜14:20");
    expect(split).toContain("最高 9.7 0:30 最低 4.1 6:49");
    expect(split).toContain("今日ここまでの最高は0:30の 9.7℃。");
  });
  it("線には起きた時刻の点が増え、正時の点はそのまま。気温のほかの線には足さない", () => {
    const out = withNow(points(), now(withEnds));
    expect(out.filter((p) => !Number.isInteger(p.hour)).map((p) => p.v)).toEqual([9.7, 4.1, 6.7]);
    expect(now(withEnds, { item: "humidity" })!.ends).toEqual([]);
  });
  it("比べる日があるときの読み取りは、正時どうしのまま", () => {
    const strip = renderPart(HourCompare, { store: store(), station: S, date: D, other: "2026-12-25", metricId: "temp", today: D }, null, (b) => b.querySelector(".readout-card")!.textContent!);
    expect(strip).toContain("14時");
    expect(strip).toContain("7.1");
    expect(strip).not.toContain("6.7");
  });
});

describe("守り：「いま」の線・点を描く図は、nowPoint の型を受け取る", () => {
  it("印の名前を描いている部品は、どれも nowPoint を読む", () => {
    const files = globSync("src/ui/**/*.tsx").filter((f) => /\b(day-now|dg-now|aq-now|day-curve-now)\b|data-now\b/.test(readFileSync(f, "utf8")));
    // 1 年の中の「今日」の印（日の出入りの札・暦）は、時刻の「いま」ではない。
    const flows = files.filter((f) => !/koyomi|kou|sunCards/i.test(f));
    expect(flows.length).toBeGreaterThanOrEqual(6);
    expect(flows.filter((f) => !/from "(\.\.\/)+nowPoint"/.test(readFileSync(f, "utf8")))).toEqual([]);
  });
});
