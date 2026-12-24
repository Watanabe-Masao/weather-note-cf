// 今月の雨の日の札（src/ui/todayAnswer/monthRainCard.tsx、12/19 見本 第 3 版）：一言は言葉の層の lead・leadWord のまま、
// しずくの数は組の差の a・b と同じ（数え直さない）、しずくは縮めず 1 段 9 つで折り返す、主文と読み上げは sr-only に残す。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { type MonthRainInput, withMonthRainNow } from "../../shared/claims/monthRain";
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
  const r = pairDiffOf("period.rainDays", "47893", { a: da.map((d, i) => day(d, a[i]!)), b: db.map((d, i) => day(d, b[i]!)) }, { a: fr(da), b: fr(db) }, { now: "2026-12-25T00:00:00+09:00" });
  if (!r.result || !("d" in r.result)) throw new Error("no pair");
  return withMonthRainNow({ meaning: "period.rainDays", where: "47893", plan: { partner: "sameWeekday", a: da, b: db }, pair: r.result, partial: [] });
}
function render(i: MonthRainInput) {
  const w = { ...i, weight: monthRainWeightOf(i) };
  const r = sayOneOf(MONTH_RAIN_MAIN, MONTH_RAIN_BY_ID, w, { baseDate: TODAY });
  const words = monthRainCardSaid(w);
  if (r.kind !== "accepted" || !words) throw new Error(r.kind);
  return { r, words, html: renderToStaticMarkup(createElement(MonthRainTile, { input: i, result: r, words })) };
}
const side = (h: string, s: "a" | "b") => h.slice(h.indexOf(`data-side="${s}"`), s === "a" ? h.indexOf('data-side="b"') : h.indexOf("nw-check"));
const drops = (h: string) => h.split("<path").length - 1;

describe("今月の雨の日の札", () => {
  it("一言は言葉の層のまま（少ないだけ太字）、主文は読み上げに残す", () => {
    const { r, words, html } = render(inputOf("001000001000000100", "100110010010100110"));
    expect(html).toContain('<span class="mr-lead">今月は、前年より雨の日が<b>少ない</b>');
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
    expect(html).toContain("比べられた日では、前年より雨の日が<b>少ない</b>");
    expect(html).toContain("比べられた 17 日（1 日は記録が無く外した）");
  });
  it("しずくは縮めず 1 段 9 つで折り返す", () => {
    expect(DROPS_PER_ROW).toBe(9);
    expect([dropRows(0), dropRows(3), dropRows(9), dropRows(14), dropRows(30)]).toEqual([[], [3], [9], [9, 5], [9, 9, 9, 3]]);
    const { html } = render(inputOf("111011101110111011", "001000100001000100"));
    const a = side(html, "a");
    expect(a.split("<svg").length - 1).toBe(2);
    expect(a).toContain('width="162"');
    expect(a).toContain('width="90"');
  });
  it("数えた日は閉じた形で始まる（押して開く）", () => {
    const { html } = render(inputOf("001000001000000100", "100110010010100110"));
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("数えた日を見る");
    expect(html).not.toContain("nw-days");
  });
});
