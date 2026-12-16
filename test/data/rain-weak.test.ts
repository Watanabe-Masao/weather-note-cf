// 弱い雨が続く予報の、雨の行の言い方（src/daySummaryLines.ts の rainLine・todayRainLine）。
// 12/13 段1 の再審査 A-R2-01（板 A）・B-R2-10（板 B）、渡辺さん J5・J6：
//   - 今日の残り：どの 1 時間も 0.5mm に届かなくても、このあとの合計が 0.5mm 以上なら、合計と強さを言う
//     （同じ画面の「このあと雨 2.4mm の予報」と食い違わない）。
//   - 時間が欠けた日：日の量は捨てず、分かっている時間の数を添える。
// 入力の形は板 A の試験案（rain-review.test.ts）による。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { summaryLines } from "../../src/daySummaryLines";
import { restWord, splitToday } from "../../src/todaySplit";

const row = (n: number, rain: number, observed = false): WeatherRow =>
  ({ date: "2026-11-24", n, type: observed ? "actual" : "forecast", provider: observed ? "JMA" : "Open-Meteo", quality: {}, raw: {}, rain }) as WeatherRow;
const each = (mm: number) => Array.from({ length: 24 }, (_, i) => row(i + 1, mm));
/** 1〜12 時は観測 0、13〜24 時は予報（rest の値）。 */
const todayHours = (rest: number[]) => Array.from({ length: 24 }, (_, i) => (i < 12 ? row(i + 1, 0, true) : row(i + 1, rest[i - 12] ?? 0)));
function rainText(hours: WeatherRow[], o: { today: boolean; day?: number; nowRain?: number }) {
  return summaryLines({
    hours,
    row: row(24, o.day ?? 0),
    today: o.today,
    past: false,
    ...(o.today ? { hourNow: 12, now: { at: "12:10", rain: o.nowRain ?? 0, temp: 15 } } : {}),
    sun: { rise: "6:45", set: "16:59" },
    daytime: { from: 516, to: 1045 },
    feelWord: null,
    nextMin: null,
  } as Parameters<typeof summaryLines>[0]).find((l) => l.label === "雨")!.text;
}

describe("今日の残り：弱い雨が続く予報（J5）", () => {
  it("13〜24 時が各 0.2mm（合計 2.4mm）：合計と強さを言い、「このあと」の文と同じ合計", () => {
    const hours = todayHours(Array(12).fill(0.2));
    expect(restWord(splitToday(hours)!, "rainwind")).toBe("このあと雨 2.4mm の予報。");
    expect(rainText(hours, { today: true, day: 2.4 })).toBe("このあと 2.4mm の予報（どの1時間も0.5mmに届かない）");
  });
  it("合計 0.4mm：今までどおり（0.5mm 以上の見込みは無し、少し降るかも）", () => {
    expect(rainText(todayHours([0.2, 0.2]), { today: true })).toBe("24時までに雨の見込みはなし。12時台に少し降るかも（0.5mm 未満）");
  });
  it("合計 0.5mm ちょうど：合計で言う", () => {
    expect(rainText(todayHours([0.2, 0.3]), { today: true })).toBe("このあと 0.5mm の予報（どの1時間も0.5mmに届かない）");
  });
  it("0.1mm が 5 時間：合計 0.5mm で言う", () => {
    expect(rainText(todayHours([0.1, 0.1, 0.1, 0.1, 0.1]), { today: true })).toBe("このあと 0.5mm の予報（どの1時間も0.5mmに届かない）");
  });
  it("0.2mm と 0.6mm が混ざる：量は全部の時間の合計、0.5mm 以上は時間の数で言う（12/16 外部の点検 B05）", () => {
    // 量だけを先に見る（落ちたとき、どの量を言ったかが分かるように）
    expect(rainText(todayHours([0.2, 0.6, 0.2]), { today: true }).match(/合計 ([\d.]+)mm/)?.[1]).toBe("1.0");
    expect(rainText(todayHours([0.2, 0.6, 0.2]), { today: true })).toBe("13時ごろから雨の見込み（このあと 合計 1.0mm、0.5mm 以上の雨は 1時間の見込み）");
  });
  it("このあとの 1 時間が欠けた：合計は「少なくとも」、分かっている時間の数を添える", () => {
    const hours = todayHours(Array(12).fill(0.2)).filter((r) => r.n !== 20);
    expect(rainText(hours, { today: true })).toBe("このあと 少なくとも 2.2mm の予報（分かっている 11時間は、どの1時間も0.5mmに届かない）");
  });
  it("今降っている：観測に続けて、合計と強さ", () => {
    expect(rainText(todayHours(Array(12).fill(0.2)), { today: true, nowRain: 1 })).toBe("雨を観測（12:10時点）。このあと 2.4mm の予報（どの1時間も0.5mmに届かない）");
  });
});

describe("時間が欠けた日：日の量と分かる範囲（J6）", () => {
  it("1 時の分が欠け、残り 23 時間が各 0.2mm、日の量 4.8mm", () => {
    expect(rainText(each(0.2).slice(1), { today: false, day: 4.8 })).toBe("雨 4.8mmの見込み（分かっている 23時間は、どの1時間も0.5mmに届かない）");
  });
  it("日の量が 0.5mm ちょうど：量で言う（境目ちょうど、12/13 再審査 N15）", () => {
    expect(rainText(each(0), { today: false, day: 0.5 })).toBe("雨 0.5mmの見込み（どの1時間も0.5mmに届かない）");
  });
  it("24 時間そろう：今のまま（#980）", () => {
    expect(rainText(each(0.2), { today: false, day: 4.8 })).toBe("雨 4.8mmの見込み（どの1時間も0.5mmに届かない）");
  });
  it("日の量が 0.5mm に届かず時間が欠けた：分かっている範囲だけを言う（今までどおり）", () => {
    expect(rainText(each(0).slice(1), { today: false, day: 0.2 })).toBe("23時間分だけ分かっています（その中では雨なし）");
  });
});
