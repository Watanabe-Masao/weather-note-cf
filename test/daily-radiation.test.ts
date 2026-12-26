// 日の日射量（src/chartMetrics.ts の dailyRadiation。グラフと比較の欄）：実績の日は、24 時間の観測の日射だけで合計する。
// 予報から借りた日射・予報の時間・欠測・未公表が1時間でも入れば出さない（DS-01、計画 3.7「観測の統計」。12/4 渡辺さんが案1を決定）。
import { describe, expect, it } from "vitest";
import { dailyRadiation, tableSeries } from "../src/chartMetrics";
import { metricById, middayRadiation, middayRadiationOf } from "../src/metrics";
import { fillFrom } from "../src/data/authority";
import { radiationNightHour, radiationObsWindow, stationLatLon } from "../shared/sunTimes";
import type { WeatherRow } from "../shared/types";

const D = "2026-11-10";
/**
 * 気象庁の1時間ごとの表の行（高知、11月）：日の出から日の入りの時間（7〜18時）は測った日射（9〜15時は 1.0、端は 0.0）、
 * 夜（日が地平線の下）は空欄。気象庁の表は、日の出・日の入りの時間を「0.0」、夜を空欄で書く。
 */
const jmaHour = (n: number, over: Partial<WeatherRow> = {}): WeatherRow => {
  const lit = n >= 7 && n <= 18;
  const v = n >= 9 && n <= 15 ? 1.0 : 0.0;
  return { date: D, n, type: "actual", provider: "JMA", raw: { radiation: lit ? v.toFixed(1) : "" }, quality: {}, unpublished: [], columns: ["temp", "radiation"], temp: 15, radiation: lit ? v : null, ...over };
};
const day = (rows: (n: number) => WeatherRow) => Array.from({ length: 24 }, (_, i) => rows(i + 1));
const actualDay = { date: D, type: "actual", provider: "JMA", raw: {}, quality: {} } as unknown as WeatherRow;

