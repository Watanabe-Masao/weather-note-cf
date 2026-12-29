// 今月の雨の日の札（src/ui/todayAnswer/monthRainCard.tsx、12/19 見本 第 3 版）：一言は言葉の層の lead・leadWord のまま、
// しずくの数は組の差の a・b と同じ（数え直さない）、しずくは縮めず 1 段 10 個で折り返す、主文と読み上げは sr-only に残す。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { barOf, type MonthRainInput, withMonthRainNow } from "../../shared/claims/monthRain";
import { PREV_SAME_WEEKDAY } from "../../shared/prevYear";
import { readSaid } from "../../shared/said";
import { monthRainWeightOf } from "../../shared/weight/monthRain";
import { MONTH_RAIN_BY_ID, MONTH_RAIN_MAIN, monthRainCardSaid } from "../../shared/words/monthRainDays";
import { sayOneOf } from "../../shared/words/rule";
import { type AggDay, pairDiffOf } from "../../shared/wpe/publicPeriod";
import { DROPS_PER_ROW, dropRows, MonthRainTile } from "../../src/ui/todayAnswer/monthRainCard";

const TODAY = "2026-12-19";
const row = (date: string, rain: number | null) => ({ date, n: +date.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, rain }) as unknown as WeatherRow;
function inputOf(a: string, b: string): MonthRainInput {
  const da: string[] = [];
  for (let d = "2026-12-01"; d < TODAY; d = addDays(d, 1)) da.push(d);
  const db = da.map((d) => addDays(d, -PREV_SAME_WEEKDAY));
  const v = (c: string) => (c === "1" ? 5 : c === "x" ? null : 0);
  const day = (d: string, c: string): AggDay => ({ date: d, row: row(d, v(c)), fixed: true, fetchedAt: Date.parse(`${addDays(d, 3)}T00:00:00+09:00`) });
  const fr = (ds: string[]) => ({ from: ds[0]!, to: addDays(ds[ds.length - 1]!, 1) });
  const [A, B] = [da.map((d, i) => day(d, a[i]!)), db.map((d, i) => day(d, b[i]!))];
  const ask = (m: string) => {
    const r = pairDiffOf(m, "47893", { a: A, b: B }, { a: fr(da), b: fr(db) }, { now: "2026-12-25T00:00:00+09:00" });
    if (!r.result || !("d" in r.result)) throw new Error("no pair");
    return r.result;
  };
  const mm = new Map([...A, ...B].flatMap((d) => (typeof d.row?.rain === "number" ? [[d.date, d.row.rain] as const] : [])));
  return withMonthRainNow({ meaning: "period.rainDays", where: "47893", plan: { partner: "sameWeekday", a: da, b: db }, pair: ask("period.rainDays"), total: { pair: ask("period.rainTotal"), mm }, partial: [] });
}
function render(i: MonthRainInput) {
  const w = { ...i, weight: monthRainWeightOf(i) };
  const r = sayOneOf(MONTH_RAIN_MAIN, MONTH_RAIN_BY_ID, w, { baseDate: TODAY });
  const words = monthRainCardSaid(w);
  if (r.kind !== "accepted" || !words) throw new Error(r.kind);
  return { r, words, html: renderToStaticMarkup(createElement(MonthRainTile, { input: i, result: r, words })) };
}
/** しずくの列（降った量の棒は、その後ろの mr-head から）。 */
const side = (h: string, s: "a" | "b") => h.slice(h.indexOf(`data-side="${s}"`), s === "a" ? h.indexOf('data-side="b"') : h.indexOf("mr-amount"));
const drops = (h: string) => h.split("<path").length - 1;

