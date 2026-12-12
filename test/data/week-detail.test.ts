// 曜日のページ（統計の相談 12/9 渡辺さん）：「いちばん高い・多いのは〇曜」の文は言わない。数と棒は出す。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { WeekDetail } from "../../src/ui/MonthReview";
import { fakeStore } from "../support/store";

const FETCHED = Date.parse("2026-12-01T00:00:00Z");

const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const row = (d: string) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 10 + (+d.slice(8) % 7), min: 5, rain: 0, sun: 7 }) as WeatherRow;

/** 曜日の列の値の欄（値と添え書き）だけを取り出す（落ちたとき、受け取った側にその欄だけが出るように。12/13 完了審査 T-01）。 */
const html = (store: ReturnType<typeof fakeStore>, rows: WeatherRow[]) =>
  renderToStaticMarkup(createElement(WeekDetail, { store, station: "47893", days, rows, rowsB: days.map(() => null), picked: new Set<string>() }));
const cell = (h: string, wd: string) => h.match(new RegExp(`<b class="[^"]*">${wd}</b>.*?<span class="week-detail-num"><i[^>]*>(.*?)</i>`))?.[1].replace(/<[^>]+>/g, "") ?? "（列が無い）";

describe("曜日のページ", () => {
  it("曜日の順位の文を出さない（曜日は天気に意味の無い区切り）。曜日ごとの数は出す", () => {
    // 集計の入口は取得の時刻が分かる日だけを使う（P6、12/12）ので、取得の時刻を持つ保存の層を渡す。
    const store = fakeStore({ days: {}, other: "ready", kind: "fixed", fetchedAt: FETCHED });
    const html = renderToStaticMarkup(createElement(WeekDetail, { store, station: "47893", days, rows: days.map(row), rowsB: days.map(() => null), picked: new Set<string>() }));
    const t = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(t).not.toMatch(/いちばん(高い|低い|多い|少ない)のは/);
    expect(t).toContain("太い塗りの棒はこの月");
    expect(t).toMatch(/月 .*1[0-6]\.0/);
  });
  it("資料不足の値は曜日の平均に入れず、使えた日の数を添える（M-04、12/12）", () => {
    const store = fakeStore({ days: {}, other: "ready", kind: "fixed", fetchedAt: FETCHED });
    // 11/2 は月曜。最高 99（資料不足）を入れると月曜の平均が 30 を超える
    const rows = days.map((d) => (d === "2026-11-02" ? { ...row(d), max: 99, quality: { max: "insufficient" } } : row(d))) as WeatherRow[];
    const t = renderToStaticMarkup(createElement(WeekDetail, { store, station: "47893", days, rows, rowsB: days.map(() => null), picked: new Set<string>() })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(cell(html(store, rows), "月")).toBe("12.0（5日中4日）");
    expect(t).not.toMatch(/[3-9]\d\.\d/);
  });
  it("読み込み中の日があれば、曜日の値も差も「—」（欠けと取り違えない、12/12）", () => {
    // 11/2 だけ読み込み中。ほかの日は読めている（読み込み中を確かめないと、読めた日だけで値が出る）。
    const store = fakeStore({ days: Object.fromEntries(days.map((d) => [d, row(d)])), states: { "2026-11-02": "empty" }, other: "ready", kind: "fixed", fetchedAt: FETCHED });
    const t = renderToStaticMarkup(createElement(WeekDetail, { store, station: "47893", days, rows: days.map(row), rowsB: days.map(() => null), picked: new Set<string>() })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(t).not.toMatch(/\d+\.\d/);
    expect(cell(html(store, days.map(row)), "月")).toBe("—");
  });
});
