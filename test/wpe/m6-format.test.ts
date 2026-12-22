// WPE M6 試験 B（取得形式を変える、準備審査 3 章・2026-12-08）：取得元の表やデータの形を人工的に変え、
// 吸収してよい変更（列の順番・同じ意味の書き方・契約どおりの単位の換算）は同じ行になり、
// 吸収してはいけない変更（単位や意味が契約と違う・知らない品質の記号・必須の欄が無い・欄の取り違え）は、
// 正常な値として黙って通さないことを確かめる。
// #871 で既知の失敗にした 4 件（B-06・07・08・13）は #872 で直した（知らない書き方・まぎらわしい列・単位の違う列・単位の違う欄を通さない）。直す前は it.fails にしていた（直すのは別の変更：engineering-principles 8章「移すだけの変更と意味を変える変更を混ぜない」と同じく、
// 断り方を変える直しは差を固定してから）。わざと壊すと落ちることは test/wpe/breaks.json（npm run wpe-breaks）。
// 既存の取得の契約の試験（test/wpe/contracts.test.ts の ①〜⑦：新しい API・欄の足し・値の範囲・間隔・正本の選び・補い・迂回）と組で読む。
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { whyMissing } from "../../shared/availability";
import { sourceOf, varOf } from "../../shared/wpe/vars";
import { HEAD_UNIT, numericCell, parseTable } from "../../worker/src/jma-tables";
import { normalizeForecast, OM_UNITS } from "../../worker/src/open-meteo";
import { valueViolations } from "./contracts";
import type { WeatherRow } from "../../shared/types";

const fx = (name: string) => readFileSync(join(__dirname, "..", "fixtures", name), "utf8");
const HOURLY = fx("hourly.html");

/** 表の 1 段目の見出し（th）と、データの行（td）の並びを組み替える。見出しの 2 段目（colspan の下）は変えない。 */
function editTable(html: string, edit: { th: (cells: string[]) => string[]; td: (cells: string[]) => string[] }): string {
  let first = true;
  return html.replace(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi, (all, attr: string, body: string) => {
    if (/<th\b/i.test(body)) {
      if (!first) return all;
      first = false;
      const cells = body.match(/<th\b[^>]*>[\s\S]*?<\/th>/gi) ?? [];
      return `<tr${attr}>${edit.th(cells).join("")}</tr>`;
    }
    const cells = body.match(/<td\b[^>]*>[\s\S]*?<\/td>/gi);
    if (!cells) return all;
    return `<tr${attr}>${edit.td(cells).join("")}</tr>`;
  });
}
// 時別の表の 1 段目の見出し：時・気圧(2)・降水量・気温・露点・蒸気圧・湿度・風(2)・日照・日射・雪(2)・天気・雲量・視程
// データの列：0 時・1〜2 気圧・3 降水量・4 気温・5 露点・6 蒸気圧・7 湿度・…
const TH = { rain: 2, temp: 3, humidity: 6 };
const TD = { rain: 3, temp: 4, humidity: 7 };
const swap = <T,>(xs: T[], a: number, b: number) => xs.map((x, i) => (i === a ? xs[b] : i === b ? xs[a] : x));
const drop = <T,>(xs: T[], a: number) => xs.filter((_, i) => i !== a);
const insert = <T,>(xs: T[], a: number, x: T) => [...xs.slice(0, a), x, ...xs.slice(a)];
const KEYS = ["n", "temp", "rain", "humidity", "wind", "pressure", "sun", "visibility", "direction"] as const;
const pick = (rows: ReturnType<typeof parseTable>) => rows.map((r) => Object.fromEntries(KEYS.map((k) => [k, r[k]])));

