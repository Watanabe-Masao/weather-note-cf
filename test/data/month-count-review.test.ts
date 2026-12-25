// 月の概要の日数と、同じ日の続いた日数・否定の文が、同じ採否から答える（12/21 外部レビュー CNT-R01〜R10 の反証 T01〜T12）。
// 日数は台帳の意味（statsOf → aggregateOf、agg.count@2）。続いた日数と「雨の日はなかった」は、その答えの日ごとの成立・不成立・不明（states）から。
// 予報の行のままの日は観測として数えない（不明）。時間帯で絞ったときは 1 日全体の用語（夏日など）を使わない。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { sameWeekdayBack } from "../../shared/prevYear";
import { countShown, shownOf, statsOf } from "../../src/monthStats";
import { MonthReport } from "../../src/ui/month/MonthReport";
import { PairNote } from "../../src/ui/month/MonthTile";
import { reviewWireOf } from "../../src/monthWire";
import { standoutsOf } from "../../src/monthReport";
import { countName } from "../../src/monthCountWords";
import { fakeStore } from "../support/store";
import { row as wrow } from "../support/weather";

const S = "47893";
const days3 = ["2026-11-01", "2026-11-02", "2026-11-03"];
const row = (d: string, o: Partial<WeatherRow> = {}) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 20, min: 12, rain: 0, sun: 3, ...o }) as WeatherRow;
const fc = (d: string, o: Partial<WeatherRow> = {}) => ({ ...row(d, o), type: "forecast", provider: "Open-Meteo" }) as WeatherRow;
const storeOf = (rows: Record<string, WeatherRow | null>, kind: "fixed" | "variable" = "fixed") => fakeStore({ days: rows, other: "ready", kind, fetchedAt: Date.parse("2026-12-05T00:00:00Z") });
const by = (ds: string[], f: (d: string, i: number) => WeatherRow | null) => Object.fromEntries(ds.map((d, i) => [d, f(d, i)]));
const report = (rows: Record<string, WeatherRow | null>, ds = days3) => {
  const store = storeOf(rows);
  const daysB = ds.map((d) => sameWeekdayBack(d));
  return renderToStaticMarkup(createElement(MonthReport, { station: S, days: ds, daysB, parts: null, mo: statsOf(store, S, ds), moB: statsOf(store, S, daysB), picked: false, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown: null, store }))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
};
const sentence = (t: string, head: string) => t.match(new RegExp(`${head}[^。]*。`))?.[0];

describe("線の境目（T01・T02）", () => {
  it("T01 冬日は 0℃ 未満：-0.1・0.0・0.1℃ なら 1日", () => {
    const s = statsOf(storeOf(by(days3, (d, i) => row(d, { min: [-0.1, 0, 0.1][i] }))), S, days3);
    expect([s.frost, s.whole.frost]).toEqual([1, true]);
  });
  it("T02 夏日は 25℃ 以上：24.9・25.0・25.1℃ なら 2日", () => {
    const s = statsOf(storeOf(by(days3, (d, i) => row(d, { max: [24.9, 25, 25.1][i] }))), S, days3);
    expect([s.hot25, !!s.q.hot25?.lower]).toEqual([2, false]);
  });
});

