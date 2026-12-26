// 項目の id（shared/ids/items.ts）と風向の id（shared/ids/windDir.ts）：取得する欄が、残らず id に結び付く。
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { HISTORY_ELEMENTS } from "../../shared/forecastHistory";
import { dayColumnName, dayItemOf } from "../../shared/ids/dayItems";
import { DERIVED_ITEMS, ELEMENT_NAMES, FEED_ITEMS, ITEMS, OTHER_ITEMS, ROW_ITEMS, ROW_NOTES } from "../../shared/ids/items";
import { CALM_NAME, compassAt, WIND_DIR_IDS, windDirAt, windDirCode, windDirDeg, windDirName, windDirOfAmedas, windDirOfWord } from "../../shared/ids/windDir";
import { weatherOf } from "../../shared/ids/weather";
import { WEATHER_CODES, weatherCodeText } from "../../shared/weatherCode";
import { WMO_CODES, wmoText } from "../../shared/wmoWeather";
import { SOURCES, VARS } from "../../shared/wpe/vars";
import { AIR_FIELDS } from "../../worker/src/airQuality";
import { SKY_HISTORY_UNITS } from "../../worker/src/skyHistory";
import { parseRecentCsv } from "../../worker/src/soramame";

const keys = (o: object) => Object.keys(o).sort();
const SHAPES = JSON.parse(readFileSync(new URL("../data-shape.json", import.meta.url), "utf8")) as Record<string, Record<string, string[]>>;

describe("取得する欄は、全部が項目の id に結び付く", () => {
  it("気象庁の表・アメダス・Open-Meteo：変数になる欄は変数の id がそのまま項目の id、それ以外の欄も id を持つ", () => {
    expect(VARS.map((v) => v.id).filter((id) => !(id in ITEMS))).toEqual([]);
    for (const s of SOURCES) expect(keys(OTHER_ITEMS[s.id] ?? {}), `${s.id}：SOURCES の others と OTHER_ITEMS が違う（shared/ids/items.ts に項目の id を足す）`).toEqual([...s.others].sort());
    expect(keys(OTHER_ITEMS)).toEqual(SOURCES.map((s) => s.id).sort());
  });
  it("アプリの行の欄（test/data-shape.json のいちばん新しい版）", () => {
    const last = SHAPES[Object.keys(SHAPES).filter((k) => /^\d+$/.test(k)).sort((a, b) => +a - +b).at(-1)!]!;
    const seen = { day: new Set<string>(), hour: new Set<string>() };
    for (const [name, fields] of Object.entries(last)) for (const f of fields) if (!ROW_NOTES.includes(f)) seen[/日別|日のまとめ/.test(name) ? "day" : "hour"].add(f);
    for (const k of ["day", "hour"] as const) expect([...seen[k]].filter((f) => !(f in ROW_ITEMS[k])), `${k} の行の欄に項目の id が無い`).toEqual([]);
  });
  it("予報の電文・空の履歴・大気の測定局・空気質", () => {
    expect(keys({ ...FEED_ITEMS.forecast, ...FEED_ITEMS.weekForecast })).toEqual([...HISTORY_ELEMENTS].sort());
    expect(keys(FEED_ITEMS.skyHistory)).toEqual(keys(SKY_HISTORY_UNITS));
    expect(keys(FEED_ITEMS.cams)).toEqual(keys(AIR_FIELDS));
    const [hour] = parseRecentCsv("年,月,日,時,SO2,NO2,OX,SPM,PM2.5,WD,WS\n2026,12,21,01,,,,,8,南南東,1.2").hours;
    expect(keys(FEED_ITEMS.soramame)).toEqual(keys(hour!).filter((k) => k !== "date" && k !== "hour"));
  });
  it("天気・風向の項目に結び付く欄は、取得元の言葉・番号の見本が、全部 id として読める", () => {
    const codes = Object.keys(WEATHER_CODES).map(weatherCodeText);
    const dirs8 = ["北", "北東", "東", "南東", "南", "南西", "西", "北西"];
    const samples: Record<string, readonly unknown[]> = {
      // 府県・週間の電文：番号と、その基本天気の言葉。3 時間の天気は 5 語（気象庁「府県天気予報（R1）XML の解説」）、風向は 8 方位
      "forecast.weather": codes, "forecast.weather_code": codes, "weekForecast.weather": codes, "weekForecast.weather_code": codes,
      "forecast.weather_text": ["晴れ", "くもり　後　雨", "雨　時々　くもり　所により　昼過ぎ　から　雷　を伴う"],
      "forecast.weather_3h": ["晴れ", "くもり", "雨", "雪", "雨または雪"],
      "forecast.wind_dir_3h": dirs8,
      "skyHistory.weather_code": [...WMO_CODES].map(wmoText),
      "skyHistory.wind_dir": [0, 11.3, 180, 359.9].map((d) => windDirName(windDirAt(d))),
      "soramame.wd": ["SSE", "CALM", "南南東", "静穏"],
    };
    for (const [feed, fields] of Object.entries(FEED_ITEMS))
      for (const [field, id] of Object.entries(fields)) {
        const form = ITEMS[id].value as string;
        if (form !== "weather" && form !== "direction") continue;
        const words = samples[`${feed}.${field}`] ?? [];
        expect(words.length, `${feed}.${field}：見本が無い`).toBeGreaterThan(0);
        expect(words.filter((w) => (form === "weather" ? weatherOf(w) : windDirOfWord(w)) == null), `${feed}.${field}：id として読めない`).toEqual([]);
      }
    expect(windDirOfWord("南西の風　後　北の風")).toBeNull(); // 風の予報文は風向の id ではない（day.windText）
  });
  it("計算で作る項目：取得する項目と id が重ならず、計算の場所が今もある", () => {
    for (const [id, item] of Object.entries(DERIVED_ITEMS)) {
      expect(id in ITEMS, id).toBe(false);
      const [file, name] = item.by.split("#") as [string, string];
      expect(readFileSync(resolve(__dirname, "../..", file), "utf8"), item.by).toMatch(new RegExp(`export (function|const) ${name}\\b`));
    }
  });
  it("要素と名前がある。使われない id は無い", () => {
    const used = new Set<string>([...VARS.map((v) => v.id), ...[OTHER_ITEMS, ROW_ITEMS, FEED_ITEMS].flatMap((t) => Object.values(t).flatMap((m) => Object.values(m as Record<string, string>)))]);
    for (const [id, item] of Object.entries(ITEMS)) {
      expect(item.of in ELEMENT_NAMES && item.name.length > 0, id).toBe(true);
      expect(used.has(id), `${id}：どの取得元の欄も結び付いていない`).toBe(true);
    }
    for (const [field, id] of Object.entries(ROW_ITEMS.day)) expect(dayItemOf(field), field).toBe(id);
    expect(dayColumnName("max")).toBe("最高気温");
    expect(dayColumnName("windMax")).toBe("最大風速");
  });
});