describe("試験 B：気象庁の時別の表（worker/src/jma-tables.ts）", () => {
  const base = parseTable(HOURLY, true);
  it("土台：決まった表から 24 時間を読む", () => {
    expect(base.length).toBe(24);
    expect(typeof base[0].temp).toBe("number");
  });

  it("B-01 列の順番が変わっても（降水量と気温を入れ替え）、同じ行になる（見出しで列を探す）", () => {
    const html = editTable(HOURLY, { th: (c) => swap(c, TH.rain, TH.temp), td: (c) => swap(c, TD.rain, TD.temp) });
    expect(pick(parseTable(html, true))).toEqual(pick(base));
  });

  it("B-02 同じ意味の書き方の違い（見出しの改行なし・全角の括弧、値の前後の空白）は、同じ行になる", () => {
    const html = HOURLY.replace("気温<br />(℃)", "気温（℃）").replace("降水量<br />(mm)", "降水量(mm)").replace(/<td class="data_0_0">11\.6<\/td>/, '<td class="data_0_0"> 11.6&nbsp;</td>');
    expect(html).not.toBe(HOURLY);
    expect(pick(parseTable(html, true))).toEqual(pick(base));
  });

  it("B-03 必須の欄（気温・降水量）が無い表は、読まずに断る", () => {
    expect(() => parseTable(editTable(HOURLY, { th: (c) => drop(c, TH.temp), td: (c) => drop(c, TD.temp) }), true)).toThrow(/形式が変わりました/);
    expect(() => parseTable(editTable(HOURLY, { th: (c) => drop(c, TH.rain), td: (c) => drop(c, TD.rain) }), true)).toThrow(/形式が変わりました/);
  });

  it("B-04 必須でない欄（湿度）が無くなったら、列なしとして持つ（値は無く、品質は正常にしない。空欄の「未公表」とも分ける）", () => {
    const rows = parseTable(editTable(HOURLY, { th: (c) => drop(c, TH.humidity), td: (c) => drop(c, TD.humidity) }), true);
    expect(rows.every((r) => r.humidity === null && r.quality.humidity !== "normal")).toBe(true);
    expect(rows.every((r) => !(r.columns as string[]).includes("humidity") && !r.unpublished.includes("humidity"))).toBe(true);
    // ほかの欄はそのまま
    expect(rows.map((r) => r.temp)).toEqual(base.map((r) => r.temp));
  });

  it("B-05 知っている品質の記号は意味どおり（) 準正常・] 資料不足・-- 現象なし・× 欠測）", () => {
    expect(numericCell("11.6)", "temp")).toEqual({ value: 11.6, quality: "partial" });
    expect(numericCell("11.6]", "temp")).toEqual({ value: 11.6, quality: "insufficient" });
    expect(numericCell("--", "rain")).toEqual({ value: 0, quality: "none" });
    // 「--」に印が付いたマス（日別の表に実際にある：高知 2008/7/4 の降水量、2025/11/13 の降雪）：量は 0、品質は印のとおり。
    expect(numericCell("--)", "rain")).toEqual({ value: 0, quality: "partial" });
    expect(numericCell("--)", "snow")).toEqual({ value: 0, quality: "partial" });
    expect(numericCell("--]", "sun")).toEqual({ value: 0, quality: "insufficient" });
    expect(numericCell("--)", "temp").value).toBeNull(); // 気温に「現象なし」は無い
    expect(numericCell("×", "temp")).toEqual({ value: null, quality: "missing" });
  });

  it("B-06 知らない品質の記号（例：11.6&）は、値として使わない（欠測と同じ扱い・元の文字は残す）。元の文字は raw に残す", () => {
    expect(numericCell("11.6&", "temp")).toEqual({ value: null, quality: "missing" });
    const rows = parseTable(HOURLY.replace(/<td class="data_0_0">11\.6<\/td>/, '<td class="data_0_0">11.6&amp;</td>'), true).map((r) => ({ ...r, date: "2025-11-01", type: "actual", provider: "JMA" }) as WeatherRow);
    expect([rows[0].temp, rows[0].raw.temp]).toEqual([null, "11.6&"]);
  });

  it("B-06b 知らない書き方のマスの、値が無いわけは「判定できない」（欠測と言い切らない。#874 で演算の指紋から availability.ts を外してから直した）", () => {
    const rows = parseTable(HOURLY.replace(/<td class="data_0_0">11\.6<\/td>/, '<td class="data_0_0">11.6&amp;</td>'), true).map((r) => ({ ...r, date: "2025-11-01", type: "actual", provider: "JMA" }) as WeatherRow);
    expect(whyMissing({ field: "temp", date: "2025-11-01", state: "ready", rows: [rows[0]], hourly: true, station: "47893" })).toBe("undetermined");
  });

  it("B-07 見出しにまぎらわしい新しい列（気温の平年差）が気温の前に足されたら、どちらが気温か決めずに断る（必須でない欄なら列なし）", () => {
    const html = editTable(HOURLY, {
      th: (c) => insert(c, TH.temp, '<th rowspan="2" scope="col">気温の平年差<br />(℃)</th>'),
      td: (c) => insert(c, TD.temp, '<td class="data_0_0">0.5</td>'),
    });
    let rows: ReturnType<typeof parseTable> | null = null;
    try {
      rows = parseTable(html, true);
    } catch {
      rows = null;
    }
    // 断るか、少なくとも気温を取り違えない
    expect(rows === null || pick(rows).every((r, i) => r.temp === pick(base)[i].temp)).toBe(true);
  });

  it("B-08 見出しの単位が契約と違う（気温が °F）表は、範囲の中の値（冬の日の 35.6°F）でも断る（必須でない欄なら列なし）", () => {
    // 冬の日（2℃）の表が °F で来た：35.6°F は気温のありうる範囲の中なので、値の範囲の見張りでは見つからない。
    const toF = (c: string) => c.replace(/>(-?\d+(?:\.\d+)?)</, ">35.6<");
    const html = editTable(HOURLY.replace("気温<br />(℃)", "気温<br />(°F)"), { th: (c) => c, td: (c) => c.map((x, i) => (i === TD.temp ? toF(x) : x)) });
    let refused = false;
    let rows: WeatherRow[] = [];
    try {
      rows = parseTable(html, true).map((r) => ({ ...r, date: "2025-11-01", type: "actual", provider: "JMA" }) as WeatherRow);
    } catch {
      refused = true;
    }
    expect(refused || valueViolations(rows, sourceOf("jma.hourly")!).length > 0).toBe(true);
  });
});

