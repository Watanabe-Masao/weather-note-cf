// 時間帯で絞った月：予定した時刻が欠けた日を、取れた時間の和で 1 日分の確定の値にしない（12/14 意味の鍵の独立審査 MK-03・C10・C11）。
// 欠けた日はその項目を欠けとして数える：月の合計は「少なくとも」、前年との差には入らない。予報の時間の行は観測の集計に入れない。
// 答えは手で書いた（昼過ぎの帯の時刻は SUN_DAY から取り、その時刻だけに雨を置く）。
import { describe, it } from "vitest";
import { hoursOf, SUN_DAY } from "../../shared/timeBands";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../../src/data/store";
import { pairsOf, statsOf } from "../../src/ui/MonthReview";
import { fakeStore } from "../support/store";

const ST = "47893";
const days = ["2026-11-01", "2026-11-02"];
const daysB = ["2025-11-02", "2025-11-03"];
const noon = new Set(["noon"] as never[]);
const noonHours = (d: string) => hoursOf(SUN_DAY.bands(d, ST).find((b) => b.id === "noon")!);
const day = (d: string) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 20, min: 10, rain: 9, sun: 5 }) as WeatherRow;
/** 24 時間の行。昼過ぎの時刻にだけ雨 1mm。drop の時刻は行を置かない。edit で行を書き換える。 */
const hours = (d: string, drop: number[] = [], edit: (r: WeatherRow) => WeatherRow = (r) => r) =>
  Array.from({ length: 24 }, (_, i) => i + 1)
    .filter((n) => !drop.includes(n))
    .map((n) => edit({ ...day(d), n, temp: 15, rain: noonHours(d).includes(n) ? 1 : 0, sun: 0.5, humidity: 60, wind: 2, pressure: 1010 } as WeatherRow));