describe("風向の id", () => {
  it("漢字・英字・アメダスの番号・角度が、同じ 16 方位の id になる", () => {
    for (const [i, id] of WIND_DIR_IDS.entries()) {
      expect(windDirOfWord(windDirName(id))).toBe(id);
      expect(windDirOfWord(windDirCode(id))).toBe(id);
      expect(windDirOfAmedas(i || 16)).toBe(id);
      expect(windDirAt(windDirDeg(id))).toBe(id);
      expect(windDirDeg(id)).toBe(i * 22.5);
    }
    expect([windDirOfWord("南南東"), windDirOfWord("SSE"), windDirOfAmedas(7), windDirAt(150)]).toEqual(["sse", "sse", "sse", "sse"]);
  });
  it("静穏はどの取得元でも calm。読めない印・範囲の外の番号は分からない", () => {
    expect([windDirOfWord(CALM_NAME), windDirOfWord("CALM"), windDirOfAmedas(0)]).toEqual(["calm", "calm", "calm"]);
    expect([windDirOfWord("×"), windDirOfWord("///"), windDirOfWord(null), windDirOfWord("全域"), windDirOfAmedas(17), windDirOfAmedas(null), windDirOfAmedas(1.5)]).toEqual(Array(7).fill(null));
    expect(windDirOfWord("北北西 )")).toBe("nnw");
  });
  it("角度の端：北は 348.75° から 11.25° の手前まで", () => {
    expect([compassAt(348.8), compassAt(359.9), compassAt(11.2), compassAt(11.3), compassAt(-90)]).toEqual(["北", "北", "北", "北北東", "西"]);
  });
});
