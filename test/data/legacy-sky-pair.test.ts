// 前の版（#751 の前）に保存された、違う予報の文と番号の組（例：文「雨」・WMO の番号 3＝曇り）を、組として出さない（12/4 潜在バグ監査 B）。
// 前の版は、文（forecastWeather）を最初の予報のまま残し、番号（weatherCode）だけ新しい予報で新しくしていたので、番号の方が新しい。
// 番号が決まった変換（WMO）で文になるなら、番号に合わせて文を直す。番号が表に無ければ番号を外す（文だけ）。送った肌感の記録は変えない。
import { describe, expect, it } from "vitest";
import { fillFrom } from "../../src/data/authority";
import { snapshotOf } from "../../src/beta/reports";
import { DEFAULT_FEEL } from "../../shared/feel";
import type { WeatherRow } from "../../shared/types";

const row = (over: Partial<WeatherRow> = {}): WeatherRow => ({ date: "2026-11-10", n: 9, type: "actual", provider: "AMeDAS", raw: {}, quality: {}, temp: 12, from: "amedas", ...over });
const legacy = (code: number) => row({ weather: "晴れ", forecastWeather: "雨", weatherCode: code, origin: { forecastWeather: "forecast", weatherCode: "forecast" } });

describe("古いデータの食い違った文と番号（監査 B）", () => {
  it("観測だけの更新で合わせても、食い違った組は残さない：番号（新しい方）に合わせて文を直す", () => {
    const out = fillFrom(legacy(3), "amedas", row({ temp: 13 }), "amedas", new Set(["amedas"]));
    expect([out.weather, out.forecastWeather, out.weatherCode]).toEqual(["晴れ", "曇り", 3]);
  });

  it("番号が WMO の表に無ければ、番号を外して文だけ", () => {
    const out = fillFrom(legacy(1000), "amedas", row({ temp: 13 }), "amedas", new Set(["amedas"]));
    expect(out.forecastWeather).toBe("雨");
    expect(out.weatherCode ?? null).toBeNull();
  });

  it("新しい肌感の記録にも、食い違った組を入れない", () => {
    const s = snapshotOf([legacy(3)], 9, DEFAULT_FEEL)!;
    expect([s.forecastSky, s.forecastSkyCode]).toEqual(["曇り", 3]);
  });
});
