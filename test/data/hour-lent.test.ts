// 1日の画面の時間ごとのグラフ：観測の時間で、日射を予報から借りた値（origin.solar が予報）は、測った値として描かない。
// 予報の時間と同じ網かけ（予報の値の印）を敷き、上端は「補完」。読み取りの欄は値に「＊」と「＊日射は予報の値で補った値」（12/4 潜在バグ監査 B）。
import { describe, expect, it } from "vitest";
import { DEFAULT_FEEL } from "../../shared/feel";
import type { WeatherRow } from "../../shared/types";
import { detailMetric, hatchRuns, hourHatch, hourSeries, lentMark, lentNote } from "../../src/dayDetail";

const row = (n: number, over: Partial<WeatherRow> = {}): WeatherRow => ({ date: "2026-11-09", n, type: "actual", provider: "JMA-amedas", raw: {}, quality: {}, temp: 10, ...over });

// 10時：測った日射、11・12時：予報から借りた日射（0 も）、13時：予報の時間。
const rows = [
  row(10, { radiation: 1.2 }),
  row(11, { solar: 500, origin: { solar: "forecast" } }),
  row(12, { solar: 0, origin: { solar: "forecast" } }),
  row(13, { type: "forecast", provider: "Open-Meteo", solar: 400 }),
];

describe("借りた日射の印（hourSeries の lent）", () => {
  it("借りた日射の時間だけ lent、測った時間・予報の時間には付けない", () => {
    const s = hourSeries(rows, "radiation", DEFAULT_FEEL, "47893");
    expect(s[9]).toEqual({ hour: 10, v: 1.2, forecast: false });
    expect(s[10]).toMatchObject({ hour: 11, v: 1.8, forecast: false, lent: true });
    expect(s[11]).toMatchObject({ hour: 12, v: 0, forecast: false, lent: true });
    expect(s[12].lent).toBeUndefined();
    expect(s[12].forecast).toBe(true);
  });

  it("同じ時間の気温は観測のまま（日射だけに印）", () => {
    const t = hourSeries(rows, "temp", DEFAULT_FEEL, "47893");
    expect(t[10]).toEqual({ hour: 11, v: 10, forecast: false });
    expect(hourHatch(t, null, 11)).toBeNull();
  });
});

describe("グラフの網かけ（hourHatch・hatchRuns）", () => {
  const s = hourSeries(rows, "radiation", DEFAULT_FEEL, "47893");

  it("測った時間は無し、借りた時間は補完、予報の時間は予報", () => {
    expect([10, 11, 12, 13].map((h) => hourHatch(s, null, h))).toEqual([null, "lent", "lent", "forecast"]);
  });

  it("比べる日のどちらかで借りていれば、その時間に網かけ（予報の時間と同じ決め方）", () => {
    const measured = hourSeries([row(11, { radiation: 1.0 })], "radiation", DEFAULT_FEEL, "47893");
    expect(hourHatch(measured, s, 11)).toBe("lent");
    expect(hourHatch(measured, null, 11)).toBeNull();
  });

  it("予報の時間は借りた時間より先（予報の網かけの名前は「予報」）", () => {
    const fc = hourSeries([row(11, { type: "forecast", solar: 300 })], "radiation", DEFAULT_FEEL, "47893");
    expect(hourHatch(s, fc, 11)).toBe("forecast");
  });

  it("名前は続く網かけの最初の時間だけ：補完（11時）・予報（13時）", () => {
    expect(hatchRuns(s, null)).toEqual([
      { hour: 11, kind: "lent", first: true },
      { hour: 12, kind: "lent", first: false },
      { hour: 13, kind: "forecast", first: true },
    ]);
  });
});

describe("読み取りの欄（lentMark・lentNote）", () => {
  const s = hourSeries(rows, "radiation", DEFAULT_FEEL, "47893");

  it("借りた値に「＊」、測った値と予報の値には付けない", () => {
    expect([10, 11, 13].map((h) => lentMark(s[h - 1]))).toEqual(["", "＊", ""]);
    expect(lentMark(undefined)).toBe("");
  });

  it("注記は BandMap・根拠のシートと同じ言い方", () => {
    expect(lentNote(detailMetric("radiation"))).toBe("＊日射は予報の値で補った値");
  });
});