describe("予報の行のままの日（T03・T04）", () => {
  it("T03 確かな冬日 1日と予報の冬日 1日：少なくとも 1日", () => {
    const s = statsOf(storeOf({ "2026-11-01": row("2026-11-01", { min: -1 }), "2026-11-02": fc("2026-11-02", { min: -1 }), "2026-11-03": row("2026-11-03") }), S, days3);
    expect(countShown(s, "frost")).toBe("少なくとも 1日");
  });
  it("T04 日照 7 時間の観測 1日・予報 2日：晴れの日は少なくとも 1日で、3日続いたとは言わない", () => {
    const t = report({ "2026-11-01": row("2026-11-01", { sun: 7 }), "2026-11-02": fc("2026-11-02", { sun: 7 }), "2026-11-03": fc("2026-11-03", { sun: 7 }) });
    expect(sentence(t, "日照 6時間以上")).toBe("日照 6時間以上の晴れの日は 少なくとも 1日。");
  });
  it("T04b 予報の行の雨が 0 でも「雨の日はなかった」と言い切らない（取れた日の範囲を言う）", () => {
    const t = report({ "2026-11-01": row("2026-11-01"), "2026-11-02": fc("2026-11-02"), "2026-11-03": fc("2026-11-03") });
    expect(t.includes("雨の日はなかった")).toBe(false);
    expect(sentence(t, "取れた")).toBe("取れた 1日の中では、雨（1mm以上）の日はなかった。");
  });
  it("T04c 予報の行の寒暖差・強風は観測の日数に入れない（強風の入力は windMax・gust、12/22 再レビュー CNT-R15）", () => {
    const wind = { windMax: 16, gust: 25 } as Partial<WeatherRow>;
    const t = report({ "2026-11-01": row("2026-11-01", { max: 25, min: 10, ...wind }), "2026-11-02": fc("2026-11-02", { max: 25, min: 10, ...wind }), "2026-11-03": row("2026-11-03", { windMax: 5, gust: 10 } as Partial<WeatherRow>) });
    expect(sentence(t, "寒暖差")).toBe("寒暖差 10℃以上の日が 少なくとも 1日。");
    expect(sentence(t, "強風・暴風")).toBe("強風・暴風（風の目安）の日は 少なくとも 1日。");
  });
  it("T04d 台風の域に入った日が予報の行なら「うち台風」に数えない（台帳の穴 N28）", () => {
    const wind = { windMax: 16, gust: 25 } as Partial<WeatherRow>;
    const rows = { "2026-11-01": row("2026-11-01", wind), "2026-11-02": fc("2026-11-02", wind), "2026-11-03": row("2026-11-03", { windMax: 5, gust: 10 } as Partial<WeatherRow>) };
    const store = storeOf(rows);
    const daysB = days3.map((d) => sameWeekdayBack(d));
    const ty = (date: string) => ({ date, storm: { id: "2026-25", year: 2026, number: 25, name: "TEST" }, gale: true, violent: false, nearestKm: 100, pressure: 970 });
    const typhoons = new Map(days3.slice(0, 2).map((d) => [d, ty(d)] as const));
    const t = renderToStaticMarkup(createElement(MonthReport, { station: S, days: days3, daysB, parts: null, mo: statsOf(store, S, days3), moB: statsOf(store, S, daysB), picked: false, standouts: [], typhoons, typhoonsB: new Map(), typhoonKnown: null, store }))
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
    expect(sentence(t, "強風・暴風")).toBe("強風・暴風（風の目安）の日は 少なくとも 1日（うち台風 1日）。");
  });
});

describe("資料不足（T05）", () => {
  it("T05 日照 7 時間でも資料不足なら晴れの日に入れず、続きも切る", () => {
    const s = statsOf(storeOf(by(days3, (d, i) => row(d, { sun: 7, ...(i === 1 ? { quality: { sun: "insufficient" } } : {}) }))), S, days3);
    expect([s.sunnyDays, !!s.q.sunnyDays?.lower, s.states.sunnyDays?.map((x) => x.state)]).toEqual([2, true, [true, null, true]]);
  });
});