describe("今月の雨の日の札", () => {
  it("一言は言葉の層のまま（少ないだけ太字）、主文は読み上げに残す", () => {
    const { r, words, html } = render(inputOf("001000001000000100", "100110010010100110"));
    expect(html).toContain('<span class="mr-lead">今月は、前年より雨の日も量も<b>少ない</b>');
    expect(html).toContain(`<span class="sr-only">。${r.text}</span>`);
    expect(html).toContain(readSaid(words.speech));
    expect(html).toContain("12/1〜12/18、前年は同じ曜日の日");
  });
  it("しずくの数は組の差の a・b と同じ（今年は塗り、前年は枠）", () => {
    const i = inputOf("001000001000000100", "100110010010100110");
    const { html } = render(i);
    expect([drops(side(html, "a")), drops(side(html, "b"))]).toEqual([i.pair.a, i.pair.b]);
    expect(side(html, "a")).not.toContain("mr-drop-line");
    expect(drops(side(html, "b"))).toBe(side(html, "b").split("mr-drop-line").length - 1);
    expect(side(html, "a")).toContain("3 日");
    expect(side(html, "b")).toContain("8 日");
  });
  it("欠けのある日は組から外れ、しずくにも数にも入らない", () => {
    const i = inputOf("101000001000000100", "10x110010010100110");
    const { html } = render(i);
    expect([i.pair.a, i.pair.pairs]).toEqual([3, 17]); // 12/1・12/3・12/9・12/16 のうち 12/3 は前年の相手が無く外す
    expect(drops(side(html, "a"))).toBe(3);
    expect(html).toContain("比べられた日では、前年より雨の日も量も<b>少ない</b>");
    expect(html).toContain("比べられた 17 日（1 日は記録が無く外した）");
  });
  it("しずくは縮めず 1 段 10 個で折り返す", () => {
    expect(DROPS_PER_ROW).toBe(10);
    expect([dropRows(0), dropRows(3), dropRows(10), dropRows(14), dropRows(31)]).toEqual([[], [3], [10], [10, 4], [10, 10, 10, 1]]);
    const { html } = render(inputOf("111011101110111011", "001000100001000100"));
    const a = side(html, "a");
    expect(a.split("<svg").length - 1).toBe(2);
    expect(a).toContain('width="180"');
    expect(a).toContain('width="72"');
  });
  it("降った量：今年と前年の合計と、同じ目盛りの棒（長い方が全幅）、日ごとの区切り", () => {
    const { html } = render(inputOf("001000001000000100", "100110010010100110")); // 5 mm の日が 3 日と 8 日
    const bars = html.slice(html.indexOf("mr-amount"));
    expect(bars).toContain("15.0 mm");
    expect(bars).toContain("40.0 mm");
    expect(bars).toContain("calc(37.5% - 0px)");
    expect(bars).toContain("calc(100% - 2px)");
    expect(bars.split("<line").length - 1).toBe(2 + 7);
    expect(bars).toContain("棒の区切り＝1 日ごとの量");
  });
  it("量を言えない日は、しずくだけの形", () => {
    const { html } = render(withMonthRainNow({ ...inputOf("001000001000000100", "100110010010100110"), total: null }));
    expect(html).not.toContain("mr-bar");
    expect(html).not.toContain("mr-head");
    expect(html).toContain("今月は、前年より雨の日が<b>少ない</b>");
  });
  it("区切りは、棒の端や前の区切りに近すぎる所には引かない", () => {
    const sum = (...v: number[]) => ({ total: v.reduce((s, x) => s + x, 0), days: v.map((x, k) => ({ date: `2026-12-0${k + 1}`, v: x })) });
    expect(barOf(sum(50, 50), 100)).toEqual({ width: 100, cuts: [50] });
    expect(barOf(sum(10, 10), 80)).toEqual({ width: 25, cuts: [12.5] });
    expect(barOf(sum(1, 49, 1, 49), 100).cuts).toEqual([50]);
    expect(barOf(sum(99, 1), 100).cuts).toEqual([]);
    expect(barOf(sum(), 0)).toEqual({ width: 0, cuts: [] });
  });
  it("数えた日は閉じた形で始まる（押して開く）", () => {
    const { html } = render(inputOf("001000001000000100", "100110010010100110"));
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("数えた日を見る");
    expect(html).not.toContain("nw-days");
  });
});
