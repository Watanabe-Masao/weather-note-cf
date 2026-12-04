// 予報の天気の文と番号は1つのまとまり（DS-01、R5-15・R7-11、12/4 決定。段階3C の1本目）。
// 観測の行に予報から貸す天気は、文（観測の天気が無ければ weather、あれば forecastWeather）と番号（weatherCode）を
// 同じ予報の組として、新しい・使ってよい予報で一緒に新しくする。違う予報の文と番号を混ぜない。観測の天気は上書きしない。
import { describe, expect, it } from "vitest";
import { decideHours, fillFrom, type Origin } from "../../src/data/authority";
import type { HourRecord } from "../../src/data/db";
import type { WeatherRow } from "../../shared/types";

const row = (over: Partial<WeatherRow> = {}): WeatherRow => ({ date: "2026-11-10", n: 9, type: "actual", provider: "AMeDAS", raw: {}, quality: {}, temp: 12, ...over });
const fc = (over: Partial<WeatherRow> = {}): WeatherRow => row({ type: "forecast", provider: "OM", ...over });
const NEWER = new Set<Origin>(["forecast"]);
const origin = (r: WeatherRow) => (r.origin ?? {}) as Record<string, string>;

/** 観測の天気がある時間に、前の予報（雨・61）を横に持っている行。 */
const observedWithRain = () => row({ weather: "晴れ", forecastWeather: "雨", weatherCode: 61, origin: { forecastWeather: "forecast", weatherCode: "forecast" } });
/** 観測の天気が無い時間に、前の予報（雨・61）を借りている行。 */
const lentRain = () => row({ weather: "雨", weatherCode: 61, origin: { weather: "forecast", weatherCode: "forecast" } });

describe("予報の天気の文と番号は1つのまとまり（R7-11）", () => {
  it("観測の天気がある時間：新しい予報で、横に残す予報の文と番号を一緒に新しくする（R5-15：文だけ最初の予報のままだった）", () => {
    const out = fillFrom(observedWithRain(), "amedas", fc({ weather: "曇り", weatherCode: 3 }), "forecast", NEWER);
    expect(out.weather).toBe("晴れ");
    expect(out.forecastWeather).toBe("曇り");
    expect(out.weatherCode).toBe(3);
    expect(origin(out)).toMatchObject({ forecastWeather: "forecast", weatherCode: "forecast" });
  });

  it("観測の天気が無い時間：借りた文と番号を一緒に新しくする", () => {
    const out = fillFrom(lentRain(), "amedas", fc({ weather: "曇り", weatherCode: 3 }), "forecast", NEWER);
    expect([out.weather, out.weatherCode]).toEqual(["曇り", 3]);
  });

  it("古い予報があとから届いても、新しい予報の組のまま（文も番号も）", () => {
    const old = fc({ weather: "曇り", weatherCode: 3 });
    expect(fillFrom(observedWithRain(), "amedas", old, "forecast")).toMatchObject({ forecastWeather: "雨", weatherCode: 61 });
    expect(fillFrom(lentRain(), "amedas", old, "forecast")).toMatchObject({ weather: "雨", weatherCode: 61 });
  });

  it("新しい予報に番号だけ：決まった変換（WMO）で文が決まれば、一緒に新しくする", () => {
    const out = fillFrom(observedWithRain(), "amedas", fc({ weatherCode: 3 }), "forecast", NEWER);
    expect([out.forecastWeather, out.weatherCode]).toEqual(["曇り", 3]);
    // 変換の表に無い番号は、文を決められないので、前の組のまま。
    const unknown = fillFrom(observedWithRain(), "amedas", fc({ weatherCode: 1000 }), "forecast", NEWER);
    expect([unknown.forecastWeather, unknown.weatherCode]).toEqual(["雨", 61]);
  });

  it("新しい予報に文だけ：番号は決められないので、前の番号を残さない（片方が分からない状態）", () => {
    const out = fillFrom(observedWithRain(), "amedas", fc({ weather: "曇り" }), "forecast", NEWER);
    expect(out.forecastWeather).toBe("曇り");
    expect(out.weatherCode ?? null).toBeNull();
    expect(origin(out).weatherCode).toBeUndefined();
  });

  it("文と番号が食い違う組は採らない（前の組のまま）", () => {
    const out = fillFrom(observedWithRain(), "amedas", fc({ weather: "晴れ時々曇り", weatherCode: 61 }), "forecast", NEWER);
    expect([out.forecastWeather, out.weatherCode]).toEqual(["雨", 61]);
  });

  it("前の予報の組の片方しか無いとき、新しくない予報で残りを埋めない（違う予報を混ぜない）", () => {
    const half = row({ weather: "晴れ", forecastWeather: "雨", origin: { forecastWeather: "forecast" } });
    const out = fillFrom(half, "amedas", fc({ weather: "曇り", weatherCode: 3 }), "forecast");
    expect(out.forecastWeather).toBe("雨");
    expect(out.weatherCode ?? null).toBeNull();
  });

  it("観測の天気は上書きしない（観測の天気がある時間に、まだ予報の組が無ければ横に置く）", () => {
    const out = fillFrom(row({ weather: "晴れ" }), "amedas", fc({ weather: "曇り", weatherCode: 3 }), "forecast");
    expect(out).toMatchObject({ weather: "晴れ", forecastWeather: "曇り", weatherCode: 3 });
  });

  it("借りた天気の上に観測の天気が来たら、予報の組は横（forecastWeather）に移して残す", () => {
    const out = fillFrom(lentRain(), "amedas", row({ weather: "晴れ" }), "amedas");
    expect(out.weather).toBe("晴れ");
    expect(origin(out).weather).toBeUndefined();
    expect([out.forecastWeather, out.weatherCode]).toEqual(["雨", 61]);
    expect(origin(out)).toMatchObject({ forecastWeather: "forecast", weatherCode: "forecast" });
  });

  it("観測の天気の行が新しい写しとして来ても、持っている行の予報の組（借りた天気）を文ごと残す", () => {
    const out = fillFrom(row({ weather: "晴れ" }), "amedas", lentRain(), "amedas");
    expect(out.weather).toBe("晴れ");
    expect([out.forecastWeather, out.weatherCode]).toEqual(["雨", 61]);
  });

  it("観測の天気がまだ出ていない（未公表）時間は、予報の組を横に置く（番号だけを貸さない）", () => {
    const pending = row({ weather: null, unpublished: ["weather"] });
    const out = fillFrom(pending, "amedas", fc({ weather: "曇り", weatherCode: 3 }), "forecast");
    expect(out.weather).toBeNull();
    expect([out.forecastWeather, out.weatherCode]).toEqual(["曇り", 3]);
  });

  it("時間の記録で、新しい予報の取得のあとも、観測の時間の文と番号は同じ予報のもの", () => {
    const rec = (rows: WeatherRow[], t: number, source: HourRecord["source"]): HourRecord => ({ key: "47893/2026-11-10", station: "47893", date: "2026-11-10", rows, kind: "variable", source, savedAt: t, fetchedAt: t });
    let h = decideHours(undefined, rec([row({ weather: "晴れ", from: "amedas" })], 100, "current"));
    h = decideHours(h, rec([fc({ weather: "雨", weatherCode: 61 })], 200, "forecast"));
    h = decideHours(h, rec([fc({ weather: "曇り", weatherCode: 3 })], 300, "forecast"));
    const r = h.rows.find((x) => x.n === 9)!;
    expect([r.weather, r.forecastWeather, r.weatherCode]).toEqual(["晴れ", "曇り", 3]);
  });
});
