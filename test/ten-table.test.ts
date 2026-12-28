// 10 分ごとの表の読み方（worker/src/jma-tables.ts の parseTenTable、12/28 の外部レビュー）。頁は作り物。
// 「24.3 )」「4.6 ]」は、倉庫の棚の5年分に実際にある書き方（2025-06-15・2024-11-18）。時刻の並びの崩れは、棚には1日も無い。
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { tenOf } from "../scripts/lookback-around.mjs";
import { parseFullDay, parseTenTable } from "../worker/src/jma-tables";

const D = "2026-12-09";
const tr = (tag: string, xs: string[]) => `<tr>${xs.map((x) => `<${tag}>${x}</${tag}>`).join("")}</tr>`;
const clock = (i: number) => `${String(Math.floor(i / 6)).padStart(2, "0")}:${i % 6}0`;
type Over = Partial<Record<"time" | "rain" | "temp" | "gust" | "sun", string>>;
/** 何もなければ、雨なし・4.0℃・最大瞬間 2.0m/s・日照は空欄。over は何番目（1〜144）→ 差し替え。 */
const page = (over: Record<number, Over> = {}) =>
  `2026年12月9日<table class="data2_s">${tr("th", ["時分", "気圧(hPa)", "降水量(mm)", "気温(℃)", "相対湿度(％)", "風向・風速(m/s)", "日照時間(分)"])}${tr("th", ["現地", "海面", "平均", "風向", "最大瞬間", "風向"])}${Array.from({ length: 144 }, (_, k) => k + 1).map((i) => tr("td", [over[i]?.time ?? clock(i), "1000.0", "1001.0", over[i]?.rain ?? "--", over[i]?.temp ?? "4.0", "50", "1.0", "北", over[i]?.gust ?? "2.0", "北", over[i]?.sun ?? ""])).join("")}</table>`;
const peaks = (over: Record<number, Over>) => tenOf(page(over), D, { parseTenTable }).peaks;

/** 1 時間ごとの表。hours は並べる時刻。 */
const hourly = (hours: number[]) => `<table id="tablefix1">${tr("th", ["時", "降水量(mm)", "気温(℃)"])}${hours.map((h) => tr("td", [String(h), "--", "10.0"])).join("")}</table>`;
const HOURS = Array.from({ length: 24 }, (_, i) => i + 1);
it("TT4 1 時間ごとの表：24 行あっても、時刻が重なり 1 つ抜けた表・逆の順の表は断る", () => {
  expect(parseFullDay(hourly(HOURS)).map((r) => r.n)).toEqual(HOURS);
  expect(() => parseFullDay(hourly(HOURS.map((h) => (h === 5 ? 4 : h))))).toThrow("並びが違う（4時）");
  expect(() => parseFullDay(hourly([...HOURS].reverse()))).toThrow("並びが違う");
  expect(() => parseFullDay(hourly(HOURS.slice(1)))).toThrow("23（24 のはず）");
});

describe("10 分ごとの表", () => {
  it("TT1 印の前に空白があっても、値と品質を読む。元の字は残す。数の途中の空白はつなげない", () => {
    const rows = parseTenTable(page({ 1: { temp: "7.3 )", gust: "4.6 ]", rain: "-- )" }, 2: { temp: "7.3&#160;)" }, 3: { temp: "7 .3" }, 4: { temp: "×" }, 5: { sun: "0" } }));
    expect(rows[0]).toMatchObject({ time: "00:10", temp: 7.3, gust: 4.6, rain: 0, raw: { temp: "7.3 )", gust: "4.6 ]" }, quality: { temp: "partial", gust: "insufficient", rain: "partial" } });
    expect(rows.slice(1, 4).map((r) => r.temp)).toEqual([7.3, null, null]);
    expect(rows.slice(3, 5).map((r) => r.sunMin)).toEqual([null, 0]);
  });
  it.each<[string, Record<number, Over>]>([
    ["同じ時刻が2つ", { 2: { time: "00:10" } }],
    ["逆の順", { 1: { time: "00:20" }, 2: { time: "00:10" } }],
    ["10 分の刻みでない", { 3: { time: "00:31" } }],
    ["無い時刻", { 144: { time: "99:99" } }],
  ])("TT2 144 行あっても、時刻が 00:10〜24:00 の順にそろわない表は断る：%s", (_, over) => expect(() => parseTenTable(page(over))).toThrow("並びが違う"));
  it("TT3 記事の極値：準正常はいちばんになれる。資料不足がいちばんなら言わず、ほかの時刻がいちばんならそのまま言う", () => {
    expect(peaks({ 21: { temp: "7.3 )" } }).max).toEqual({ v: 7.3, at: ["03:30"] });
    expect(peaks({ 21: { temp: "7.3 ]" } }).max).toBeNull();
    expect(peaks({ 21: { gust: "1.5 ]" }, 80: { gust: "9.1" } }).gust).toEqual({ v: 9.1, at: ["13:20"] });
    expect(peaks({ 21: { gust: "×" }, 80: { gust: "9.1" } }).gust).toBeNull();
  });
});
