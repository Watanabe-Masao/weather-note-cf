// 材料の「その月としての観測史上の順位」（scripts/lookback-records.mjs、docs/lookback.md 2-2章）：後の日を入れずに数え直すこと、
// 頁が遅れていても・後の日で埋まっていても、分からない順位を言わないこと。
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { historyOf, laterOf } from "../scripts/lookback-check-values.mjs";
// @ts-expect-error 型の無い .mjs
import { parseRecords, recordsOf, recordsText } from "../scripts/lookback-records.mjs";

type Entry = [v: string, date: string];
const old = (vs: number[], y = 1900): Entry[] => vs.map((v, i) => [v.toFixed(1), `${y + i}/12/3`]);
/** 気象庁の頁の形：見出しの列・10 個の値（日付は値の下）・統計期間。 */
const row = (name: string, xs: Entry[]) => `<tr><th>${name}</th>${xs.map(([v, d]) => `<td>${v}<br>(${d})</td>`).join("")}<td>1886/12<br>2026/12</td></tr>`;
const HIGH = "日最高気温の高い方から<br>(℃)";
const page = (max: Entry[]) => `<table>${row(HIGH, max)}${row("月平均気温の高い方から(℃)", old([9, 8, 7, 6, 5, 4, 3, 2, 1, 0]))}</table>`;
const TODAY: Entry[] = [["26.7", "2026/12/8"], ["23.5", "2026/12/7"], ["23.5", "1968/12/3"], ...old([23.2, 23.1, 23.0, 22.9, 22.8, 22.7, 22.6])];
const day = (date: string, max: number) => ({ date, max, min: null, rain: 0, windMax: null, gust: null });
const DAYS = [day("2026-11-30", 40), day("2026-12-06", 20), day("2026-12-07", 23.5), day("2026-12-08", 26.7), day("2026-12-09", 18)];
const of = (date: string, html = page(TODAY), days = DAYS) => recordsOf(html, days.find((d) => d.date === date), days.filter((d) => d.date <= date));
const max = (date: string, ...rest: [string?, typeof DAYS?]) => of(date, ...rest).items.find((x: { key: string; dir: string }) => x.key === "max" && x.dir === "high");

describe("その月としての観測史上の順位", () => {
  it("その日より後の値を外して数え直す。同じ値は「並ぶ」", () => {
    expect(max("2026-12-07")).toMatchObject({ rank: 1, v: 23.5, same: ["1968-12-03"], since: "1886-12" });
    expect(max("2026-12-08")).toMatchObject({ rank: 1, same: [], prev: { v: 23.5, dates: ["2026-12-07", "1968-12-03"] } });
    const text = recordsText({ ...of("2026-12-07"), unread: [] });
    expect(text).toContain("最高気温の高い方 23.5℃＝1位に並ぶ（同じ値は 1968年12月3日）。1886年からの記録");
    expect(text, "後の日の値は .txt に出ない").not.toContain("26.7");
    expect(recordsText(of("2026-12-08"))).toContain("26.7℃＝1位。それまでの1位は 23.5℃（2026年12月7日・1968年12月3日）");
  });
  it("頁にその日がまだ載っていなくても、日の値から数える（この月の前の日も合わせる）", () => {
    const late = page([["23.5", "1968/12/3"], ...old([23.2, 23.1, 23.0, 22.9, 22.8, 22.7, 22.6, 22.5, 22.4])]);
    expect(max("2026-12-08", late)).toMatchObject({ rank: 1, prev: { v: 23.5, dates: ["2026-12-07", "1968-12-03"] } });
    expect(max("2026-12-08", late, [day("2026-12-07", 25), day("2026-12-08", 24)])).toMatchObject({ rank: 2 });
  });
  it("10位に入らない日は出さない。後の日で表が埋まって境目が見えないときは、分からないと言う", () => {
    expect(of("2026-12-09").items).toEqual([]);
    expect(of("2026-12-09").unsure).toEqual([]);
    expect(of("2026-12-06")).toMatchObject({ items: [], unsure: ["最高気温の高い方"] });
    expect(recordsText(of("2026-12-06"))).toContain("分からない物");
  });
  it("読めないマスのある行・別の月の頁・日の値と違う頁は、順位を言わずに名前を返す", () => {
    expect(parseRecords(page([["--", "2025/12/1"], ...TODAY.slice(1)])).size).toBe(0);
    expect(of("2026-12-08", page([["--", "2025/12/1"], ...TODAY.slice(1)])).unread).toContain("最高気温の高い方");
    expect(of("2026-12-08", page(TODAY).replaceAll("/12/", "/11/")).items).toEqual([]);
    expect(of("2026-12-08", page([["26.6", "2026/12/8"], ...TODAY.slice(1)])).unread).toContainEqual(expect.stringContaining("26.6"));
    expect(recordsText(null)).toContain("取れていない");
  });
});

describe("記事の検査", () => {
  const data = (date: string) => ({ date, days: DAYS, records: of(date) });
  const state = (s: string, date = "2026-12-08") => laterOf(s, data(date)).state;
  it("「観測史上」の順位は、この月の中の順位と分けて、材料の順位で確かめる", () => {
    expect(state("最高は26.7℃で、12月として観測史上いちばん高い値です")).toBe("ok");
    expect(state("最高は、12月として観測史上2位の高さ、高い方です")).toBe("bad");
    expect(state("最高は、12月として観測史上1位に並ぶ高い値です", "2026-12-07")).toBe("ok");
    expect(state("最高は、12月として観測史上1位の高い値です", "2026-12-07"), "同じ値の日があるのに、並ぶと書いていない").toBe("bad");
    expect(state("最高は、12月として観測史上3位の高い値です", "2026-12-09")).toBe("bad");
    expect(state("それでも最高は23.5℃で、高知の12月として、1886年からの記録に並びました", "2026-12-07")).toBe("ok");
    expect(state("最高は23.5℃で、高知の12月として、1886年からの記録に並びました", "2026-12-09")).toBe("unread");
    expect(state("最高は、11月として観測史上いちばん高い値です")).toBe("bad");
    expect(state("最高は観測史上いちばん高い値です"), "月の断りが無い").toBe("unread");
    expect(historyOf("最高は、12月として観測史上いちばん高い値です", { date: "2026-12-08", days: DAYS })).toMatchObject({ state: "unread" });
  });
});
