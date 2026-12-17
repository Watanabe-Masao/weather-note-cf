// 予報の日の札の最高と、グラフの線の最高（表示の矛盾の審査 V02、12/18 渡辺さん「読み取りの欄に両方を並べる」）。
// 札は気象庁の予報の最高（日の中の最高）、線は Open-Meteo の毎正時。別の量なので差は言わず、並べるだけ。期待は手で書いた。
import { describe, expect, it } from "vitest";
import { dayMaxPair } from "../../src/hourCompareRead";
import type { WeatherRow } from "../../shared/types";

const row = (over: Partial<WeatherRow> & { origin?: Record<string, string> }) => ({ date: "2026-12-20", n: 20, type: "forecast", max: 14, raw: {}, quality: {}, origin: { max: "jma-forecast" }, ...over }) as unknown as WeatherRow;
const pts = (n: number, peak = 13.4) => Array.from({ length: n }, (_, i) => ({ date: "2026-12-20", n: i + 1, type: "forecast", temp: i === 13 ? peak : 8, raw: {}, quality: {} }) as unknown as WeatherRow);

describe("札の最高と線の最高（V02）", () => {
  it("札が気象庁の予報で、線の 24 時間がそろう：両方の値", () => {
    expect(dayMaxPair(row({}), pts(24))).toEqual({ tag: 14, line: 13.4 });
  });
  it("線が欠ける（23 時間）・札が Open-Meteo・観測に替えた・過ぎた日：並べない", () => {
    expect([
      dayMaxPair(row({}), pts(23)),
      dayMaxPair(row({ origin: {} }), pts(24)),
      dayMaxPair(row({ origin: { max: "observed" } }), pts(24)),
      dayMaxPair(row({ type: "actual" } as never), pts(24)),
      dayMaxPair(null, pts(24)),
    ]).toEqual([null, null, null, null, null]);
  });
});
