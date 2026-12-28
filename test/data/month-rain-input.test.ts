// 今月の雨の日の札の入力（src/ui/todayAnswer/monthRainInput.ts、12/19 外部設計レビュー MR-04・05）：店の行から、月の概要と同じ計画・入口で組にする。
// T3（MR-05）：同じ行を渡せば、月の概要の pairsOf の雨の日と同じ答え（基準日・期間・計画・採否・閾値が同じとき）。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { sameWeekdayBack } from "../../shared/prevYear";
import type { WeatherRow } from "../../shared/types";
import { monthRainDates, monthRainInputOf } from "../../src/ui/todayAnswer/monthRainInput";
import { pairsOf } from "../../src/monthStats";
import { fakeStore } from "../support/store";

const ST = "47893";
const TODAY = "2026-12-19";
const row = (date: string, rain: number, type = "actual") => ({ date, n: +date.slice(8), type, provider: "JMA", raw: {}, quality: {}, temp: 10, max: 15, min: 5, rain, sun: 5 }) as unknown as WeatherRow;
const { a, b } = monthRainDates(TODAY);
const RAIN_A = new Set(["2026-12-03", "2026-12-09", "2026-12-16"]);
const RAIN_B = new Set(["2025-12-02", "2025-12-05", "2025-12-06", "2025-12-09", "2025-12-12", "2025-12-14", "2025-12-17", "2025-12-18"]);
const days = (o: Record<string, WeatherRow | null> = {}) => ({ ...Object.fromEntries([...a.map((d) => [d, row(d, RAIN_A.has(d) ? 4 : 0)]), ...b.map((d) => [d, row(d, RAIN_B.has(d) ? 4 : 0)])]), ...o });
const after = (d: string) => Date.parse(`${addDays(d, 3)}T00:00:00+09:00`);
const store = (o: Parameters<typeof fakeStore>[0] extends infer S ? Partial<S> : never = {}) => fakeStore({ days: days(), other: "ready", kind: "fixed", fetchedAt: after, ...o } as Parameters<typeof fakeStore>[0]);

describe("今年と前年の日", () => {
  it("今月の 1 日〜昨日と、それぞれ 364 日前", () => {
    expect([a[0], a[a.length - 1], a.length]).toEqual(["2026-12-01", "2026-12-18", 18]);
    expect(b).toEqual(a.map(sameWeekdayBack));
    expect(monthRainDates("2026-12-01").a).toEqual([]);
  });
});

describe("入力", () => {
  it("組の数と数えた日", () => {
    const i = monthRainInputOf(store(), ST, TODAY);
    if (!i || i === "loading") throw new Error(String(i));
    expect([i.pair.a, i.pair.b, i.pair.d, i.pair.pairs]).toEqual([3, 8, -5, 18]);
    expect(i.pair.counted!.a).toEqual([...RAIN_A].sort());
    expect(i.partial).toEqual([]);
  });
  it("T3 月の概要の pairsOf の雨の日と同じ答え（同じ行・同じ計画）", () => {
    const s = store();
    const i = monthRainInputOf(s, ST, TODAY);
    const pr = pairsOf(s, ST, a, b);
    if (!i || i === "loading" || !pr.rainDays) throw new Error("no");
    expect([i.pair.a, i.pair.b, i.pair.d, i.pair.pairs, i.pair.expected]).toEqual([pr.rainDays.a, pr.rainDays.b, pr.rainDays.d, pr.rainDays.pairs, pr.rainDays.expected]);
  });
  it("降った量も、月の概要の pairsOf の雨の合計と同じ答え", () => {
    const s = store();
    const i = monthRainInputOf(s, ST, TODAY);
    const pr = pairsOf(s, ST, a, b);
    if (!i || i === "loading" || !pr.rain) throw new Error("no");
    expect([i.now.amount!.a.total, i.now.amount!.b.total, i.now.amount!.d]).toEqual([pr.rain.a, pr.rain.b, pr.rain.d]);
    expect([i.now.amount!.a.total, i.now.amount!.b.total]).toEqual([12, 32]);
  });
  it("T5 読み込み中の日があれば loading（欠けと取り違えない）", () => {
    expect(monthRainInputOf(store({ states: { "2025-12-10": "empty" } }), ST, TODAY)).toBe("loading");
  });
  it("T21 予報の行は数えない（両側から外れる）", () => {
    const s = store({ days: days({ "2026-12-09": row("2026-12-09", 4, "forecast") }) });
    const i = monthRainInputOf(s, ST, TODAY);
    if (!i || i === "loading") throw new Error(String(i));
    expect([i.pair.pairs, i.pair.a]).toEqual([17, 2]);
  });
  it("T17 その日の途中で受け取った行は partial に入る", () => {
    const s = store({ fetchedAt: (d: string) => (d === "2026-12-18" ? Date.parse("2026-12-18T15:00:00+09:00") : after(d)) });
    const i = monthRainInputOf(s, ST, TODAY, "2026-12-19T09:00:00+09:00");
    if (!i || i === "loading") throw new Error(String(i));
    expect(i.partial).toEqual(["2026-12-18"]);
  });
  it("今日が 1 日なら作らない", () => {
    expect(monthRainInputOf(store(), ST, "2026-12-01")).toBeNull();
  });
});