describe("時間帯で絞ったとき（T06）", () => {
  it("T06 1 日の最高 29℃、朝だけ 23℃：時間帯の数は「25℃以上になった日」で、夏日とは言わない", () => {
    const hours = Object.fromEntries(days3.map((d) => [d, Array.from({ length: 24 }, (_, i) => wrow({ date: d, n: i + 1, type: "actual", provider: "JMA", temp: i + 1 >= 12 && i + 1 <= 16 ? 29 : 23, rain: 0, sun: 0, humidity: 60, wind: 2, pressure: 1015 }))]));
    const ds = days3;
    const daysB = ds.map((d) => sameWeekdayBack(d));
    const store = fakeStore({ days: Object.fromEntries([...ds, ...daysB].map((d) => [d, row(d, { max: 29 })])), hours: { ...hours, ...Object.fromEntries(daysB.map((d) => [d, hours[ds[0]].map((h) => ({ ...h, date: d }))])) }, other: "ready", kind: "fixed", fetchedAt: Date.parse("2026-12-05T00:00:00Z") });
    const parts = new Set(["morning"] as const);
    const t = renderToStaticMarkup(createElement(MonthReport, { station: S, days: ds, daysB, parts, mo: statsOf(store, S, ds, parts), moB: statsOf(store, S, daysB, parts), picked: false, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown: null, store })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(sentence(t, "選んだ時間帯に25")).toBe("選んだ時間帯に25℃以上になった日は 0日、前年同曜日は 0日。");
    expect(t.includes("夏日")).toBe(false);
    expect(countName("hot25", true)).toBe("25℃以上になった日");
    expect(countName("hot25", false)).toBe("夏日");
  });
});

describe("空の期間と、値の無い期間（T09・T10）", () => {
  it("T09 予定 0日：確かな「0日」と言わない", () => {
    const s = statsOf(storeOf({}), S, []);
    expect([shownOf(s, "hot25", 0, "日"), shownOf(s, "rainDays", 0, "日")]).toEqual(["—", "—"]);
  });
  it("T10 予定 30日・使えた日 0：どの日も不明", () => {
    const ds = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
    const s = statsOf(storeOf(by(ds, () => null)), S, ds);
    expect([shownOf(s, "hot25", 0, "日"), countShown(s, "frost")]).toEqual(["—", "—"]);
    const t = report(by(ds, () => null), ds);
    expect([t.includes("雨の日はなかった"), t.includes("取れた")]).toEqual([false, false]);
  });
});

describe("確定前の日（T11）", () => {
  it("T11 確定前の観測を使った日数は、確定前の印を持つ", () => {
    const s = statsOf(storeOf(by(days3, (d) => row(d, { rain: 3 })), "variable"), S, days3);
    expect(!!s.q.rainDays?.prov).toBe(true);
  });
});

// 12/22 再レビュー（CNT-R11〜R13・R16）：採否を変えたら、同じ行を読む文を全部確かめる。
describe("目立った日と AI に渡す事実は観測の行だけ（R11・R16）", () => {
  const ds = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
  const rows = by(ds, (d, i) => (i === 29 ? fc(d, { max: 31, min: -3, rain: 88 }) : row(d, { max: 20 + (i % 3) * 0.5 })));
  const store = storeOf(rows);
  const a = statsOf(store, S, ds);
  it("予報の行の 11/30（最高 31℃・雨 88mm）を、いちばん暑い日・雨がいちばん多い日にしない", () => {
    const st = standoutsOf(a.observed, ds);
    expect(st.some((x) => x.p?.dates.includes("2026-11-30"))).toBe(false);
    expect(st.find((x) => x.label === "いちばん暑い日")?.used).toBe(29);
  });
  it("AI に渡す日の数は観測の行のある 29日", () => {
    const b = statsOf(store, S, ds.map((d) => sameWeekdayBack(d)));
    const w = reviewWireOf({ month: "2026-11", sel: ds, a, b, pr: {} as never, recent: undefined, standouts: standoutsOf(a.observed, ds) });
    expect(w?.days).toBe(29);
  });
});

describe("時間帯で絞ったときの組の注記（R12）", () => {
  it("「夏日・真夏日・雨の日」でなく、表の行と同じ名前で言う", () => {
    const p = { pairs: 29, expected: 30, a: 0, b: 0, d: 0, used: { a: [], b: [], provisional: [] } };
    const pairs = { temp: { ...p, a: 15, b: 15 }, rainDays: p, hot25: p, hot30: p } as never;
    const t = renderToStaticMarkup(createElement(PairNote, { pairs, keys: ["temp", "rainDays", "hot25", "hot30"], banded: true }));
    expect(t.includes("夏日")).toBe(false);
    expect(t.includes("・雨の日")).toBe(false);
    expect(t).toContain("1mm以上の雨の日 29 日");
    expect(t).toContain("25℃以上になった日 29 日");
  });
});

describe("台風の未記録の注記（R13）", () => {
  it("記録の届いていない日が予報の行でも、まだ記録に入っていないと言う", () => {
    const ds = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
    const rows = by(ds, (d, i) => (i >= 27 ? fc(d) : row(d)));
    const store = storeOf(rows);
    const daysB = ds.map((d) => sameWeekdayBack(d));
    const record = { storms: [], ranges: [{ from: "2026-01-01", to: "2026-11-27", source: "best" as const }] };
    const t = renderToStaticMarkup(createElement(MonthReport, { station: S, days: ds, daysB, parts: null, mo: statsOf(store, S, ds), moB: statsOf(store, S, daysB), picked: false, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown: { none: false, record }, store }))
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
    expect(sentence(t, "11/28〜11/30の台風は")).toBe("11/28〜11/30の台風は、まだ記録に入っていません。");
  });
});