describe("日の日射量：実績の日は観測だけで", () => {
  it("24 時間の観測がそろえば合計を出す（夜の空欄は日射が無い）", () => {
    expect(dailyRadiation(actualDay, day((n) => jmaHour(n)), null, "47893")).toBe(7);
  });

  it("予報から借りた日射が1時間でもあれば出さない（借りた値が 0 でも）", () => {
    expect(dailyRadiation(actualDay, day((n) => (n === 12 ? jmaHour(n, { radiation: null, raw: { radiation: "" }, solar: 300, origin: { solar: "forecast" } }) : jmaHour(n))))).toBeNull();
    expect(dailyRadiation(actualDay, day((n) => (n === 2 ? jmaHour(n, { solar: 0, origin: { solar: "forecast" } }) : jmaHour(n))))).toBeNull();
  });

  it("まだ来ていない時間の予報の行が混ざれば出さない", () => {
    expect(dailyRadiation(actualDay, day((n) => (n >= 20 ? { date: D, n, type: "forecast", provider: "OM", raw: {}, quality: {}, solar: 0 } : jmaHour(n))))).toBeNull();
  });

  it("欠測（×・///）・未公表・日射の項目が無い時間があれば出さない（0 に置き換えない）", () => {
    expect(dailyRadiation(actualDay, day((n) => (n === 12 ? jmaHour(n, { radiation: null, raw: { radiation: "×" } }) : jmaHour(n))))).toBeNull();
    expect(dailyRadiation(actualDay, day((n) => (n === 12 ? jmaHour(n, { radiation: null, raw: { radiation: "///" } }) : jmaHour(n))))).toBeNull();
    expect(dailyRadiation(actualDay, day((n) => (n === 12 ? jmaHour(n, { radiation: null, raw: { radiation: "" }, unpublished: ["radiation"] }) : jmaHour(n))))).toBeNull();
    // 速報の行（日射を測っていない）
    expect(dailyRadiation(actualDay, day((n) => (n === 12 ? { date: D, n, type: "actual", provider: "AMeDAS", raw: {}, quality: {}, temp: 15 } : jmaHour(n))))).toBeNull();
  });

  it("昼の空欄は欠測として扱う：測ったのが1時間だけなら、その値を1日分として出さない（12/4 12:03 の指摘）", () => {
    // 日射を測ったのが 12 時だけ、ほかは空欄（夜の空欄と同じ形）。前は空欄を 0 と数え、1.8 が1日分として出ていた。
    const one = day((n) => (n === 12 ? jmaHour(n, { radiation: 1.8, raw: { radiation: "1.8" } }) : jmaHour(n, { radiation: null, raw: { radiation: "" } })));
    expect(dailyRadiation(actualDay, one, null, "47893")).toBeNull();
  });

  it("夜の空欄だけが 0：日の出前・日の入り後の空欄は数えて、合計を出す", () => {
    expect(dailyRadiation(actualDay, day((n) => jmaHour(n)), null, "47893")).toBe(7);
  });

  it("日が地平線より上にある時間の空欄は夜にしない：18 時の行（17〜18 時。17 時の日の高度は約 +0.45 度）が空欄なら出さない（12/4 12:14 の反例）", () => {
    const hours = day((n) => (n === 18 ? jmaHour(n, { radiation: null, raw: { radiation: "" } }) : jmaHour(n)));
    expect(dailyRadiation(actualDay, hours, null, "47893")).toBeNull();
  });

  it("24 行あっても 24 時刻がそろわなければ出さない：重複・別の日の行（12/4 12:21 監査 A1）", () => {
    // 3 時の行を 12 時の重複に置き換える（23 時刻）。前は 8.00 を返した。
    expect(dailyRadiation(actualDay, day((n) => (n === 3 ? jmaHour(12) : jmaHour(n))), null, "47893")).toBeNull();
    expect(dailyRadiation(actualDay, day((n) => (n === 3 ? jmaHour(3, { date: "2026-11-09" }) : jmaHour(n))), null, "47893")).toBeNull();
  });

  it("資料不足（]）の時間があれば出さない。準正常（)）は数える（DS-10：資料不足は統計に入れない）", () => {
    const ins = day((n) => (n === 12 ? jmaHour(n, { raw: { radiation: "0.6]" }, quality: { radiation: "insufficient" }, radiation: 0.6 }) : jmaHour(n)));
    expect(dailyRadiation(actualDay, ins, null, "47893")).toBeNull();
    const part = day((n) => (n === 12 ? jmaHour(n, { raw: { radiation: "1.0)" }, quality: { radiation: "partial" } }) : jmaHour(n)));
    expect(dailyRadiation(actualDay, part, null, "47893")).toBe(7);
  });

  it("24 時間そろわなければ出さない", () => {
    expect(dailyRadiation(actualDay, day((n) => jmaHour(n)).slice(0, 23))).toBeNull();
  });

  it("予報の日は、予報としての日射量を出す（今までどおり）", () => {
    const fcDay = { date: D, type: "forecast", provider: "OM", raw: {}, quality: {}, radiation: 9.5 } as unknown as WeatherRow;
    expect(dailyRadiation(fcDay, null)).toBe(9.5);
  });
});

describe("夜の空欄に予報の日射を貸さない（12/6 22:03：暫定の日の日の日射量が出なかった）", () => {
  const fc = (n: number): WeatherRow => ({ date: D, n, type: "forecast", provider: "OM", raw: {}, quality: {}, solar: 0 }) as WeatherRow;

  it("気象庁の表の夜の空欄（日射の項目があり、日が無い）は測った行：予報の日射を借りない", () => {
    const night = fillFrom(jmaHour(2), "jma", fc(2), "forecast");
    expect(night.solar).toBeUndefined();
    expect((night.origin as Record<string, string> | undefined)?.solar).toBeUndefined();
  });

  it("予報の行と合わせても、24 時間の観測がそろえば日の日射量を出す", () => {
    const rows = day((n) => fillFrom(jmaHour(n), "jma", fc(n), "forecast"));
    expect(dailyRadiation(actualDay, rows, null, "47893")).toBe(7);
  });

  it("日射の列が無い表（日射を測っていない地点）・列があったか分からない古い行は、測っているとは言わず、これまでどおり借りる", () => {
    const noCol = fillFrom(jmaHour(12, { radiation: null, raw: { radiation: "" }, columns: ["temp"] }), "jma", { ...fc(12), solar: 300 }, "forecast");
    expect(noCol.solar).toBe(300);
    const old = fillFrom(jmaHour(2, { columns: undefined }), "jma", fc(2), "forecast");
    expect(old.solar).toBe(0);
  });

  it("速報（アメダス）の行は日射の項目を持たないので、これまでどおり予報の日射を借りる（日の日射量は出さない）", () => {
    const am = (n: number): WeatherRow => ({ date: D, n, type: "actual", provider: "AMeDAS", raw: { temp: "15" }, quality: {}, temp: 15 }) as WeatherRow;
    const lent = fillFrom(am(12), "amedas", { ...fc(12), solar: 300 }, "forecast");
    expect(lent.solar).toBe(300);
    expect(dailyRadiation(actualDay, day((n) => fillFrom(am(n), "amedas", fc(n), "forecast")))).toBeNull();
  });
});