const ALL = [...Array.from({ length: 20 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`), ...Array.from({ length: 20 }, (_, i) => `2025-11-${String(i + 2).padStart(2, "0")}`)];
/** 日の行と 24 時間の行をどの日にも置き、h の日だけ時間の行を差し替える。 */
const storeOf = (h: Record<string, WeatherRow[]>, o: { days?: Record<string, WeatherRow>; hoursKind?: "fixed" | "variable" } = {}): WeatherStore =>
  fakeStore({ days: { ...Object.fromEntries(ALL.map((d) => [d, day(d)])), ...o.days }, other: "ready", kind: "fixed", hoursKind: o.hoursKind, fetchedAt: Date.parse("2026-12-05T00:00:00Z"), hours: Object.fromEntries(ALL.map((d) => [d, h[d] ?? hours(d)])) });
function same(got: unknown, want: unknown) {
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g !== w) throw new Error(`出た：${g}\n要る：${w}`);
}

describe("時間帯の雨：予定した時刻がそろった日だけ確定の値に（MK-03）", () => {
  const n1 = noonHours("2026-11-01");
  it("そろっていれば、帯の時刻の和（1 日に 1mm × 時刻の数）。下限の印なし（前と同じ）", () => {
    const s = statsOf(storeOf({}), ST, days, noon);
    same([s.rain, !!s.q.rain?.lower], [n1.length + noonHours("2026-11-02").length, false]);
  });
  it("11/1 の昼過ぎの 1 時刻が欠けたら、11/1 の帯の雨は欠け：月の合計は 11/2 の分だけで「少なくとも」（C10。前は欠けた時刻を除いた和を確定の値にした）", () => {
    const s = statsOf(storeOf({ "2026-11-01": hours("2026-11-01", [n1[0]]) }), ST, days, noon);
    same([s.rain, !!s.q.rain?.lower], [noonHours("2026-11-02").length, true]);
  });
  it("欠けた日は前年との差に入らない（20 日のうち 1 日が欠け：組は 19。2 日のうち 1 日なら欠けが 1 割を超えるので差は出さない）", () => {
    const st = storeOf({ "2026-11-01": hours("2026-11-01", [n1[0]]) });
    const d11 = Array.from({ length: 20 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
    const b11 = Array.from({ length: 20 }, (_, i) => `2025-11-${String(i + 2).padStart(2, "0")}`);
    same([pairsOf(st, ST, d11, b11, noon).rain?.pairs, pairsOf(st, ST, days, daysB, noon).rain], [19, null]);
  });
  it("予報の時間の行は観測の集計に入れない（C11。前は予報の 99mm を足していた）", () => {
    const s = statsOf(storeOf({ "2026-11-01": hours("2026-11-01", [], (r) => (r.n === n1[0] ? ({ ...r, type: "forecast", rain: 99 } as WeatherRow) : r)) }), ST, days, noon);
    same([s.rain, !!s.q.rain?.lower], [noonHours("2026-11-02").length, true]);
  });
  it("資料不足の時間がある日も、その項目は欠け", () => {
    const s = statsOf(storeOf({ "2026-11-01": hours("2026-11-01", [], (r) => (r.n === n1[0] ? ({ ...r, quality: { rain: "insufficient" } } as WeatherRow) : r)) }), ST, days, noon);
    same([s.rain, !!s.q.rain?.lower], [noonHours("2026-11-02").length, true]);
  });
  it("夜の帯の日照の空欄は、夜で理由のある空欄なので欠けにしない（0）", () => {
    const night = new Set(["darkNight"] as never[]);
    const nh = hoursOf(SUN_DAY.bands("2026-11-01", ST).find((b) => b.id === "darkNight")!);
    const blankSun = (d: string) => hours(d, [], (r) => (nh.includes(r.n) ? ({ ...r, sun: null } as unknown as WeatherRow) : r));
    const s = statsOf(storeOf({ "2026-11-01": blankSun("2026-11-01"), "2026-11-02": blankSun("2026-11-02") }), ST, days, night);
    same([s.sun, !!s.q.sun?.lower], [0, false]);
  });
});

describe("帯の入口で時間の行を確かめる（12/15 意味の鍵の再審査 MK-03 の残り・R03・R04・R12）", () => {
  const n1 = noonHours("2026-11-01");
  const tail = noonHours("2026-11-02").length;
  const extra = (r: Partial<WeatherRow>) => ({ ...day("2026-11-01"), n: n1[0], temp: 15, rain: 99, sun: 0.5, humidity: 60, wind: 2, pressure: 1010, ...r }) as WeatherRow;
  it("同じ時刻の行が 2 つなら、その時刻は欠け（並びによらない。前は後の行が勝ち、並びだけで和が変わった）", () => {
    const after = statsOf(storeOf({ "2026-11-01": [...hours("2026-11-01"), extra({})] }), ST, days, noon);
    const before = statsOf(storeOf({ "2026-11-01": [extra({}), ...hours("2026-11-01")] }), ST, days, noon);
    same([after.rain, !!after.q.rain?.lower, before.rain, !!before.q.rain?.lower], [tail, true, tail, true]);
  });
  it("別の日の行・時刻 1〜24 の外の行は使わない（その時刻は欠け）", () => {
    const other = hours("2026-11-01", [n1[0]]).concat(extra({ date: "2026-11-03", rain: 1 }));
    const out = hours("2026-11-01", [n1[0]]).concat(extra({ n: 25, rain: 1 }));
    same([statsOf(storeOf({ "2026-11-01": other }), ST, days, noon).rain, statsOf(storeOf({ "2026-11-01": out }), ST, days, noon).rain], [tail, tail]);
  });
  it("日の行の雨が資料不足でも、時間ごとの値がそろっていれば、帯の雨は確定の値（日の行の印を帯に借りない。R04）", () => {
    const s = statsOf(storeOf({}, { days: { "2026-11-01": { ...day("2026-11-01"), quality: { rain: "insufficient" } } as WeatherRow } }), ST, days, noon);
    same([s.rain, !!s.q.rain?.lower], [n1.length + tail, false]);
  });
  it("時間ごとの記録が確定前なら、日の記録が確定でも帯の値に確定前の印（R12）", () => {
    same([!!statsOf(storeOf({}, { hoursKind: "variable" }), ST, days, noon).q.rain?.prov, !!statsOf(storeOf({}), ST, days, noon).q.rain?.prov], [true, false]);
  });
});
