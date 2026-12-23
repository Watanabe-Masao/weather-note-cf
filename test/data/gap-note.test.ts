// 月・年の概要の「欠けた日と理由」（段5、12/23 渡辺さん 案 A）。日数は集計が使った日（usedDays）と同じ。答えは手で書いた。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../../src/data/store";
import { gapGroups, gapKind, gapLine, gapMore } from "../../src/gapWords";
import { GapNote } from "../../src/ui/GapNote";
import { statsOf } from "../../src/ui/MonthReview";
import { type DayState, fakeStore } from "../support/store";

const TODAY = "2026-12-01";
const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const row = (d: string, o: Partial<WeatherRow> = {}) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: { temp: "15", max: "20", min: "10", rain: "2", sun: "5" }, quality: {}, temp: 15, max: 20, min: 10, rain: 2, sun: 5, ...o }) as WeatherRow;
const no = (field: string, raw: string) => ({ [field]: null, raw: { temp: "15", max: "20", min: "10", rain: "2", sun: "5", [field]: raw } }) as Partial<WeatherRow>;
/** 日（11 月の日）ごとの差し替え。null は行の無い日。 */
function note(change: Record<number, Partial<WeatherRow> | null>, states: Record<string, DayState> = {}): string {
  const rows = Object.fromEntries(days.map((d) => { const c = change[+d.slice(8)]; return [d, c === null ? null : row(d, c)]; }));
  const store = fakeStore({ days: rows, states, other: "ready", kind: "fixed", fetchedAt: Date.parse("2026-12-01T00:00:00Z") }) as unknown as WeatherStore;
  const html = renderToStaticMarkup(createElement(GapNote, { s: statsOf(store, "47893", days), days, store, station: "47893", today: TODAY }));
  return html.replace(/<[^>]+>/g, "").replace("ⓘ", "").trim();
}
const INS = { sun: 3.2, quality: { sun: "insufficient" } } as Partial<WeatherRow>;

describe("欠けた日と理由の 1 行（GapNote）", () => {
  it("欠けが無ければ何も出さない", () => expect(note({})).toBe(""));
  it("見本の文：資料不足とまだ公表前", () => {
    expect(note({ 12: INS, 30: no("sun", "") })).toBe("日照時間は28日分です。11/12 は気象庁の資料不足、11/30 はまだ公表前。");
  });
  it("値なしの印・読めない書き方・わけの分からない空欄を、別の言葉で言う", () => {
    expect(note({ 3: no("rain", "×") })).toBe("降水量は29日分です。11/3 は気象庁の値なし。");
    expect(note({ 3: no("rain", "?") })).toBe("降水量は29日分です。11/3 は読み取れていません。");
  });
  it("行の無い日：取得の失敗と、記録が見つからない日を取り違えない。全部の項目なら「どの項目も」", () => {
    expect(note({ 3: null }, { "2026-11-03": "error" })).toBe("どの項目も29日分です。11/3 は取れませんでした。");
    expect(note({ 3: null })).toBe("どの項目も29日分です。11/3 は記録が見つかりません。");
  });
  it("続いた日は「〜」、同じ理由が続けば理由は 1 回、4 つ目からは「ほか N日」", () => {
    expect(note({ 3: INS, 4: INS, 5: INS, 9: INS })).toBe("日照時間は26日分です。11/3〜11/5・11/9 は気象庁の資料不足。");
    expect(note({ 1: INS, 3: INS, 5: INS, 7: INS, 8: INS })).toBe("日照時間は25日分です。11/1・11/3・11/5 は気象庁の資料不足、ほか2日。");
  });
  it("続いた日でも理由が違えば分けて言う", () => {
    expect(note({ 3: INS, 4: no("sun", "×") })).toBe("日照時間は28日分です。11/3 は気象庁の資料不足、11/4 は気象庁の値なし。");
  });
  it("同じ日・同じ理由の項目はまとめ、違えば分ける", () => {
    expect(note({ 3: { max: null, min: null, raw: { temp: "15", max: "×", min: "×", rain: "2", sun: "5" } }, 12: INS })).toBe("最高気温・最低気温は29日分です。11/3 は気象庁の値なし。日照時間は29日分です。11/12 は気象庁の資料不足。");
  });
  it("読み込み中は言わない", () => expect(note({ 12: INS }, { "2026-11-20": "empty" })).toBe(""));
});

describe("理由の決め方と ⓘ（gapWords）", () => {
  it("速報・予報の行のままの日は、30 日のうちは「まだ公表前」、過ぎれば「わけが分からない」", () => {
    const f = row("2026-11-30", { type: "forecast" });
    expect([gapKind(f, false, "sun", TODAY), gapKind(f, false, "sun", "2027-01-15")]).toEqual(["waiting", "unexplained"]);
    expect(gapKind(row("2026-11-30", { ...no("sun", "5"), provisional: true }), false, "sun", TODAY)).toBe("waiting");
    expect(gapKind(row("2025-11-30", no("sun", "")), false, "sun", TODAY)).toBe("unexplained");
  });
  it("ⓘ：文に入りきらない組は全部の日を並べ、出ている理由だけを説明する", () => {
    const rows = days.map((d) => row(d, [1, 3, 5, 7].includes(+d.slice(8)) ? INS : {}));
    const all = { temp: days, max: days, min: days, rain: days };
    const g = gapGroups(days, rows, { ...all, sun: days.filter((d) => ![1, 3, 5, 7].includes(+d.slice(8))) }, () => false, TODAY);
    const more = gapMore(g);
    expect(gapLine(g)).toContain("ほか1日");
    expect(more[0]).toBe("日照時間：11/1・11/3・11/5・11/7 は気象庁の資料不足");
    expect([more.length, more[1].startsWith("資料不足："), more[2]]).toEqual([3, true, "欠けた日は、その項目の平均・合計・日数・目立った日に入れていません。"]);
  });
  it("選んだ日が飛んでいれば、間の日をまたいで「〜」にしない", () => {
    const sel = ["2026-11-07", "2026-11-14"];
    const g = gapGroups(sel, sel.map((d) => row(d, INS)), { temp: sel, max: sel, min: sel, rain: sel }, () => false, TODAY);
    expect(gapLine(g)).toBe("日照時間は0日分です。11/7・11/14 は気象庁の資料不足。");
  });
});