describe("観測時間の境目と、日射の列の無い行（12/6 渡辺さん、気象観測統計指針：日の出の 30 分前〜日の入りの 30 分後）", () => {
  const K = "47893";
  /** 高知 date の1日。観測時間に重なる時間は測った値（既定 0.00、日中 1.00）、重ならない時間は空欄。over で時刻ごとに差し替える。 */
  const kochiDay = (date: string, over: Record<number, Partial<WeatherRow>> = {}) => {
    const at = stationLatLon(K)!;
    const w = radiationObsWindow(date, at);
    return Array.from({ length: 24 }, (_, i) => {
      const n = i + 1;
      const inObs = (n - 1) * 60 < w.to && n * 60 > w.from;
      const v = n >= 9 && n <= 15 ? 1 : 0;
      return { date, n, type: "actual", provider: "JMA", raw: { radiation: inObs ? v.toFixed(2) : "" }, quality: {}, unpublished: [], columns: ["temp", "radiation"], temp: 15, radiation: inObs ? v : null, ...over[n] } as WeatherRow;
    });
  };
  const dayRow = (date: string) => ({ date, type: "actual", provider: "JMA", raw: {}, quality: {} }) as unknown as WeatherRow;

  it("高知 12/4・12/5 の 18 時（17〜18 時）は観測時間（17:27 ごろまで）と重なる。19 時は重ならない", () => {
    const at = stationLatLon(K)!;
    for (const d of ["2026-12-04", "2026-12-05"]) {
      const w = radiationObsWindow(d, at);
      expect(w.to / 60, d).toBeGreaterThan(17.4);
      expect(w.to / 60, d).toBeLessThan(17.5);
      expect(radiationNightHour(d, 18, at), d).toBe(false);
      expect(radiationNightHour(d, 19, at), d).toBe(true);
    }
  });

  it("観測時間に重なる 18 時の空欄は分からない（日の合計を出さない）。測った 0.0 なら 0 として合計する", () => {
    const d = "2026-12-04";
    expect(dailyRadiation(dayRow(d), kochiDay(d), null, K)).toBe(7);
    expect(dailyRadiation(dayRow(d), kochiDay(d, { 18: { radiation: null, raw: { radiation: "" } } }), null, K)).toBeNull();
    expect(dailyRadiation(dayRow(d), kochiDay(d, { 18: { radiation: 0, raw: { radiation: "0.00" } } }), null, K)).toBe(7);
  });

  it("日射の列そのものが無い行は、予報も無ければ観測の日の合計を出さない（夜の空欄と同じ 0 にしない）", () => {
    const d = "2026-12-04";
    expect(dailyRadiation(dayRow(d), kochiDay(d, { 2: { columns: ["temp"] } }), null, K)).toBeNull();
    // 列のある夜の空欄なら 0（これまでどおり）
    expect(dailyRadiation(dayRow(d), kochiDay(d, { 2: { columns: ["temp", "radiation"] } }), null, K)).toBe(7);
  });
});

