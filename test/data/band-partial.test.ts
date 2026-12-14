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
const storeOf = (h: Record<string, WeatherRow[]>): WeatherStore =>
  fakeStore({ days: Object.fromEntries(ALL.map((d) => [d, day(d)])), other: "ready", kind: "fixed", fetchedAt: Date.parse("2026-12-05T00:00:00Z"), hours: Object.fromEntries(ALL.map((d) => [d, h[d] ?? hours(d)])) });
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
