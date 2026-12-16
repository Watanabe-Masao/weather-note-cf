// 過去と未来を分ける（12/16 外部の点検「24時間予報の境界」の B03・B04・B06・B12、段3 中の決まり①）。
// 「このあと」は時計で決め、最後の観測を時計の代わりにしない。過ぎた時間の予報は「このあと」にも、過ぎた日の雨にも数えない。
// 時間ごとの線は、逆に走らず、欠けた時刻を飛び越えない。入力は点検と同じ合成の形（実際の高知の予報ではない）。答えは手で書いた。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { summaryLines } from "../../src/daySummaryLines";
import { restWord, splitToday, withDay } from "../../src/todaySplit";
import { glanceLines, linePath, type LinePt } from "../../src/ui/glanceLine";

const D = "2026-12-16";
const row = (n: number, type: "actual" | "forecast", temp: number | null, rain = 0): WeatherRow =>
  ({ date: D, n, type, temp, rain, quality: {}, raw: {}, provider: type === "forecast" ? "Open-Meteo" : "JMA" }) as WeatherRow;
const ar = (n: number, f: (i: number) => WeatherRow) => Array.from({ length: n }, (_, i) => f(i + 1));
const rest = (rows: WeatherRow[], hourNow: number) => {
  const s = splitToday(rows, hourNow)!;
  return { hours: s.fc.hours, word: restWord(withDay(s, { max: null, min: null }), "rainwind") };
};
const rainLineOf = (rows: WeatherRow[], o: { today?: boolean; past?: boolean; hourNow?: number }) =>
  summaryLines({ row: row(24, "actual", 10), hours: rows, feelWord: null, nextMin: null, sun: { rise: "6:45", set: "16:59" }, daytime: { from: 8 * 60 + 36, to: 17 * 60 + 25 }, past: false, ...o } as never).find((l) => l.label === "雨")!.text;

describe("過去と未来を分ける", () => {
  it("B03：18 時台で観測は 16 時まで。過ぎた 16〜17 時の予報の雨 2mm を「このあと」に入れない（まとめの行と同じく雨の見込みは言わない）", () => {
    const rows = ar(24, (i) => (i <= 16 ? row(i, "actual", 10) : row(i, "forecast", 10, i === 17 ? 2 : 0)));
    expect(rest(rows, 18).word).toBe("");
    expect(rest(rows, 18).hours).toEqual([19, 20, 21, 22, 23, 24]);
    expect(rainLineOf(rows, { today: true, hourNow: 18 })).toBe("24時までに雨の見込みはなし");
  });
  it("B04：観測の抜けた 12 時に残った予報の雨 3mm を「このあと」に入れない", () => {
    const rows = ar(24, (i) => (i === 12 ? row(12, "forecast", 30, 3) : i <= 18 ? row(i, "actual", 10) : row(i, "forecast", 10)));
    expect(rest(rows, 18).word).toBe("");
    expect(rest(rows, 18).hours).toEqual([19, 20, 21, 22, 23, 24]);
  });
  it("時計を渡さないときは前の形（観測の最後の次から）", () => {
    const rows = ar(24, (i) => (i <= 16 ? row(i, "actual", 10) : row(i, "forecast", 10, i === 17 ? 2 : 0)));
    expect(splitToday(rows)!.fc.hours[0]).toBe(17);
  });
  it("B06：24 時の観測が届く前に残った予報の雨 3mm を、過ぎた日の雨に数えない（観測の 23 時間分で言う）", () => {
    const rows = [...ar(23, (i) => row(i, "actual", 10, 0)), row(24, "forecast", 11, 3)];
    expect(rainLineOf(rows, { past: true })).toBe("23時間分だけ分かっています（その中では雨なし）");
  });
});

describe("ひと目の時間ごとの線", () => {
  const p = (n: number, fc: boolean): LinePt => ({ n, v: 10, fc });
  it("B04：これからの線は観測の最後より後の予報だけ（18→12→19 と逆に走らない）", () => {
    const pts = [...ar(18, (i) => (i === 12 ? row(12, "forecast", 30) : row(i, "actual", 10))), ...ar(6, (i) => row(18 + i, "forecast", 10))].map((r) => p(r.n, r.type === "forecast"));
    expect(glanceLines(pts).fcLine.map((q) => q.n)).toEqual([18, 19, 20, 21, 22, 23, 24]);
  });
  it("B12：17 時の気温が欠けたら、16 時と 18 時を線でつながない（M で始め直す）", () => {
    const { fcLine } = glanceLines([p(16, false), p(18, true)]);
    expect(linePath(fcLine, (n) => n, () => 0)).toBe("M16,0M18,0");
  });
  it("隣の時刻どうしはつなぐ", () => {
    expect(linePath([p(18, false), p(19, true), p(20, true)], (n) => n, () => 0)).toBe("M18,0L19,0L20,0");
  });
});