describe("平均日射（10〜14時）の表の値（radiation.midday@1 を通す）", () => {
  it("11〜14 時の4つの観測の平均（W/㎡）。窓の外の欠けは関係しない", () => {
    // jmaHour：9〜15 時は 1.0 MJ/㎡ → 1e6/3600 W/㎡
    expect(middayRadiation(actualDay, day((n) => jmaHour(n)))).toBeCloseTo(1e6 / 3600, 9);
    expect(middayRadiation(actualDay, day((n) => (n === 18 ? jmaHour(n, { radiation: null, raw: { radiation: "×" } }) : jmaHour(n))))).toBeCloseTo(1e6 / 3600, 9);
  });

  it("窓の中に予報から借りた・予報の時間・欠測・同じ時刻の重なりがあれば出さない", () => {
    expect(middayRadiation(actualDay, day((n) => (n === 12 ? jmaHour(n, { origin: { radiation: "forecast" } }) : jmaHour(n))))).toBeNull();
    expect(middayRadiation(actualDay, day((n) => (n === 13 ? ({ date: D, n, type: "forecast", provider: "OM", raw: {}, quality: {}, solar: 300 } as WeatherRow) : jmaHour(n))))).toBeNull();
    expect(middayRadiation(actualDay, day((n) => (n === 11 ? jmaHour(n, { radiation: null, raw: { radiation: "///" } }) : jmaHour(n))))).toBeNull();
    expect(middayRadiation(actualDay, [...day((n) => jmaHour(n)), jmaHour(12)])).toBeNull();
  });

  const omHour = (n: number, solar: number | null, over: Partial<WeatherRow> = {}) => ({ date: D, n, type: "forecast", provider: "Open-Meteo", raw: {}, quality: {}, solar, ...over }) as WeatherRow;
  const fcDay = { ...actualDay, type: "forecast" } as WeatherRow;

  it("予報の日：Open-Meteo の日射（前1時間の平均 W/m²）を、取得の契約の換算で MJ/㎡ にして同じ演算に通す（12/6 渡辺さん）", () => {
    expect(middayRadiationOf(fcDay, day((n) => omHour(n, n >= 11 && n <= 14 ? 300 : 0)))).toEqual({ mean: expect.closeTo(300, 9), origin: "fc" });
    // 窓の外の値は関係しない。窓の4時間の平均
    expect(middayRadiation(fcDay, day((n) => omHour(n, ({ 11: 100, 12: 200, 13: 300, 14: 400 } as Record<number, number>)[n] ?? 999)))).toBeCloseTo(250, 9);
    // 予報の欠けは 0 で埋めない（審査 ⑤）
    expect(middayRadiation(fcDay, day((n) => omHour(n, n === 12 ? null : 300)))).toBeNull();
    // 予報の表は点線の印のまま（観測ではない）
    const s = tableSeries(metricById("radiation")).find((x) => x.key === "radiationMidday")!;
    expect(s.observedValue?.(fcDay, day((n) => omHour(n, 300)))).toBe(false);
  });

  it("MJ/㎡ の観測と W/m² の予報で、同じ量なら同じ結果（設計審査の反例）", () => {
    const mj = 1.08; // = 300 W/m² × 3600 s ÷ 10⁶
    const obs = middayRadiation(actualDay, day((n) => jmaHour(n, n >= 11 && n <= 14 ? { radiation: mj, raw: { radiation: String(mj) } } : {})));
    const fc = middayRadiation(fcDay, day((n) => omHour(n, 300)));
    expect(obs).toBeCloseTo(300, 9);
    expect(fc).toBeCloseTo(obs!, 9);
  });

  it("観測と予報を1つの系列に混ぜない：今日の朝のように窓の一部が観測・残りが予報なら出さない", () => {
    expect(middayRadiation(fcDay, day((n) => (n <= 12 ? jmaHour(n) : omHour(n, 300))))).toBeNull();
  });

  it("今日（日の行は府県天気予報）でも、10〜14時が気象庁の観測でそろえば出す。表では観測の値として点線の印を付けない（12/6 渡辺さん）", () => {
    const today = { ...actualDay, type: "forecast", jmaSources: { max: { kind: "VPFD51" } } } as unknown as WeatherRow;
    const hours = day((n) => (n > 15 ? ({ date: D, n, type: "forecast", provider: "OM", raw: {}, quality: {}, solar: 0 } as WeatherRow) : jmaHour(n)));
    expect(middayRadiation(today, hours)).toBeCloseTo(1e6 / 3600, 9);
    const s = tableSeries(metricById("radiation")).find((x) => x.key === "radiationMidday")!;
    expect(s.observedValue?.(today, hours)).toBe(true);
    // 13時がまだ（予報の行）なら出さない
    expect(middayRadiation(today, day((n) => (n >= 13 ? ({ date: D, n, type: "forecast", provider: "OM", raw: {}, quality: {}, solar: 300 } as WeatherRow) : jmaHour(n))))).toBeNull();
  });
});