describe("試験 B：Open-Meteo の予報（worker/src/open-meteo.ts）", () => {
  const data = JSON.parse(fx("forecast.json"));
  const base = normalizeForecast(data).hourlyRows;
  const keep = (rows: WeatherRow[]) => rows.map((r) => ({ date: r.date, n: r.n, temp: r.temp, rain: r.rain, wind: r.wind, humidity: r.humidity, sun: r.sun, pressure: r.pressure }));

  it("B-11 欄の順番（JSON のキーの並び）が変わっても、同じ行になる", () => {
    const shuffled = { ...data, hourly: Object.fromEntries(Object.entries(data.hourly as Record<string, unknown>).reverse()) };
    expect(keep(normalizeForecast(shuffled).hourlyRows)).toEqual(keep(base));
  });

  it("B-12 契約どおりの単位（hourly_units が契約と同じ）なら、換算した値は契約の単位（日照は秒 → 時間）", () => {
    expect(data.hourly_units.sunshine_duration).toBe("s");
    expect(base.every((r) => r.sun == null || (typeof r.sun === "number" && r.sun >= 0 && r.sun <= 1))).toBe(true);
  });

  it("B-13 返ってきた単位（hourly_units）が契約と違う（風速が km/h）なら、その欄は値として使わない（ほかの欄はそのまま）", () => {
    const kmh = { ...data, hourly_units: { ...data.hourly_units, wind_speed_10m: "km/h" }, hourly: { ...data.hourly, wind_speed_10m: (data.hourly.wind_speed_10m as number[]).map((v) => v * 3.6) } };
    let refused = false;
    let rows: WeatherRow[] = [];
    try {
      rows = normalizeForecast(kmh).hourlyRows;
    } catch {
      refused = true;
    }
    expect(refused || rows.every((r) => r.wind == null || r.quality.wind !== "normal")).toBe(true);
  });

  it("B-14 必須の欄（時刻）が無ければ、行を作らない（空の予報を正常な予報として返さない）", () => {
    const { time: _t, ...rest } = data.hourly as Record<string, unknown>;
    expect(normalizeForecast({ ...data, hourly: rest }).hourlyRows).toEqual([]);
  });
});

describe("試験 B：期待する単位は、取得の契約の単位と同じ（正本を 2 つにしない）", () => {
  const same = (u: string) => u.replace("℃", "°C").replace("㎡", "m²").replace("％", "%");
  it("気象庁の表の見出しの単位（HEAD_UNIT）は、契約の変数の単位と同じ", () => {
    for (const id of ["jma.hourly", "jma.daily"]) {
      for (const item of sourceOf(id)!.items) {
        const want = HEAD_UNIT[item.field];
        if (want) expect([item.field, same(want)]).toEqual([item.field, same(varOf(item.var)!.unit)]);
      }
    }
  });
  it("Open-Meteo の期待する単位（OM_UNITS）は、契約の単位（換算のある欄は換算の前の単位）と同じ", () => {
    for (const item of sourceOf("open-meteo")!.items) {
      const want = OM_UNITS[item.field];
      if (want) expect([item.field, same(want)]).toEqual([item.field, same(item.convert?.unit ?? varOf(item.var)!.unit)]);
    }
  });
});

