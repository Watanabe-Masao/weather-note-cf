// 暫定の気象庁の表の天気の × ・/// を予報で埋めない（外部レビュー第8回 R8-01、必須）。
// 天気は文字の欄なので、取り込み（worker/src/jma-tables.ts の TEXT_KEY）は × ・/// を { weather: null, raw.weather: 記号, 未公表の印なし }
// にする。前は記号を守る条件が確定の写し（jma-fixed）だけに効いていたので、暫定の写しでは予報の天気が観測の欄に入り、元の記号も
// 消えた（予報が先でも後でも）。期待：観測の欄は null・元の記号のまま、予報の文と番号の組は横（forecastWeather・weatherCode）に置く。
// 理由は × が欠測、/// が観測値なし（#773）。取り込みから合わせるまでを通して、届く順の両方で確かめる。
import { describe, expect, it } from "vitest";
import { decideHours } from "../../src/data/authority";
import type { HourRecord } from "../../src/data/db";
import { wxMissing } from "../../src/ui/wxMissing";
import type { WeatherRow } from "../../shared/types";
import { parseTable } from "../../worker/src/jma-tables";

const DATE = "2026-11-10";
const head = ["時", "気圧(hPa) 現地", "気圧(hPa) 海面", "降水量(mm)", "気温(℃)", "露点温度(℃)", "湿度(％)", "風向・風速(m/s) 風速", "風向・風速(m/s) 風向", "日照時間(h)", "全天日射量(MJ/㎡)", "天気", "視程(km)"];
/** 9時の天気の欄に mark を書いた、時間別の表（暫定の写し）。 */
function jmaRow(mark: string): WeatherRow {
  const cells = ["9", "1010.0", "1015.0", "0.0", "12.0", "5.0", "60", "2.0", "北", "0.5", "1.20", mark, "20.0"];
  const html = `<table id="tablefix1"><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr><tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr></table>`;
  const [r] = parseTable(html, true);
  return { ...r, date: DATE, type: "actual", provider: "JMA" } as WeatherRow;
}
const forecast = (): WeatherRow => ({ date: DATE, n: 9, type: "forecast", provider: "OM", raw: {}, quality: {}, weather: "曇り", weatherCode: 3 });
const rec = (rows: WeatherRow[], t: number, source: HourRecord["source"]): HourRecord => ({ key: `47893/${DATE}`, station: "47893", date: DATE, rows, kind: "variable", source, savedAt: t, fetchedAt: t });

describe("暫定の気象庁の天気の × ・/// を予報で埋めない（R8-01）", () => {
  for (const [mark, why] of [["×", "absent"], ["///", "unobserved"]] as const) {
    it(`取り込みの形：${mark} は値なし・元の記号のまま・未公表の印なし`, () => {
      const r = jmaRow(mark);
      expect(r.weather).toBeNull();
      expect(r.raw.weather).toBe(mark);
      expect(r.unpublished ?? []).not.toContain("weather");
    });

    for (const order of ["観測 → 予報", "予報 → 観測"] as const) {
      it(`${mark}（${order}）：観測の欄は null と元の記号、予報の組は横、理由は ${why}`, () => {
        const steps: HourRecord[] = order === "観測 → 予報" ? [rec([jmaRow(mark)], 100, "jma"), rec([forecast()], 200, "forecast")] : [rec([forecast()], 100, "forecast"), rec([jmaRow(mark)], 200, "jma")];
        let h: HourRecord | undefined;
        for (const s of steps) h = decideHours(h, s);
        const r = h!.rows.find((x) => x.n === 9)!;
        const origin = (r.origin ?? {}) as Record<string, string>;
        expect(r.weather ?? null).toBeNull();
        expect(r.raw.weather).toBe(mark);
        expect(origin.weather).toBeUndefined();
        expect([r.forecastWeather, r.weatherCode]).toEqual(["曇り", 3]);
        expect(origin).toMatchObject({ forecastWeather: "forecast", weatherCode: "forecast" });
        expect(wxMissing([r], [9])).toBe(why);
        // 観測のほかの欄はそのまま
        expect(r.temp).toBe(12);
      });
    }
  }

  it("空欄（記号なし）は今までどおり：予報の天気を借りて観測の欄に置く（借りた印つき）", () => {
    let h = decideHours(undefined, rec([jmaRow("")], 100, "jma"));
    h = decideHours(h, rec([forecast()], 200, "forecast"));
    const r = h.rows.find((x) => x.n === 9)!;
    expect(r.weather).toBe("曇り");
    expect(((r.origin ?? {}) as Record<string, string>).weather).toBe("forecast");
  });
});
