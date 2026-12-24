// 今日の「明日の朝」の言い方（12/16 23:32 の実機、段3 中の決まり①）。まとめの気温の行（daySummaryLines tempLine）と
// 今日の分け方（todaySplit restWord）が、同じ決め方（shared/words/nextMorning.ts）で言う。決め手は今の観測と明日の最低の予報の 2 つだけ。
// きっかけ：「いま 11.7℃（23:20観測）。…明日の朝は 12.0℃ まで」と、いまより高い値に下がる向きの言葉。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { summaryLines } from "../support/daySummaryText";
import { restWord, shownOf, splitToday } from "../support/todaySplitText";
import type { WeatherRow } from "../../shared/types";

const D = "2026-12-16";
const row = (o: Partial<WeatherRow>): WeatherRow => ({ date: D, n: 24, type: "forecast", provider: "JMA", raw: {}, quality: {}, ...o });
// 22 時まで観測、23・24 時が予報（夜の形）
const hours = Array.from({ length: 24 }, (_, i) => row({ n: i + 1, type: i + 1 <= 22 ? "actual" : "forecast", temp: 12 + (i % 5) / 10, rain: 0 }));
const low = { v: 12, text: "12.0" };
/** まとめの気温の行の「明日」の文。 */
const lineOf = (now: number | null) =>
  summaryLines({ row: row({ max: 17, min: 9.8 }), hours, feelWord: null, nextMin: low, sun: { rise: "6:59", set: "17:07" }, daytime: { from: 540, to: 1020 }, past: false, today: true, hourNow: 23, now: { temp: now, rain: 0, at: "23:20" } })
    .find((l) => l.label === "気温")!
    .text.split("。")
    .find((x) => x.includes("明日"))!;
/** 今日の分け方の「明日」の文。 */
const splitOf = (now: number | null) => restWord(shownOf(splitToday(hours, 23)!), "temp", low, now).split("。").find((x) => x.includes("明日"))!;

describe("明日の朝の言い方は、今の観測と明日の最低の予報で決める（2 か所で同じ）", () => {
  it("いま 11.7℃・明日の最低 12.0℃（12/16 の実機）：下がる向きの言葉を出さず、予報の値だけ", () => {
    expect(lineOf(11.7)).toBe("明日の最低の予報は 12.0℃");
    expect(splitOf(11.7)).toBe("明日の最低の予報は 12.0℃");
  });
  it("いま 15.0℃・明日の最低 12.0℃：今の言い方のまま（まとめは「まで」、今日の分け方は「まで下がりそう」）", () => {
    expect(lineOf(15)).toBe("明日の朝は 12.0℃ まで");
    expect(splitOf(15)).toBe("明日の朝は 12.0℃ まで下がりそう");
  });
  it("同じ値（いま 12.0℃）：下がるとは言わない", () => {
    expect(lineOf(12)).toBe("明日の最低の予報は 12.0℃");
    expect(splitOf(12)).toBe("明日の最低の予報は 12.0℃");
  });
  it("今の観測が無い：下がるとは分からないので、予報の値だけ", () => {
    expect(lineOf(null)).toBe("明日の最低の予報は 12.0℃");
    expect(splitOf(null)).toBe("明日の最低の予報は 12.0℃");
  });
});
