// 振り返りの材料を 1 回で作る道具（scripts/lookback-material.mjs、docs/lookback.md 2-2章）：
// 後の日を混ぜないこと、「降っていない」と「0.5mm 未満の雨」を分けること、取れない物を欠けと書くこと、アプリの URL を残さないこと。
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { beforeAll, describe, expect, it } from "vitest";
import { type Fact, factsOf } from "../scripts/lookback-facts";
import { vpfd61, vpww53 } from "./support/warningTelegrams";
// @ts-expect-error 型の無い .mjs
import { checkArticle } from "../scripts/lookback-check-lib.mjs";
// @ts-expect-error 型の無い .mjs
import { issuesOf, radarOf, seaOf, timesOf, wrongCopies } from "../scripts/lookback-around.mjs";
// @ts-expect-error 型の無い .mjs
import { withNotes } from "../scripts/lookback-wire-lib.mjs";
// @ts-expect-error 型の無い .mjs
import { chartFit, chartXY, markedChart, radarSheet } from "../scripts/lookback-pictures.mjs";
// @ts-expect-error 型の無い .mjs
import { decodePng, encodePng } from "../scripts/png.mjs";
// @ts-expect-error 型の無い .mjs
import { scopedNumbers } from "../scripts/lookback-check-lib.mjs";
// @ts-expect-error 型の無い .mjs
import { laterOf } from "../scripts/lookback-check-values.mjs";
// @ts-expect-error 型の無い .mjs
import { chartOf, forecastOf, main, materialOf, nextForecastOf, modelOf, modelsFromShelf, rainMark, textOf } from "../scripts/lookback-material.mjs";
// @ts-expect-error 型の無い .mjs
import { load } from "../scripts/shelf.mjs";
import { dateIn, seasonGrid } from "../shared/seasonCalendar";
import type { WeatherRow } from "../shared/types";

const DATE = "2026-12-06";
const NOW = Date.parse("2026-12-20T00:00:00Z");
const APP = "https://himitsu.example.test";
const cell = (tag: string, xs: (string | number)[]) => xs.map((x) => `<${tag}>${x}</${tag}>`).join("");
const table = (head: string[], rows: (string | number)[][]) => `<table id="tablefix1"><tr>${cell("th", head)}</tr>${rows.map((r) => `<tr>${cell("td", r)}</tr>`).join("")}</table>`;
const HOUR = ["時", "気圧(hPa)海面", "降水量(mm)", "気温(℃)", "露点温度(℃)", "蒸気圧(hPa)", "湿度(％)", "風向・風速(m/s) 風速", "風向・風速(m/s) 風向", "日照時間(h)", "全天日射量(MJ/㎡)", "天気"];
/** 1〜3 時は降っていない、4 時は 0.0、5〜7 時は 2.0mm、あとは降っていない。 */
const rainAt = (h: number) => (h === 4 ? "0.0" : h >= 5 && h <= 7 ? "2.0" : "--");
const hourPage = (y: number, m: number, d: number, temp = (h: number) => String(10 + h / 10)) =>
  `${y}年${m}月${d}日` + table(HOUR, Array.from({ length: 24 }, (_, i) => i + 1).map((h) => [h, "1010.5", rainAt(h), temp(h), "5.0", "8.7", 70, "2.5", "北西", h > 7 && h < 18 ? "0.5" : "", h > 7 && h < 18 ? "0.36" : "", '<img alt="曇">']));
const DAY = ["日", "気圧 海面(hPa)", "降水量 合計(mm)", "気温 平均(℃)", "気温 最高(℃)", "気温 最低(℃)", "風向・風速(m/s) 最大風速 風速", "風向・風速(m/s) 最大風速 風向", "風向・風速(m/s) 最大瞬間風速 風速", "風向・風速(m/s) 最大瞬間風速 風向", "日照時間(h)", "天気概況 昼", "天気概況 夜"];
/** 月の全部の日（後の日の最高は 99.9：混ざれば分かる）。 */
const dayPage = (y: number, m: number) =>
  `${y}年${m}月` + table(DAY, Array.from({ length: 30 }, (_, i) => i + 1).map((d) => [d, "1010.0", d === 6 ? "6.0" : "--", "12.0", y === 2026 && m === 12 && d > 6 ? "99.9" : (15 + d / 10).toFixed(1), "5.0", "6.0", "東", "10.9", "西", "5.0", "雨時々曇", "曇"]));
/** 観測史上1〜10位の値（12月）。後の日（12/7 の 99.9）が入っている。 */
const rankPage = () => {
  const names = ["日最高気温の高い方から(℃)", "日最高気温の低い方から(℃)", "日最低気温の高い方から(℃)", "日最低気温の低い方から(℃)", "日降水量(mm)", "日最大風速・風向(m/s)", "日最大瞬間風速・風向(m/s)"];
  const low = (n: string) => n.includes("低い方");
  return `<table>${names.map((n, r) => `<tr>${cell("th", [n])}${cell("td", Array.from({ length: 10 }, (_, i) => (r === 0 && i === 0 ? "99.9(2026/12/7)" : r === 0 && i === 1 ? "15.6(2026/12/6)" : `${low(n) ? -9 + i / 10 : (r === 0 ? 15 : 60) - i / 10}${n.includes("風向") ? "西北西" : ""}(${1900 + i}/12/3)`)))}<td>1886/12 2026/12</td></tr>`).join("")}</table>`;
};
const IDS = ["shiromatz:x", "20261205073228_0_VPFD51_390000"];
const entry = (issue_id: string, element: string, hour: number, value: string, period = "PT3H", place = "390010") => ({ issue_id, element, place, period, value, valid_from: `${DATE}T${String(hour).padStart(2, "0")}:00:00+09:00` });
const eight = [0, 3, 6, 9, 12, 15, 18, 21];
const HISTORY = {
  issues: [...IDS.map((issue_id) => ({ issue_id, kind: "VPFD51", issued_at: "2026-12-05T17:00:00+09:00" })), { issue_id: "asa", kind: "VPFD51", issued_at: "2026-12-06T05:00:00+09:00" }, { issue_id: "yokuasa", kind: "VPFD51", issued_at: "2026-12-07T05:00:00+09:00" }],
  entries: [
    ...["asa", ...IDS].flatMap((id, i) => [
      entry(id, "weather_text", 0, ["朝の発表", "写し", "くもり　時々　雨"][i], "P1D"),
      entry(id, "wind_text", 0, "南西の風", "P1D"),
      entry(id, "temp_max", 9, "20", "PT9H", "74182"),
      entry(id, "temp_min", 0, "15", "PT9H", "74182"),
      ...[0, 6, 12, 18].map((h) => entry(id, "pop", h, String(h + 10), "PT6H")),
      ...eight.flatMap((h) => [entry(id, "weather_3h", h, "雨"), entry(id, "wind_dir_3h", h, "南西"), entry(id, "wind_speed_3h", h, "3"), entry(id, "temp", h, "17", "", "74182")]),
    ]),
    { ...entry(IDS[1], "weather_text", 0, "次の日", "P1D"), valid_from: "2026-12-07T00:00:00+09:00" },
    { ...entry("yokuasa", "weather_text", 5, "雨　昼前　から　くもり", "PT19H"), valid_from: "2026-12-07T05:00:00+09:00" },
    { ...entry("yokuasa", "temp_max", 0, "88", "PT24H", "74182"), valid_from: "2026-12-07T00:00:00+09:00" },
    { ...entry("yokuasa", "temp_max", 9, "19", "PT9H", "74182"), valid_from: "2026-12-07T09:00:00+09:00" },
  ],
};
const MODEL_JSON = (url: URL) => {
  const time = [DATE, "2026-12-07"].flatMap((d) => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, "0")}:00`));
  return { hourly: { time, ...Object.fromEntries(url.searchParams.get("hourly")!.split(",").map((k) => [k, time.map((_, i) => (url.searchParams.get("models") === "jma_gsm" && k.startsWith("shortwave") ? null : i))])) } };
};
/** 1978 年からの表：最高は 10℃・最低は 4℃。2010/12/13 だけ最高 16℃、2011/12/13 の最高は資料不足、後の日（2026/12/7）は 99.9。雨は 2001/12/4 の 8mm・2001/12/5 の 7mm・2015/12/6 の 6mm・2016/12/6 の 2mm だけ。 */
const SEASON = (start: 12 | 3 | 6 | 9) => ({
  v: 1, station: "47893", start, supported: true,
  years: Array.from({ length: 49 }, (_, i) => 1978 + i).map((year) => ({
    year,
    days: seasonGrid(start).filter((md) => dateIn(year, start, md)).map((md) => { const d = dateIn(year, start, md); return [md, d === "2010-12-13" ? 16 : d === "2026-12-07" ? 99.9 : 10, 4, 7, d === "2011-12-13" ? 1 : 0, ({ "2001-12-04": 8, "2001-12-05": 7, "2015-12-06": 6, "2016-12-06": 2 } as Record<string, number>)[d!] ?? 0]; }),
  })),
});
/** 土佐湾の海面水温：12/4 は欠測、後の日（12/7）は 99.9。 */
const SEA = `yyyy,mm,dd,area,flag,Temp.\n${[["2020", 40], ["2021", 22], ["2022", 23], ["2023", 22.6], ["2024", 23.3], ["2025", 22.4]].map(([y, v]) => `${y},12,06,516,R, ${v}\n${y},12,03,516,R, 21.00\n`).join("")}2026,12,03,516,P, 22.84\n2026,12,04,516,P,-9999\n2026,12,06,516,P, 22.46\n2026,12,07,516,P, 99.90\n`;
const SEA_STAT = "yyyy,mm,dd,area,normal,ave,max,min\n0000,12,03,516,21.94,21.80,22.60,21.02\n0000,12,06,516,21.55,88.80,88.80,88.80\n";
/** 高知の外と上空・10分ごと（値はどれも、ほかの頁と違う数にして、混ざれば分かるように）。 */
const around = (u: URL): Response | null => {
  if (u.pathname.startsWith("/api/wxchart-file/")) return new Response(CHART_PNG);
  if (u.pathname.startsWith("/api/radar-file/")) return new Response(TILE_PNG);
  if (u.pathname.endsWith("/area516.txt")) return new Response(SEA);
  if (u.pathname.endsWith("/area516-stat.txt")) return new Response(SEA_STAT);
  if (!u.host.endsWith("jma.go.jp")) return null;
  const [y, mo, d] = ["year", "month", "day"].map((k) => +u.searchParams.get(k)!);
  if (u.pathname.endsWith("/hourly_usp.php")) {
    const name = { 47778: "潮岬", 47807: "福岡", 47741: "松江" }[u.searchParams.get("point")!];
    return new Response(`<p>【${name} ${y}年${mo}月${d}日${u.searchParams.get("hour")}時】</p><table>${[[925, 800, "7.1", 61, "13.1", 270], [850, 1500, "3.3", 62, "14.1", 0]].map((r) => `<tr>${cell("td", r)}</tr>`).join("")}</table>`);
  }
  if (u.pathname.endsWith("/10min_s1.php"))
    return new Response(`${y}年${mo}月${d}日<table id="tablefix1" class="data2_s">${TEN_HEAD_ROWS}${Array.from({ length: 144 }, (_, i) => `<tr>${cell("td", [`${String(Math.floor((i + 1) / 6)).padStart(2, "0")}:${(i + 1) % 6}0`, "1000.1", i === 7 ? "1009.9" : "1010.1", i === 30 ? "1.5" : "--", i === 80 ? "15.9" : "11.0", 70, "2.0", "北", "4.0", "北", ""])}</tr>`).join("")}</table>`);
  // アメダスの頁：風速の見出しが「平均風速」
  if (u.pathname.endsWith("/hourly_a1.php")) {
    const head = "<tr><th rowspan=2>時</th><th rowspan=2>降水量(mm)</th><th rowspan=2>気温(℃)</th><th rowspan=2>露点温度(℃)</th><th rowspan=2>湿度(％)</th><th colspan=2>風速・風向(m/s)</th><th rowspan=2>日照時間(h)</th></tr><tr><th>平均風速</th><th>風向</th></tr>";
    return new Response(`${y}年${mo}月${d}日<table id="tablefix1">${head}${Array.from({ length: 24 }, (_, i) => `<tr>${cell("td", [i + 1, "0.0", i === 13 ? "21.7" : "20.2", "8.8", 77, "3.7", "南", i > 7 && i < 17 ? "0.3" : ""])}</tr>`).join("")}</table>`);
  }
  return null;
};
/** 気象庁の天気図と同じ大きさで、10° ごとの経緯線だけを緑で描いた絵と、右下の角だけ雨の色のマス。 */
const plain = (w: number, h: number) => ({ w, h, px: Buffer.alloc(w * h * 4, 255) });
const CHART_PNG = (() => {
  const im = plain(600, 581);
  const put = (lat: number, lon: number) => { const [x, y] = chartXY(lat, lon).map(Math.round); if (x >= 0 && y >= 0 && x < im.w && y < im.h) im.px.set([20, 160, 20, 255], (y * im.w + x) * 4); };
  for (let lat = 10; lat <= 60; lat += 10) for (let lon = 90; lon <= 190; lon += 0.1) put(lat, lon);
  for (let lon = 100; lon <= 180; lon += 10) for (let lat = 5; lat <= 65; lat += 0.1) put(lat, lon);
  return encodePng(im);
})();
/** 気象庁の天気図の、緑の経緯線が交わる所：[緯度, 経度, 横の画素, 縦の画素]。計算の図法を使わず、2 日 14 枚の絵から測った。 */
const CROSSES = [[20, 130, 213.9, 469.5], [20, 150, 470.8, 469.7], [30, 120, 133.7, 307.9], [30, 130, 236.4, 336.5], [30, 150, 448.2, 336.4], [40, 120, 173.8, 193.4], [40, 130, 256.8, 216.5], [40, 150, 427.9, 216.5], [50, 130, 275.6, 105.9]];
const TILE_PNG = encodePng(plain(256, 256));
const TEN_HEAD_ROWS = `<tr>${cell("th", ["時分", "気圧(hPa)", "降水量(mm)", "気温(℃)", "相対湿度(％)", "風向・風速(m/s)", "日照時間(分)"])}</tr><tr>${cell("th", ["現地", "海面", "平均", "風向", "最大瞬間", "風向"])}</tr>`;
/** 倉庫の代わり：概況 2 回と、最後のこまに極値の付いた 10 分ごとの記録（時刻は UTC）。 */
const gaikyo = (at: string, s: string) => Buffer.from(`<Report><ReportDateTime>${at}:00+09:00</ReportDateTime><Text type="本文">${s}\n</Text></Report>`);
const ARCHIVE = new Map<string, Buffer>([
  ["forecast/2_VPFG50_390000.xml", gaikyo("2026-12-06T16:38", "ひみつの概況の二つ目")],
  ["forecast/1_VPFG50_390000.xml", gaikyo("2026-12-06T04:40", "ひみつの概況の一つ目")],
  // 雷注意報が前の日から続く日
  vpww53("2026-12-05T21:55", { 雷注意報: "発表" }),
  vpfd61("2026-12-06T05:00", { "2026-12-06T06:00": "" }),
  ["amedas/a_21.json", Buffer.from(JSON.stringify({ 20261206235000: { maxTemp: [15.6, 0], maxTempTime: { hour: 4, minute: 25 }, minTemp: [5, 0], minTempTime: { hour: 22, minute: 38 }, gust: [10.9, 0], gustTime: { hour: 5, minute: 18 } } }))],
]);
const archive = async () => ARCHIVE;
/** 出どころの代わり。asked は聞いた相手。 */
function web(change: (u: URL) => Response | null = () => null) {
  const asked: URL[] = [];
  const get = async (s: string) => {
    const u = new URL(s);
    asked.push(u);
    const other = change(u);
    if (other) return other;
    const near = around(u);
    if (near) return near;
    if (u.host.endsWith("jma.go.jp")) {
      if (u.pathname.endsWith("rank_s.php")) return new Response(rankPage());
      const [y, m, d] = ["year", "month", "day"].map((k) => +u.searchParams.get(k)!);
      return new Response(d ? hourPage(y, m, d) : dayPage(y, m));
    }
    if (u.pathname === "/api/forecast-history") return new Response(JSON.stringify(HISTORY));
    if (u.pathname === "/api/season-history") return new Response(JSON.stringify(SEASON(+u.searchParams.get("start")! as 12)));
    if (u.pathname === "/api/normals") return new Response(JSON.stringify({ v: 1, station: "47893", supported: true, days: [] }));
    return new Response(JSON.stringify(MODEL_JSON(u)));
  };
  return { asked, get };
}
const noShelf = async () => { throw new Error("棚に無い"); };
const go = (w = web(), o: object = {}) => materialOf(DATE, { appUrl: APP, now: NOW, get: w.get, archive, shelf: noShelf, wait: async () => {}, ...o });

let m: any;
let text = "";
beforeAll(async () => {
  m = await go();
  text = textOf(m);
}, 60_000);
const fact = (type: string): Fact => m.facts.find((f: Fact) => f.type === type);

describe("観測", () => {
  it("その日より後の値は、JSON にも .txt にも型の事実にも入らない", () => {
    expect(m.days.at(-1).date).toBe(DATE);
    expect(m.days.length).toBe(30 + 6);
    const { after: _, ...body } = m;
    expect(JSON.stringify(body)).not.toContain("99.9");
    expect(text.split("\n").filter((l) => l.includes("99.9"))).toEqual(["あとから足す一行（end）のための値。本文には使わない：次の日（12/7） 最高99.9 最低5.0 雨-- 日照5.0 昼の概況「雨時々曇」"]);
    const row = { date: "2026-12-07", n: 7, type: "actual", provider: "JMA", raw: {}, quality: {} } as WeatherRow;
    expect(() => factsOf({ station: "47893", date: DATE, days: [row], hours: [], fetchedAt: NOW, normals: null })).toThrow("後の日");
  });
  it("次の朝の予報：朝5時の発表の文と日中の最高だけ。5時より前と、発表が無い日は無い", async () => {
    expect(m.nextForecast).toEqual({ issued: "12月7日5時", text: "雨 昼前 から くもり。日中の最高19℃" });
    expect(text.split("\n").filter((l) => l.includes("昼前 から くもり"))).toEqual(["次の朝の予報（「これからへ」に引くためだけの物。本文には使わない）：12月7日5時の発表「雨 昼前 から くもり。日中の最高19℃」"]);
    const what = (x: { missing: { what: string }[] }) => x.missing.map((y) => y.what);
    expect(what(m)).not.toContain("次の日の朝5時の予報");
    const early = await go(web(), { now: Date.parse("2026-12-06T19:59:00Z") });
    expect(early.nextForecast).toBeNull();
    expect(what(early)).not.toContain("次の日の朝5時の予報");
    expect(nextForecastOf({ ...HISTORY, issues: HISTORY.issues.filter((i) => i.issue_id !== "yokuasa") }, "2026-12-07", { area: "390010", point: "74182" })).toBeNull();
  });
  it("次の日の値は、終わった日だけ。月の終わりの日は次の月の頁から", async () => {
    const early = await go(web(), { now: Date.parse("2026-12-07T01:00:00Z") });
    expect(early.after).toBeNull();
    expect(textOf(early)).toContain("次の日（12/7） まだ無い");
    const w = web();
    const last = await materialOf("2026-11-30", { appUrl: APP, now: NOW, get: w.get, archive, shelf: noShelf, wait: async () => {} });
    expect(last.after).toMatchObject({ date: "2026-12-01", max: 15.1 });
    expect(last.days.at(-1).date).toBe("2026-11-30");
  });
  it("「--」（降っていない）と「0.0」（0.5mm 未満の雨）と、分からないを分ける", () => {
    expect(m.hours.rain.slice(2, 5)).toEqual([0, 0, 2]);
    expect(m.hours.rainMark.slice(2, 5)).toEqual(["none", "trace", "wet"]);
    expect(rainMark("×", null)).toBe("unknown");
    expect(text).toContain("\n3 曇 10.3 -- ");
    expect(text).toContain("\n4 曇 10.4 0.0 ");
  });
  it("風向・蒸気圧・前の日の同じ時刻の値が入り、日射は W/㎡、夜の空欄は 0 にしない", () => {
    expect(m.day).toMatchObject({ windMax: 6, windMaxDir: "東", gust: 10.9, gustDir: "西", dayWeather: "雨時々曇", nightWeather: "曇" });
    expect(m.hours.vapor[0]).toBe(8.7);
    expect(m.hours.radiation[11]).toBe(100);
    expect(m.hours.radiation[0]).toBeNull();
    expect(m.prevHours.temp.length).toBe(24);
    expect(text).toContain("\n- 気温：10.1 10.2 10.3 ");
    expect(m.sameSpan).toEqual({ max9to18: 11.8, min0to9: 10.1 });
  });
  it("その月としての観測史上の順位は、後の日を外した順位。頁が取れなければ欠け（材料は作る）", async () => {
    expect(m.records).toMatchObject({ month: 12, unread: [], items: [{ key: "max", dir: "high", rank: 1, v: 15.6 }] });
    expect(text).toContain("12月としての観測史上の順位");
    const none = await go(web((u) => (u.pathname.endsWith("rank_s.php") ? new Response("", { status: 404 }) : null)));
    expect(none.records).toBeNull();
    expect(none.missing).toContainEqual({ what: "その月としての観測史上の順位", why: expect.stringContaining("404") });
  });
  it("概況がまだ載っていなければ、欠けに書く", async () => {
    const x = await go(web((u) => (u.host.endsWith("jma.go.jp") && u.searchParams.get("month") === "12" && !u.searchParams.get("day") ? new Response(dayPage(2026, 12).replaceAll("雨時々曇", "")) : null)));
    expect(x.missing).toContainEqual({ what: "昼の概況", why: "気象庁の頁にまだ無い" });
  });
  it("数でないマスは、欠けに元の字を書く。まだ終わっていない日・別の日の頁では作らない", async () => {
    const bad = await go(web((u) => (u.searchParams.get("day") === "6" && u.host.endsWith("jma.go.jp") ? new Response(hourPage(2026, 12, 6, (h) => (h === 9 ? "×" : "10.0"))) : null)));
    expect(bad.missing).toContainEqual({ what: "1時間ごとの観測の印", why: "9時のtemp「×」" });
    expect(bad.sameSpan.max9to18, "欠けた時間があれば、極値を言わない").toBeNull();
    await expect(go(web((u) => (u.searchParams.get("day") === "6" ? new Response(hourPage(2026, 12, 5)) : null)))).rejects.toThrow("頁ではない");
    await expect(materialOf("2026-12-20", { now: NOW })).rejects.toThrow("まだ終わっていない");
    await expect(materialOf("2026-02-30", { now: NOW })).rejects.toThrow("YYYY-MM-DD");
  });
});

describe("型の事実", () => {
  it("雨の降り方・前の日との差・雨のない日の続き・順位を、アプリの型から", () => {
    expect(fact("rainShapeOf")).toMatchObject({ ok: true, claim: { state: "short", total: 6, runs: [{ s: 4, e: 7 }] }, said: [expect.stringContaining("4時から7時まで")] });
    expect(fact("delta.max")).toMatchObject({ ok: true, claim: { d: 0.1, dir: "up" } });
    expect(fact("run.maxUp")).toMatchObject({ ok: true, claim: { n: 5 } });
    expect(fact("streak.dryDays")).toMatchObject({ ok: true, claim: { n: 0 } });
    expect(fact("standing.rank@3")).toMatchObject({ ok: true, from: "2026-12-01", claim: { n: 6, high: 1 } });
    expect(fact("flowStateOf")).toMatchObject({ ok: true, claim: { state: { state: "flat" } } });
  });
  it("1978年からの前後7日の順位：季節の境目では前の季節の表も使い、10番目までの側だけを、年の数と一緒に", async () => {
    // 12/6 の最高 15.6。上は 今年の 11/29（17.9）・11/30（18.0）と 2010/12/13（16）
    const [max, min] = m.facts.filter((f: Fact) => f.type === "sameSeasonOf");
    expect(max).toMatchObject({ ok: true, claim: { n: 727, missing: 1, years: 48, high: { rank: 4, years: 1 }, 順位: ["高い方から4番目。もっと高い日があった年は、これまでの48年のうち1年（値の無い日が1日あり、順位はその分下がるかもしれない）", "近い10年（2016〜2025年）の前後7日の最高気温の平均は10.0℃"] } });
    expect(min).toMatchObject({ claim: { same: 7, 順位: ["高い方から1番目に並ぶ（同じ値の日がほかに7日）。もっと高い日があった年は、これまでの48年に無い", expect.stringMatching(/^近い10年（2016〜2025年）の前後7日の最低気温の平均は/)] } });
    expect(text).toContain('の中の順位（sameSeasonOf）：{"順位":["高い方から4番目');
    const none = await go(web((u) => (u.pathname === "/api/season-history" ? new Response("", { status: 404 }) : null)));
    expect(none.missing).toContainEqual({ what: "1978年からの日ごとの値", why: expect.stringContaining("HTTP 404") });
    expect(textOf(none)).toContain("の中の順位（sameSeasonOf）：分からない（1978年からの表が取れていない）");
  });
  it("雨の量の順位：1978年からの前後7日と、最近5年の前後30日。どちらも1mm以上の雨の日の中で、多い方だけ。上位の日付と値を添える", () => {
    const rain = m.facts.filter((f: Fact) => f.type === "sameSeasonOf")[2];
    expect(rain).toMatchObject({ ok: true, claim: { item: "rain", v: 6, high: { rank: 3, years: 1 }, same: 1, 順位: [expect.stringMatching(/^1mm以上の雨の日\d+日のうち、多い方から3番目に並ぶ（同じ値の日がほかに1日）。もっと多い日があった年は、これまでの48年のうち1年$/)], 上位: [expect.stringContaining("2001/12/04 8.0mm、2001/12/05 7.0mm、2015/12/06 6.0mm、2026/12/06 6.0mm（この日）")] } });
    const recent = m.facts.find((f: Fact) => f.type === "rainRangeOf");
    expect(recent.claim).toMatchObject({ rank: { n: 43, high: 24 }, 順位: "10番目までに入らない（何番目とは言わない）" });
    expect(recent.claim.上位, "言わない側の並びは .txt に出さない（JSON の rank.top にはある）").toBeUndefined();
    expect(recent.claim.rank.top.high[0]).toEqual(["2021-11-30", 111.5]);
  });
  it("記事の検査：雨と、寒暖差・日照・湿りの順位を材料の値で確かめる", () => {
    const rank = (o: object) => ({ n: 39, high: 4, low: 36, same: 0, ...o });
    const data = {
      ...m,
      facts: [
        { type: "sameSeasonOf", ok: true, claim: { item: "rain", v: 32.5, n: 120, same: 0, high: { rank: 6, years: 4 }, low: { rank: 115, years: 40 } } },
        { type: "sameSeasonOf", ok: true, claim: { item: "max", v: 20.1, n: 728, same: 0, high: { rank: 11, years: 8 }, low: { rank: 718, years: 48 } } },
        { type: "rainRangeOf", ok: true, claim: { v: 32.5, days: 305, wet: 38, every: 8, amount: { step: "most", middle: [2, 14.75], most: 25.3, over: false }, rank: rank({}) } },
        { type: "seasonSpreadOf", ok: true, claim: { item: "range", v: 4.6, days: 155, place: { step: "lowest", middle: [9.3, 12.3], beyond: false }, zero: null, rank: rank({ n: 156, high: 150, low: 4, same: 2 }) } },
      ],
    };
    const state = (s: string) => laterOf(s, data).state;
    expect(state("雨の量は、最近5年の前後30日の雨の日39日のうち、多い方から4番目です")).toBe("ok");
    expect(state("雨の量は、最近5年の前後30日の雨の日39日のうち、多い方から3番目です")).toBe("bad");
    expect(state("雨の量は、最近5年の前後30日の雨の日38日のうち、多い方から4番目です"), "この日を入れて数える").toBe("bad");
    expect(state("雨の量は、この時季の雨の日の中で多い方から4番目です"), "いつの物かを略した").toBe("bad");
    expect(state("雨の量は、最近5年の前後30日の雨の日の中で、少ない方から36番目です")).toBe("bad");
    expect(state("雨の量は、1978年からの前後7日で多い方から6番目です")).toBe("ok");
    expect(state("雨の量は、1978年からの前後7日の雨の日100日のうち、多い方から6番目です")).toBe("bad");
    expect(state("雨の量は、1978年からの前後7日で少ない方から115番目です")).toBe("bad");
    expect(state("最高は、1978年からの前後7日で高い方から11番目です"), "10番目より下は言わない").toBe("bad");
    expect(state("寒暖差は、最近5年のこの時季の156日のうち、小さい方から4番目に並びました")).toBe("ok");
    expect(state("寒暖差は、最近5年のこの時季の156日のうち、小さい方から4番目です"), "同じ値の日がある").toBe("bad");
    expect(state("寒暖差は、最近5年のこの時季の中で、小さい方から5番目に並びました")).toBe("bad");
    expect(state("寒暖差は、最近5年のこの時季の中で、大きい方から150番目に並びました"), "10番目より下は言わない").toBe("bad");
  });
  it("記事の検査：1978年からの前後7日の順位を材料の値で確かめ、いつからかを略した文は落とす", () => {
    const state = (s: string) => laterOf(s, m).state;
    expect(state("最高は、1978年からの前後7日で高い方から4番目でした")).toBe("ok");
    expect(state("最高は、1978年からの前後7日で高い方から3番目でした")).toBe("bad");
    expect(state("最高は、1978年からの前後7日で高い方から4番目で、もっと高い日があったのは48年のうち2年です")).toBe("bad");
    expect(state("最高は、同じ時季で高い方から4番目でした")).toBe("bad");
    expect(state("最低は、1978年からの前後7日でいちばん高い値です"), "同じ値の日があるのに、並ぶと書いていない").toBe("bad");
    expect(state("最低は、1978年からの前後7日でいちばん高い値に並びました")).toBe("ok");
  });
  it("雨の、最近5年の前後30日の中の位置：割合と量を分けて出し、記事の文を材料で確かめる", () => {
    const fact = m.facts.find((f: Fact) => f.type === "rainRangeOf");
    // 作り物の 12/6 の雨は 6mm。表は 305 日のうち 42 日、真ん中の半分は 2〜20.25mm、上の 1 割は 39.75mm から
    expect(fact).toMatchObject({ ok: true, claim: { v: 6, 位置: ["最近5年の前後30日の、1mm以上の雨の日はおよそ7日に1日（305日のうち42日）", "最近5年の前後30日の雨の日の中では、真ん中あたりの量。雨の日の真ん中の半分は2〜20.3mm、多い方の1割は39.8mmより多い日"] } });
    expect(text).toContain('（rainRangeOf）：{"位置":["最近5年の前後30日の、1mm以上の雨の日はおよそ7日に1日');
    const state = (s: string) => laterOf(s, m).state;
    expect(state("最近5年の前後30日の雨の日の中では、真ん中あたりの量です")).toBe("ok");
    expect(state("最近5年の前後30日の雨の日の中では、とくに多い方の量です")).toBe("bad");
    expect(state("最近5年の前後30日の雨の日の中で、どの日よりも多い量です")).toBe("bad");
    expect(state("この時季の雨の日の中では、真ん中あたりの量です"), "いつの物かを略した").toBe("bad");
    expect(state("最近5年の前後30日の、1mm以上の雨の日は、およそ7日に1日です")).toBe("ok");
    expect(state("最近5年の前後30日の、1mm以上の雨の日は、およそ5日に1日です")).toBe("bad");
    expect(state("最近5年の前後30日の雨の日としては、ふつうの量です")).toBe("bad");
  });
  it("寒暖差・日照・湿りの、最近5年のこの時季の中の位置を材料に入れる（湿りは 24 時間の露点から）", async () => {
    const spread = m.facts.filter((f: Fact) => f.type === "seasonSpreadOf");
    expect(spread.map((f: { claim: { item: string; v: number; 位置: string } }) => [f.claim.item, f.claim.v, f.claim.位置])).toEqual([
      ["range", 10.6, "最近5年のこの時季の中では、真ん中あたり。この日 10.6℃、真ん中の半分は9.4〜12.3℃、8割の日は7.0〜12.8℃、155日の端は3.4と14.5℃"],
      ["sun", 5, "最近5年のこの時季の中では、真ん中あたり。この日 5.0時間、真ん中の半分は4.9〜9.0時間、8割の日は1.6〜9.6時間、155日の端は0.0と10.0時間"],
      ["dew", 5, "最近5年のこの時季の中では、真ん中あたり。この日 5.0℃、真ん中の半分は0.9〜6.6℃、8割の日は-1.0〜10.3℃、153日の端は-5.8と16.8℃"],
    ]);
    expect(text).toContain("空気の湿り（露点の一日の平均）の、最近5年のこの時季（同じ月日の前後15日）の中の位置（相手は表を作った5年の日で、今年のほかの日は入らない）（seasonSpreadOf）：");
  });
  it("記事の検査：寒暖差・日照・湿りの位置を材料の値で確かめる", () => {
    const claim = (item: string, v: number, place: unknown, zero: unknown = null) => ({ type: "seasonSpreadOf", ok: true, claim: { item, v, days: 155, place, zero } });
    const data = { ...m, facts: [claim("range", 3.2, { step: "lowest", middle: [9.2, 12.3], beyond: true }), claim("sun", 0, null, { n: 7, every: 22 }), claim("dew", 7.5, { step: "high", middle: [1.5, 7.4], beyond: false })] };
    const state = (s: string) => laterOf(s, data).state;
    expect(state("寒暖差は、最近5年のこの時季の中では、とくに小さい方です")).toBe("ok");
    expect(state("寒暖差は、最近5年のこの時季の中で、どの日よりも小さい値でした")).toBe("ok");
    expect(state("寒暖差は、最近5年のこの時季の中では、大きい方です")).toBe("bad");
    expect(state("寒暖差は、この時季の中では小さい方です"), "いつの物かを略した").toBe("bad");
    expect(state("寒暖差は、最近5年のこの時季の中では、ふつうです")).toBe("bad");
    expect(state("空気は、最近5年のこの時季の中では、湿った方です")).toBe("ok");
    expect(state("空気は、最近5年のこの時季の中では、とくに湿った方です")).toBe("bad");
    expect(state("空気は、最近5年のこの時季の中では、乾いた方です")).toBe("bad");
    expect(state("最近5年のこの時季の、日照が0時間の日は、およそ22日に1日です")).toBe("ok");
    expect(state("最近5年のこの時季の、日照が0時間の日は、およそ10日に1日です")).toBe("bad");
    expect(state("日照は、最近5年のこの時季の中では、短い方です"), "0 時間の日は割合で言う").toBe("bad");
    expect(state("寒暖差も日照も、最近5年のこの時季の中では小さい方です"), "1 文に 2 つは読めないので印").toBe("unread");
  });
  it("季節の始まり：この日に言えることだけを材料に出し、無い日は無いと書く", async () => {
    expect(fact("seasonFirstOf")).toMatchObject({ ok: true, claim: { 言えること: "この日に当たる物は無い" } });
    const none = await go(web((u) => (u.pathname === "/api/season-history" ? new Response("", { status: 404 }) : null)));
    expect(textOf(none)).toContain("（seasonFirstOf）：分からない（1978年からの表が取れていない）");
  });
  it("季節の始まり：材料の文（今年はじめて・今季（この冬）はじめて・はじめて3日続いた・何日ぶり）", () => {
    // 1978 年から、ふだんの日は最高 20・最低 10。書いた日だけ別の値
    const said = (date: string, over: Record<string, { max?: number; min?: number }>) => {
      const day = (year: number, start: 12 | 3 | 6 | 9, md: string) => { const o = over[dateIn(year, start, md)!]; return [md, o?.max ?? 20, o?.min ?? 10, 15, 0]; };
      const history = ([12, 3, 6, 9] as const).map((start) => ({ start, years: Array.from({ length: 50 }, (_, i) => 1977 + i).map((year) => ({ year, days: seasonGrid(start).filter((md) => dateIn(year, start, md)).map((md) => day(year, start, md)) })) }));
      const f = factsOf({ station: "47893", date, days: [], hours: [], fetchedAt: NOW, normals: null, history } as unknown as Parameters<typeof factsOf>[0]).find((x) => x.type === "seasonFirstOf")!;
      return (f as unknown as { claim: { 言えること: unknown } }).claim.言えること;
    };
    expect(said("2026-04-11", { "2026-04-11": { max: 27 } })).toEqual(["夏日（最高25℃以上）は、今年はじめて（1月1日から数えて）。1978年からの49年の中で、早い方から1番目"]);
    expect(said("2026-12-12", { "2026-12-10": { min: 4 }, "2026-12-11": { min: 4 }, "2026-12-12": { min: -1 } })).toEqual([
      "冬日（最低0℃未満）は、今季（この冬）はじめて（8月1日から数えて）。1978年からの49年の中で、早い方から1番目",
      "最低5℃未満の日が3日続いた。3日続いたのは、今季（この冬）はじめて",
    ]);
    expect(said("2026-12-08", { "2026-10-27": { max: 25 }, "2026-12-08": { max: 26.7 } })).toEqual(["夏日（最高25℃以上）は、42日ぶり（前は10月27日）"]);
    expect(said("2026-12-08", { "2026-11-25": { max: 25 }, "2026-12-08": { max: 26.7 } }), "13日ぶりは言わない").toBe("この日に当たる物は無い");
  });
  it("記事の検査：季節の始まりを材料の値で確かめる", () => {
    const line = (id: string, side: string, o: object) => ({ id, side, from: side === "cold" ? "2026-08-01" : "2026-01-01", hit: true, first: false, firstRun: false, ago: null, order: null, ...o });
    const at = (date: string, ...lines: object[]) => (s: string) => laterOf(s, { ...m, date, facts: [{ type: "seasonFirstOf", ok: true, claim: { lines } }] }).state;
    const winter = at("2026-12-20", line("winterDay", "cold", { first: true, order: { early: 7, late: 41, years: 49, same: 2, left: 0 } }), line("min5", "cold", { firstRun: true, ago: { days: 1, last: "2026-12-19" } }), line("summerDay", "warm", { hit: false, first: null, firstRun: null }));
    expect(winter("この冬はじめての冬日になりました")).toBe("ok");
    expect(winter("今年はじめての冬日になりました"), "寒い側は今季").toBe("bad");
    expect(winter("この冬はじめての冬日で、1978年からの49年の中で早い方から7番目です")).toBe("ok");
    expect(winter("この冬はじめての冬日で、1978年からの49年の中で早い方から3番目です")).toBe("bad");
    expect(winter("この冬はじめての冬日で、早い方から7番目です"), "いつからかを略した").toBe("bad");
    expect(winter("最低気温5℃未満の日が、今季はじめて3日続きました")).toBe("ok");
    expect(winter("最低気温が5℃を下回ったのは、今季はじめてです")).toBe("bad");
    expect(winter("今年はじめての夏日です"), "当てはまらない日").toBe("bad");
    const autumn = at("2026-11-21", line("min5", "cold", { first: true, order: { early: 22, late: 25, years: 49, same: 3, left: 0 } }), line("winterDay", "cold", { first: null }));
    expect(autumn("最低気温が5℃を下回ったのは、今季はじめてです")).toBe("ok");
    expect(autumn("最低気温が5℃を下回ったのは、この冬はじめてです"), "11 月").toBe("bad");
    expect(autumn("今季はじめての冬日です"), "期間に値の無い日がある").toBe("gap");
    const warm = at("2026-12-08", line("summerDay", "warm", { ago: { days: 42, last: "2026-10-27" } }));
    expect(warm("42日ぶりの夏日です")).toBe("ok");
    expect(warm("30日ぶりの夏日です")).toBe("bad");
  });
  it("月の中の順位に、3番目までなら上位の日付と値を添える。この時季の段には中心とふつうの幅を添え、続きの上限は同じ数なら出さない", () => {
    expect((fact("standing.rank@3") as unknown as { claim: { 上位: string[] } }).claim.上位[0]).toMatch(/^高い方から：2026\/12\/06 .*（この日）/);
    expect(text).toMatch(/（usualOf）：.*"中心":[-\d.]+,"ふつうの幅":\[/);
    expect(text).toMatch(/（streak\.dryDays、[^）]*）：\{"n":0/);
    expect(text).not.toMatch(/（streak\.dryDays、[^）]*）：\{[^}]*"most"/);
  });
  it("この月のここまでの日照の順位（same はこの日を入れた数）と、露点の一日の平均の前の日との差", () => {
    const base = (date: string, n: number, v: object) => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: {}, ...v }) as unknown as WeatherRow;
    const suns = [5, 2.1, 0, 7, 2.1, 2.1];
    const at = (dew: (h: number) => number | null) => factsOf({ station: "47893", date: DATE, days: suns.map((sun, i) => base(`2026-12-0${i + 1}`, i + 1, { max: 15, min: 5, rain: 0, sun })), hours: ["2026-12-05", DATE].flatMap((d, k) => Array.from({ length: 24 }, (_, i) => base(d, i + 1, { dew: k ? dew(i + 1) : 4 }))), fetchedAt: NOW, normals: null });
    const facts = at((h) => (h <= 12 ? 1 : 2));
    const sun = facts.find((f) => f.of.startsWith("日照時間の、この月")) as unknown as { claim: object };
    expect(sun.claim).toMatchObject({ n: 6, high: 3, low: 2, same: 3, 上位: ["長い方から：2026/12/04 7.0時間、2026/12/01 5.0時間、2026/12/02 2.1時間、2026/12/05 2.1時間、2026/12/06 2.1時間（この日）、2026/12/03 0.0時間", "短い方から：2026/12/03 0.0時間、2026/12/02 2.1時間、2026/12/05 2.1時間、2026/12/06 2.1時間（この日）、2026/12/01 5.0時間、2026/12/04 7.0時間"] });
    expect(facts.find((f) => f.type === "dewMeanOf")).toMatchObject({ ok: true, claim: { v: 1.5, before: 4, d: -2.5 } });
    expect(at((h) => (h === 3 ? null : 1)).find((f) => f.type === "dewMeanOf")).toMatchObject({ ok: false });
  });
  it("月の初めからの日数：材料の文と、記事の検査", () => {
    // 1978 年から、ふだんの日は最高 20・最低 10・雨 0。2026 年の 12/2・5・9 と、1990 年の 12/1〜3 だけ雨の日。12 月の表はこの年を持たない月もあるので、行は表から渡す
    const wet = new Set(["2026-12-02", "2026-12-05", "2026-12-09", "1990-12-01", "1990-12-02", "1990-12-03"]);
    const history = ([12, 3, 6, 9] as const).map((start) => ({ start, years: Array.from({ length: 50 }, (_, i) => 1977 + i).map((year) => ({ year, days: seasonGrid(start).filter((md) => dateIn(year, start, md)).map((md) => [md, 20, 10, 15, 0, wet.has(dateIn(year, start, md)!) ? 5 : 0]) })) }));
    const at = (date: string) => factsOf({ station: "47893", date, days: [], hours: [], fetchedAt: NOW, normals: null, history } as unknown as Parameters<typeof factsOf>[0]).filter((x) => x.type === "monthDaysOf") as unknown as { claim: { 言えること: unknown } }[];
    const facts = at("2026-12-10");
    expect(facts[0].claim.言えること).toEqual(["1mm以上の雨の日は、12月1日から10日までの10日間で3日（2・5・9日）。1978年からの49年の、12月1日からの10日間の中で、多い方から1番目に並ぶ（同じ数の年がほかに1年）", "近い10年（2016〜2025年）の、12月1日から10日までの10日間の1mm以上の雨の日の平均は0.0日"]);
    expect(facts[1].claim.言えること, "11 月は 1 日も無い").toBe("当てはまる日は無い");
    expect(at("2026-12-09")[0].claim.言えること, "9 日目は年どうしで言わない").toEqual(["1mm以上の雨の日は、12月1日から9日までの9日間で3日（2・5・9日）"]);
    const run = factsOf({ station: "47893", date: "2026-12-10", days: [], hours: [], fetchedAt: NOW, normals: null, history } as unknown as Parameters<typeof factsOf>[0]).filter((x) => x.type === "monthDryRunOf") as unknown as { claim: { 言えること: string } }[];
    expect(run[0].claim.言えること).toBe("12月1日から10日までの10日間で、1mm以上の雨の無い日がいちばん長く続いたのは3日（6〜8日）。この3日という長さは、1978年からの49年の、12月1日からの10日間のいちばん長い続きどうしを比べて、短い方から1番目。近い10年（2016〜2025年）の、12月1日から10日までの10日間のいちばん長い続きの平均は10.0日（およそ10日）");
    const state = (s: string, f: unknown = facts) => laterOf(s, { ...m, date: "2026-12-10", facts: f }).state;
    expect(state("12月は10日までの10日間に、1mm以上の雨の日が3日あり、1978年からの49年の同じ期間で多い方から1番目に並びます")).toBe("ok");
    expect(state("12月は10日までの10日間に、1mm以上の雨の日が4日あり、1978年からの49年の同じ期間で多い方から1番目に並びます")).toBe("bad");
    expect(state("12月の雨の日は、1978年からの49年の同じ期間で多い方から2番目に並びます")).toBe("bad");
    expect(state("12月の雨の日は、1978年からの49年の同じ期間でいちばん多くなりました"), "同じ数の年を書いていない").toBe("bad");
    expect(state("12月の雨の日は、1978年からの48年の同じ期間で多い方から1番目に並びます")).toBe("bad");
    expect(state("12月の雨の日は、1978年からの49年の同じ期間で少ない方から1番目です")).toBe("bad");
    expect(state("12月の雨の日は、1978年からの49年の同じ期間で多い方から1番目に並びます", at("2026-12-09")), "言う条件に届かない日").toBe("bad");
  });
  it("晴れが続く中で昼の風が北寄りに変わった日：露点の差を先に書き、期間つきの日数を添え、わけにしない", () => {
    const row = (date: string, n: number, direction: string, dew: number) => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: {}, weather: null, sun: n >= 8 && n <= 15 ? 1 : n >= 6 && n <= 19 ? 0 : null, rain: 0, wind: 2, direction, dew }) as unknown as WeatherRow;
    const at = (direction: string, dew: number) => factsOf({ station: "47893", date: DATE, days: [], hours: [...Array.from({ length: 24 }, (_, i) => row("2026-12-05", i + 1, "南", 5)), ...Array.from({ length: 24 }, (_, i) => row(DATE, i + 1, direction, dew))], fetchedAt: NOW, normals: null }).find((f) => f.type === "northDryOf") as unknown as { claim: { 言えること: string | string[] } };
    expect(at("北", 1.5).claim.言えること).toEqual([
      "晴れが続く中で、昼（11〜13時）の風が南から北へ、北寄りに変わった。昼（12〜15時）の露点の平均は5.0℃から1.5℃で、前の日より3.5℃低い",
      "高知の2016年1月〜2021年10月では、晴れが2日以上続く中で昼の風が北寄りに変わった日は、52日のうち33日で昼の露点が前の日より3℃以上下がった。ほかの晴れの続きの日は、608日のうち66日",
    ]);
    expect(at("北", 6).claim.言えること[0], "湿った日").toMatch(/前の日より1\.0℃高い$/);
    expect(at("西", 1.5).claim.言えること).toBe("昼の風は、北寄りに変わっていない");
  });
  it("10分ごとの表の続きと、最高・最低が出た時刻：始まりと終わりの時刻で書き、表が無い日は分からない", () => {
    const at = (i: number) => `${String(Math.floor(i / 6)).padStart(2, "0")}:${(i % 6) * 10 || "00"}`;
    const ten = Array.from({ length: 144 }, (_, i) => ({ time: at(i + 1), raw: { temp: "10.0", humidity: "50", rain: i === 5 ? "0.0" : i === 6 ? "0.5" : "--", sunMin: i < 40 || i > 100 ? "" : i === 60 ? "4" : i > 60 && i < 70 ? "10" : "0", direction: i < 80 ? "西" : i < 84 ? "北" : i === 84 ? "×" : "南南東" } }));
    const day = { date: DATE, n: 6, type: "actual", provider: "JMA", raw: {}, quality: {}, max: 15.6, min: 5 } as unknown as WeatherRow;
    const said = (x: Partial<Parameters<typeof factsOf>[0]>) =>
      Object.fromEntries((factsOf({ station: "47893", date: DATE, days: [day], hours: [], fetchedAt: NOW, normals: null, ...x }) as unknown as { type: string; of: string; ok: boolean; why?: string; claim?: { 言えること: string | string[] } }[])
        .filter((f) => /^(rainMarks|sunMarks|windRuns|edgeTime)Of$/.test(f.type)).map((f) => [f.type === "edgeTimeOf" ? f.of.slice(0, 4) : f.type, f.ok ? f.claim!.言えること : `×${f.why}`]));
    expect(said({ ten, times: { max: { at: "00:11" }, min: { at: "07:18" } } })).toEqual({
      rainMarksOf: ["10分ごとの144回のうち、雨の記録は2回（0.5mmに届かない雨1回・0.5mm以上1回）", "雨の記録が続いた所：00:50〜01:10（2回）", "0.5mm以上は01:00〜01:10のあいだの1回で、合わせて0.5mm"],
      sunMarksOf: ["日が差した10分は10回、合わせて94分", "日が差した所：10:00〜11:40（10回・94分）", "そのうち10分に足りなかった所：10:10までの10分は4分", "10分とも日が差した記録がいちばん長く続いた所：10:10〜11:40（9回）"],
      windRunsOf: ["同じ寄りの風が1時間以上続いた所：00:00〜13:20は西寄り（80回：西80）、14:10〜24:00は南寄り（59回：南南東59）", "1時間以上の続きに入らない10分（静穏を含む）：4回", "分からない（値が無い）10分が1回ある。続きはそこで切ってある"],
      最高気温: "最高気温15.6℃が出たのは00:11。気象庁の予報の最高気温の時間帯（9〜18時）の外",
      最低気温: "最低気温5.0℃が出たのは07:18。気象庁の予報の最低気温の時間帯（0〜9時）の中",
    });
    const none = "×10分ごとの表が取れていないか、144行そろっていない";
    const noTime = "×分までの時刻が無く、10分ごとの表にも日の値と同じ値が無い";
    expect(said({ ten: null, times: null })).toEqual({ rainMarksOf: none, sunMarksOf: none, windRunsOf: none, 最高気温: noTime, 最低気温: noTime });
  });
  it("夜の冷え方と、前の日の同じ時刻との差：時刻で書き、欠けた所は分からないと書く", () => {
    const row = (date: string, n: number, temp: number | null, weather: string) => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: {}, temp, dew: 5, weather }) as unknown as WeatherRow;
    const at = (gap: number | null) => {
      const hours = [...Array.from({ length: 24 }, (_, i) => row("2026-12-05", i + 1, i < 16 ? 12 : 17 - i / 2, "晴れ")), ...Array.from({ length: 24 }, (_, i) => row(DATE, i + 1, i + 1 === gap ? null : i < 9 ? 5 : i < 20 ? 12 : 13, i < 20 ? "曇" : "雨"))];
      const facts = factsOf({ station: "47893", date: DATE, days: [], hours, fetchedAt: NOW, normals: null }) as unknown as { type: string; claim: { 言えること: string[] } }[];
      return (type: string) => facts.filter((f) => f.type === type).map((f) => f.claim.言えること);
    };
    expect(at(null)("nightFallOf")).toEqual([[
      "前の日の17時9.0℃から24時5.5℃：3.5℃下がった",
      "この日の1〜9時の毎正時でいちばん低い値は5.0℃（1時・2時・3時・4時・5時・6時・7時・8時・9時）：前の日の24時より0.5℃低い。前の日の17時より4.0℃低い",
      "この日の17時12.0℃から24時13.0℃：1.0℃上がった",
      "17時から24時の8回の天気の記録：前の日は晴れ8回、この日はくもり4回・雨4回",
    ]]);
    expect(at(null)("hourDiffOf")).toEqual([
      ["前の日の同じ時刻より、24回のうち低い9回・高い8回・同じ7回", "時刻の順：前の日の同じ時刻より、1〜9時は7.0℃低い、10〜16時は同じ、17〜24時は3.0〜7.5℃高い", "差がいちばん大きい時刻：1時・2時・3時・4時・5時・6時・7時・8時・9時が7.0℃低い、24時が7.5℃高い"],
      ["前の日の同じ時刻より、24回のうち同じ24回", "時刻の順：前の日の同じ時刻より、1〜24時は同じ"],
    ]);
    expect(at(3)("nightFallOf")[0][1]).toBe("この日の1〜9時のいちばん低い値と、そこまでの下がり：分からない（値が無い時刻がある）");
    expect(at(3)("hourDiffOf")[0]).toEqual(["前の日の同じ時刻より、24回のうち低い8回・高い8回・同じ7回・分からない（値が無い）1回", "時刻の順：前の日の同じ時刻より、1〜2時は7.0℃低い、3時は分からない（値が無い）、4〜9時は7.0℃低い、10〜16時は同じ、17〜24時は3.0〜7.5℃高い"]);
    expect(at(17)("nightFallOf")[0][2]).toBe("この日の17時から24時：分からない（値が無い）");
  });
  it("体感温度の前の日との差：時間帯ごとに書き、要因は言えるときだけ。4つに分けた数は行に出さない", () => {
    const row = (date: string, n: number, wind: number | null) => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, humidity: 60, wind, sun: 0, rain: 0 }) as unknown as WeatherRow;
    const at = (gap: readonly number[], station = "47893") => {
      const hours = [...Array.from({ length: 24 }, (_, i) => row("2026-12-05", i + 1, 6)), ...Array.from({ length: 24 }, (_, i) => row(DATE, i + 1, gap.includes(i + 1) ? null : i < 6 ? 6 : 1.5))];
      return factsOf({ station, date: DATE, days: [], hours, fetchedAt: NOW, normals: null }).find((f) => f.type === "feelReasonOf") as unknown as { ok: boolean; why?: string; claim: { 言えること: string[] } };
    };
    const lines = at([]).claim.言えること;
    expect(lines).toHaveLength(7);
    expect(lines[0]).toBe("夜明け前（0〜6時）の体感温度：日なたも日かげも差が0.0℃（ほぼ同じ）");
    expect(lines[6]).toMatch(/^夜遅く（20〜24時）の体感温度：日なたも日かげも\d+\.\d℃高い（いちばん効いた要因は「風が弱まって」。平均気温はほぼ同じ）$/);
    expect(lines[3]).toMatch(/2日とも直射は無い$/);
    expect(at([21, 22, 23]).claim.言えること[6]).toBe("夜遅く（20〜24時）の体感温度：分からない（値がそろわないか、風速計が移った前と後）");
    expect(at([21]).claim.言えること[6]).toContain("（うち3時間分）");
    expect(at([], "47662")).toMatchObject({ ok: false, why: "高知だけ" });
    expect(factsOf({ station: "47893", date: DATE, days: [], hours: [], fetchedAt: NOW, normals: null }).find((f) => f.type === "feelReasonOf")).toMatchObject({ ok: false, why: "1時間ごとの値がそろう時間帯が無い" });
  });
  describe("一日の中の天気の移り変わり", () => {
    /** 1 字が 1 時間：晴・曇・雨（0.0mm）・大（雨 8.0mm）・雷（雷雨 8.0mm）・？（記録なし）。前の日の行も渡す。 */
    const skyFor = (pat: string) => {
      const row = (date: string, n: number, c: string) => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: {}, weather: { 晴: "晴れ", 曇: "曇", 雨: "雨", 大: "雨", 雷: "雷電" }[c], rain: c === "大" || c === "雷" ? 8 : 0 }) as unknown as WeatherRow;
      const hours = [...Array.from({ length: 24 }, (_, i) => row("2026-12-05", i + 1, "雨")), ...[...pat].map((c, i) => row(DATE, i + 1, c))];
      return factsOf({ station: "47893", date: DATE, days: [], hours, fetchedAt: NOW, normals: null }).find((f) => f.type === "skyFlowOf")!;
    };
    it("その日の 24 時間だけを、時刻の順に並べる。塊の中の短い雨・雷・弱い雨の印・変わり目を落とさない", () => {
      expect(skyFor(`${"晴".repeat(10)}曇${"曇".repeat(3)}雷大${"曇".repeat(4)}晴${"雨".repeat(3)}`)).toMatchObject({
        ok: true,
        claim: { form: "order", 形: "順に変わる", 並び: ["晴れ1〜10時", "くもり11〜20時（間に雨15〜16時、雷の記録15時）", "変わり目の晴れ21時", "雨22〜24時（0.5mm以上の1時間は無い）"] },
      });
    });
    it("記録の無い時刻があれば、形は分からないと書き、その時刻を並びに出す", () => {
      expect(skyFor(`${"晴".repeat(10)}？${"晴".repeat(13)}`)).toMatchObject({ claim: { 形: "分からない（記録の無い時刻がある）", 並び: ["晴れ1〜10時", "記録なし11時", "晴れ12〜24時"] } });
      expect(skyFor("？".repeat(24))).toMatchObject({ ok: false, why: "天気の記録が無い" });
    });
    it(".txt には形と並びだけを出す", () => {
      const line = text.split("\n").find((l) => l.includes("（skyFlowOf）"))!;
      expect(line).toContain('{"形":"一日同じ","並び":["くもり1〜24時"]}');
    });
  });
  describe("この月のここまでの割合と、いちばん多かった天気", () => {
    /** 12/1 からの並び。1 字が 1 日：晴＝晴れ・雨＝雨 10.0mm・小＝雨 9.9mm・無＝行が無い・概＝概況がまだ。11/30 は大雨（前の月は数えない）。 */
    const factsFor = (pat: string) => {
      const row = (date: string, rain: number, dayWeather?: string) => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, unpublished: [], max: 15, min: 5, rain, sun: 5, dayWeather }) as unknown as WeatherRow;
      const days = [...pat].flatMap((c, i) => (c === "無" ? [] : [row(`2026-12-${String(i + 1).padStart(2, "0")}`, c === "雨" ? 10 : c === "小" ? 9.9 : 0, c === "概" ? undefined : c === "晴" ? "晴後雨" : "雨")]));
      const facts = factsOf({ station: "47893", date: `2026-12-${String(pat.length).padStart(2, "0")}`, days: [row("2026-11-30", 80, "雨"), ...days], hours: [], fetchedAt: NOW, normals: null });
      return Object.fromEntries(["shareOf", "tallyKinds"].map((k) => [k, facts.find((f) => f.type === k)]));
    };
    it("月の初めの日から数える（前の月の日は入れない）。10.0mm は数え、9.9mm は数えない", () => {
      const f = factsFor("晴晴晴晴小雨雨晴");
      expect(f.shareOf).toMatchObject({ ok: true, from: "2026-12-01", claim: { n: 2, expected: 8, unknownDays: 0, among: 0.25, whole: { lo: 0.25, hi: 0.25 } }, said: ["10mm以上の雨の日は、この8日間では2日"] });
      expect(f.tallyKinds).toMatchObject({ ok: true, claim: { 晴れ: 5, くもり: 0, 雨: 3, 雪: 0, unknownDays: 0, expected: 8 }, said: ["この8日間でいちばん多かったのは、晴れの日（5日）"] });
    });
    it("欠けた日は「少なくとも」。いちばんが欠けた日で変わりうるときは、日数だけで文は無い", () => {
      const f = factsFor("晴晴晴晴無雨雨概");
      expect(f.shareOf).toMatchObject({ claim: { n: 2, expected: 8, unknownDays: 1 }, said: ["10mm以上の雨の日は、8日のうち少なくとも2日（1日は記録なし）（速報値を含む）"] }); // 概況がまだの日は確定前
      expect(f.tallyKinds).toMatchObject({ claim: { 晴れ: 4, 雨: 2, unknownDays: 2 } });
      expect(f.tallyKinds).not.toHaveProperty("said");
    });
    it("確定前の日があれば、速報値を含むと添える", () => {
      const days = ["2026-12-01", "2026-12-02"].map((date) => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, unpublished: [], max: 15, min: 5, rain: 12, sun: 5, dayWeather: "雨" }) as unknown as WeatherRow);
      const facts = factsOf({ station: "47893", date: "2026-12-02", days, hours: [], fetchedAt: Date.parse("2026-12-03T00:00:00Z"), normals: null });
      expect(facts.find((f) => f.type === "shareOf")).toMatchObject({ said: ["10mm以上の雨の日は、この2日間では2日（速報値を含む）"] });
    });
    it("月の初めの日は、割合の文を出さない。7 日より短ければ、いちばんを言わない", () => {
      expect(factsFor("雨").shareOf).toMatchObject({ claim: { n: 1, expected: 1 } });
      expect(factsFor("雨").shareOf).not.toHaveProperty("said");
      expect(factsFor("晴晴晴晴晴晴").tallyKinds).not.toHaveProperty("said");
    });
    it(".txt には言葉と日数だけを出し、割合の小数は出さない（数の照らしが何でも通さないように）", () => {
      const line = text.split("\n").find((l) => l.includes("（shareOf、12/1から）"))!;
      expect(line).toContain('言葉：10mm以上の雨の日は、この6日間では一度もありませんでした ／ {"n":0,"expected":6,"unknownDays":0}');
    });
  });
  it("分からない物は、わけを付けてそのまま出す", () => {
    expect(fact("seasonTempClaimOf")).toEqual({ type: "seasonTempClaimOf", of: "最高気温の、季節の中の位置", ok: false, why: "normalGap" });
    expect(text).toContain("（seasonTempClaimOf）：分からない（normalGap）");
  });
});

describe("予報とモデル", () => {
  it("前の日 17 時の気象庁の電文から、その日の分だけ。17 時の発表が無ければ、ほかの時刻で代えない", () => {
    expect(m.forecast).toMatchObject({ issuedAt: "2026-12-05T17:00+09:00", weather: "くもり　時々　雨", max: 20, min: 15, pop: [{ hour: 0, v: 10 }, { hour: 6, v: 16 }, { hour: 12, v: 22 }, { hour: 18, v: 28 }] });
    expect(m.forecast.threeHourly.temp.length).toBe(8);
    const place = { area: "390010", point: "74182" };
    expect(forecastOf({ ...HISTORY, issues: HISTORY.issues.filter((i) => i.issue_id === "asa") }, DATE, place)).toBeNull();
  });
  it("同じ時刻の発表に訂正があれば、訂正の値を使う（出し直しの並びも）", () => {
    const place = { area: "390010", point: "74182" };
    const issue = (issue_id: string, preferred: number) => ({ issue_id, kind: "VPFD51", issued_at: "2026-12-05T17:00:00+09:00", preferred });
    const h = { issues: [issue("1", 0), issue("2", 1), issue("shiromatz:x", 0)], entries: ["1", "2", "shiromatz:x"].map((id, i) => entry(id, "temp_max", 9, ["16", "17", "15"][i], "PT9H", "74182")) };
    expect([forecastOf(h, DATE, place).max, issuesOf(h, DATE, "2026-12-05", place).map((i: { max: string }) => i.max)]).toEqual([17, ["17"]]);
  });
  it("値の無い予報を 0℃・0% にしない。足りない時刻は、欠けの数に出る。本物の 0℃ は残す", () => {
    const place = { area: "390010", point: "74182" };
    const of = (value: string | null) => ({ ...HISTORY, entries: HISTORY.entries.map((e) => ((e.element === "temp" || e.element === "pop") && e.valid_from.slice(11, 13) === "06" ? { ...e, value } : e)) });
    for (const v of [null, ""]) {
      const f = forecastOf(of(v), DATE, place);
      expect([f.threeHourly.temp.map((x: { hour: number }) => x.hour), f.pop.length, issuesOf(of(v), DATE, "2026-12-05", place)[0].pop.length]).toEqual([[0, 3, 9, 12, 15, 18, 21], 3, 3]);
    }
    expect(forecastOf(of("0"), DATE, place).threeHourly.temp[2]).toEqual({ hour: 6, v: 0 });
  });
  it("モデルは 1〜24 時（24 時は次の日の 0 時）。値の無い欄は欠け", () => {
    expect(m.models.icon_global.temp).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(m.models.jma_gsm.radiation).toBeNull();
    expect(m.missing).toEqual([{ what: "モデルの計算 jma_gsm の radiation", why: "値が無い" }]);
    expect(modelOf({ hourly: { time: [] } }, DATE).temp).toBeNull();
  });
  it("モデルの取れる回数の上限に当たったら、続けて聞かず、欠けにして材料は作る", async () => {
    const w = web((u) => (u.host.includes("open-meteo") ? new Response("", { status: 429 }) : null));
    const x = await go(w);
    expect(w.asked.filter((u) => u.host.includes("open-meteo")).length).toBe(1);
    expect(x.models.icon_global).toBeNull();
    expect(x.missing.filter((y: { why: string }) => y.why.includes("429")).length).toBe(4);
    expect(textOf(x)).toContain("気温℃ icon_global 1〜24時: 取れていない");
  });
  const limited = () => web((u) => (u.host.includes("open-meteo") ? new Response("", { status: 429 }) : null));
  const askedMeteo = (w: ReturnType<typeof web>) => w.asked.filter((u) => u.host.includes("open-meteo")).length;
  it("上限に当たっても、前に作った材料があれば、その値と取った時刻を使う（欠けにしない）。別の日の材料は使わない", async () => {
    const w = limited();
    const x = await go(w, { prev: { ...m, madeAt: "2026-12-10T00:00+09:00" } });
    expect(askedMeteo(w), "続けて聞かない").toBe(1);
    expect(x.models).toEqual(m.models);
    expect(x.missing).toEqual(m.missing);
    const values = (t: string) => t.split("\n").filter((l) => !l.startsWith("出どころ："));
    expect(values(textOf(x))).toEqual(values(text));
    const at = m.sources.find((s: { what: string }) => s.what === "モデルの計算 icon_global").fetchedAt;
    expect(x.sources).toContainEqual({ what: "モデルの計算 icon_global（前に作った材料の値）", fetchedAt: at, credit: expect.stringContaining("Open-Meteo") });
    const other = await go(limited(), { prev: { ...m, date: "2026-12-05" } });
    expect(other.models.icon_global).toBeNull();
  });
  it("Open-Meteo から取れる日は、前の材料でなく、取った値を使う", async () => {
    const x = await go(web(), { prev: { ...m, models: { ...m.models, icon_global: { temp: Array(24).fill(-99) } } } });
    expect(x.models).toEqual(m.models);
  });
  it("棚にある日は、Open-Meteo に聞かない。棚が読めないときは聞く", async () => {
    const day = "2026-11-20";
    const q = new URL(`https://x.example/?models=x&hourly=${["temperature_2m", "precipitation", "cloud_cover", "shortwave_radiation"].map((f) => `${f}_previous_day1`).join(",")}`);
    const body = JSON.stringify(MODEL_JSON(q)).replaceAll(DATE, day).replaceAll("2026-12-07", "2026-11-21");
    const asked: string[] = [];
    const shelf = async (id: string, date: string) => (asked.push(`${id} ${date}`), Object.fromEntries(["jma_gsm", "ecmwf_ifs025", "gfs_global", "icon_global"].map((k) => [k, { at: Date.parse("2026-12-25T16:00:00Z"), body }])));
    const run = (date: string, w: ReturnType<typeof web>, o: object = {}) => materialOf(date, { appUrl: APP, now: NOW, get: w.get, archive, shelf, wait: async () => {}, ...o });
    const w = limited();
    const x = await run(day, w);
    expect([askedMeteo(w), asked]).toEqual([0, ["model-prev 2026-11-20"]]);
    expect(x.models.icon_global.temp).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(x.sources).toContainEqual({ what: "モデルの計算 icon_global（倉庫の棚）", fetchedAt: "2026-12-26T01:00+09:00", credit: expect.stringContaining("Open-Meteo") });
    // 月の終わりの日（24時の値が次の月）と、月の棚に無い新しい日は、1日ごとの棚から
    for (const d of ["2026-11-30", DATE]) {
      const other = limited();
      await run(d, other);
      expect([askedMeteo(other), asked.at(-1)]).toEqual([0, `model-days ${d}`]);
    }
    const broken = web();
    await run(day, broken, { shelf: async () => { throw new Error("棚が読めない"); } });
    expect(askedMeteo(broken)).toBe(4);
  });
  it("棚の tar から、モデルごとの中身を読む。その日の入った物が無ければ止まる", async () => {
    const { tar } = await load();
    const data = gzipSync("{}");
    const manifest = { day: "2026-11", part: 1, parts: 1, files: [{ key: "model-prev/47893/2026-11/icon_global.json.gz", takenAt: "2026-12-25T16:00:00Z", bytes: data.length, sha256: createHash("sha256").update("{}").digest("hex") }] };
    const whole = Buffer.from(tar([{ name: "manifest.json", data: Buffer.from(JSON.stringify(manifest)) }, { name: manifest.files[0].key, data }], NOW));
    const reader = { assets: async (tag: string) => (tag === "shelf-model-prev" ? [{ id: 1, name: "2026-11.tar" }] : null), whole: async () => whole };
    expect(await modelsFromShelf("model-prev", "2026-11-20", reader)).toEqual({ icon_global: { at: Date.parse("2026-12-25T16:00:00Z"), body: "{}" } });
    await expect(modelsFromShelf("model-prev", "2026-12-20", reader)).rejects.toThrow("棚 model-prev に 2026-12-20 が無い");
  });
  it("アプリの場所を渡さなければ、予報は欠け（材料は作る）", async () => {
    const x = await go(web(), { appUrl: "" });
    expect(x.forecast).toBeNull();
    expect(textOf(x)).toContain("予報(前日17時,気象庁)：取れていない");
  });
});

describe("高知の外と上空、手元にある物の欄", () => {
  const state = (x: any, id: string) => x.data.find((d: { id: string }) => d.id === id);
  it("周りの地点・上空・10分ごと・予報の出し直しを材料に入れる", () => {
    expect(m.neighbors.length).toBe(8);
    expect(m.neighbors[0]).toMatchObject({ name: "後免", wind: expect.arrayContaining([3.7]), sunTotal: 2.7 });
    expect(m.upper.length).toBe(6);
    expect(m.upper[0].levels).toEqual([{ hPa: 925, height: 800, temp: 7.1, humidity: 61, wind: 13.1, direction: "西" }, { hPa: 850, height: 1500, temp: 3.3, humidity: 62, wind: 14.1, direction: "北" }]);
    expect(m.ten).toMatchObject({ max: { v: 15.9, at: ["13:30"] }, pressureMin: { v: 1009.9 }, rain: { v: 1.5, first: "05:10", last: "05:10" } });
    expect(m.issues.map((i: { at: string }) => i.at)).toEqual(["2026-12-05T17:00", "2026-12-06T05:00"]);
    expect(m.issues[0].weather, "同じ発表が2つあれば、気象庁の電文").toBe("くもり　時々　雨");
    expect(text).toContain("\n周り 安芸（高知の東の海沿い）：");
    expect(text).toContain("日照の合計2.7時間");
  });
  it("周りの地点・上空の、前の日との差の行。その場所の名前を書いた文だけが数を使える", async () => {
    expect(m.neighborDiffs.map((n: { name: string }) => n.name)).toEqual(m.neighbors.map((n: { name: string }) => n.name));
    expect(m.upperDiffs.length).toBe(6);
    expect(text).toContain("\n周り 安芸（前の日と比べて）：気温は前の日の同じ時刻より低い0回・高い0回・同じ24回");
    expect(text).toContain("\n上空 潮岬 9時（この回 − 12時間前／この回 − 前の日の9時。露点は気温と湿度からの計算）：925hPa 気温(℃) 同じ／同じ");
    const nums = scopedNumbers("周り 後免（前の日と比べて）：14時が20.6℃低い\n上空 潮岬 9時（この回 − 12時間前）：850hPa 気温(℃) -9.1／-11.2");
    expect([nums("高知は").has(20.6), nums("後免は").has(20.6), nums("潮岬は").has(9.1)]).toEqual([false, true, true]);
    // 前の日の頁だけ取れなくても、この日の値は残り、欠けに書く
    const x = await go(web((u) => (u.pathname.endsWith("/hourly_a1.php") && u.searchParams.get("day") === "5" ? new Response("", { status: 404 }) : null)));
    expect([x.neighbors.length, x.neighborDiffs.length]).toEqual([8, 2]);
    expect(x.missing.map((v: { what: string }) => v.what)).toContain("周りの地点 後免 の前の日");
  });
  it("海面水温：その日の値と、最近5年・平年値との差（丸めた値どうし）。行は出すが、見た行を足すまで「使った」にしない", async () => {
    expect(m.sea).toEqual({ area: "土佐湾", date: DATE, temp: 22.5, quick: true, normal: 21.6, gap: 0.9, recent: { from: 2021, to: 2025, mean: 22.7, max: 23.3, min: 22, gap: -0.2 } });
    expect(text).toContain("\n海 土佐湾の海面水温（海域の平均で、1か所で測った値ではない。速報値）：12/6は22.5℃。その前の5年（2021〜2025年）の同じ日の平均22.7℃より0.2℃低い（5年の幅は22.0〜23.3℃）。平年値（1991〜2020年）21.6℃より0.9℃高い\n");
    expect(state(m, "sea-temp")).toMatchObject({ state: "unseen", when: expect.stringContaining("海の暖かさ") });
    expect(withNotes(m.data, "見た（高知の沖の海面水温）：12/6 は 22.5℃").find((d: { id: string }) => d.id === "sea-temp").state).toBe("used");
    // 気温の文と、「水温」と縮めた文に、海面水温の数は使えない
    const nums = scopedNumbers(text);
    expect([nums("高知の気温は22.7℃").has(22.7), nums("土佐湾の水温は22.7℃").has(22.7), nums("土佐湾の海面水温は22.7℃").has(22.7)]).toEqual([false, false, true]);
    const none = await go(web((u) => (u.pathname.endsWith("/area516.txt") ? new Response("", { status: 404 }) : null)));
    expect(none.sea).toBeNull();
    expect(state(none, "sea-temp").why).toContain("404");
    expect(textOf(none)).not.toContain("\n海 ");
  });
  it("海面水温：まだ出ていない日は、3日前までの値をその日付で。それより前しか無ければ断る。後の日は使わない", async () => {
    const p = await load(new URL("../scripts/lookback-material-parts.mjs", import.meta.url));
    expect(seaOf(SEA, SEA_STAT, "2026-12-05", p)).toMatchObject({ date: "2026-12-03", temp: 22.8, gap: 0.9 });
    expect(() => seaOf(SEA, SEA_STAT, "2026-12-02", p)).toThrow("値が無い");
    expect(() => seaOf(SEA, "", DATE, p)).toThrow("平年値が無い");
    // 2月29日は、5年の同じ日がそろわない
    expect(seaOf("2028,02,29,516,P, 17.00", "0000,02,29,516,16.50,-9999,-9999,-9999", "2028-02-29", p)).toMatchObject({ gap: 0.5, recent: null });
    expect(() => seaOf(SEA, SEA_STAT.replace("21.55", ""), DATE, p), "空欄を 0℃ と読まない").toThrow("平年値が無い");
    expect(() => seaOf(`${SEA}2026,12,06,516,P, 10.00\n`, SEA_STAT, DATE, p)).toThrow("2つある");
  });
  it("海面水温の5年は、記事の日より前の5年。いまの統計の表や、その日・後の年は使わない。1年でも欠ければ比べない", async () => {
    const p = await load(new URL("../scripts/lookback-material-parts.mjs", import.meta.url));
    const at = (from: number, vs: number[]) => vs.map((v, i) => `${from + i},12,26,516,R, ${v}`);
    const all = at(2017, [18, 18, 19, 19, 20, 21, 22, 23, 24]);
    // 外部レビュー（2026-12-27）の反例：2021〜25年の平均 22.0 と比べると、向きが逆になる
    const stat = "0000,12,26,516,19.00,22.00,24.00,20.00";
    const want = { temp: 21, recent: { from: 2017, to: 2021, mean: 18.8, max: 20, min: 18, gap: 2.2 } };
    expect(seaOf(all.join("\n"), stat, "2022-12-26", p)).toMatchObject(want);
    expect(seaOf([...all].reverse().join("\n"), stat, "2022-12-26", p), "行の順に頼らない").toMatchObject(want);
    expect(seaOf(all.slice(1).join("\n"), stat, "2022-12-26", p).recent).toBeNull();
  });
  it("極値の時刻は UTC から直し、日の値と違う物は出さない（夜の終わりのこまが控えに無い日）", () => {
    expect(timesOf(ARCHIVE, { max: 15.6, min: 5, gust: 10.9 })).toEqual({ max: { v: 15.6, at: "13:25" }, min: { v: 5, at: "07:38" }, gust: { v: 10.9, at: "14:18" } });
    expect(timesOf(ARCHIVE, { max: 15.6, min: 4.1, gust: 11 })).toMatchObject({ min: null, gust: null });
    expect(m.times.max).toEqual({ v: 15.6, at: "13:25" });
  });
  it("欄：使った・あるが見ていない・取れない。絵は、見て書いた行があれば使った", async () => {
    expect(["neighbors", "upper-air", "obs-10min", "overview", "forecast"].map((id) => state(m, id).state)).toEqual(Array(5).fill("used"));
    expect(state(m, "chart").state).toBe("unseen");
    expect(state(m, "radar").state).toBe("unseen");
    expect(state(m, "wind")).toMatchObject({ state: "none", why: expect.stringContaining("貯め始める前") });
    expect(withNotes(m.data, "雨雲（12時）：雨は無い").find((d: { id: string }) => d.id === "radar").state).toBe("used");
    expect(withNotes(m.data, "データ「雨雲（12時）：…」の行").find((d: { id: string }) => d.id === "radar").state).toBe("unseen");
    const x = await go(web((u) => (u.pathname.endsWith("/hourly_usp.php") ? new Response("", { status: 404 }) : null)), { archive: async () => { throw new Error("控えが読めない"); } });
    expect(state(x, "upper-air")).toMatchObject({ state: "fetch", why: expect.stringContaining("404") });
    expect(x.missing).toContainEqual({ what: "倉庫の控え", why: "控えが読めない" });
    expect(state(x, "overview").state).toBe("unseen");
  });
  it("出たときだけの物：出ていた物は、記事が見るまで「見ていない」。調べて無かった物は「使った」。控えが読めなければ、わけつき", async () => {
    expect(state(m, "warning")).toMatchObject({ state: "unseen", out: ["雷注意報"] });
    expect(["outlook", "typhoon"].map((id) => state(m, id).state)).toEqual(["used", "used"]);
    expect(text).toContain("警報 高知市に出ていた警報・注意報：雷注意報（前の日から、日の終わりも続く）");
    expect(text).toContain("警報・注意報と気象防災速報（この日に出ていた：雷注意報。");
    const x = await go(web(), { archive: async () => new Map([...ARCHIVE].filter(([k]) => !/_VPF/.test(k))) });
    expect(state(x, "warning")).toMatchObject({ state: "unseen", why: "その日の控えが、まだ読めない" });
  });
  it("その日の17時を過ぎた発表と、おとといの発表は、出し直しに入れない", () => {
    const at = (issued_at: string, issue_id: string) => ({ issue_id, kind: "VPFD51", issued_at });
    const h = { issues: [at("2026-12-05T11:00:00+09:00", "a"), at("2026-12-06T17:00:00+09:00", "b"), at("2026-12-06T18:00:00+09:00", "c")], entries: ["a", "b", "c"].map((id) => entry(id, "weather_text", 0, id, "P1D")) };
    expect(issuesOf(h, DATE, "2026-12-05", { area: "390010", point: "74182" }).map((i: { weather: string }) => i.weather)).toEqual(["b"]);
  });
  it("書き写した行（概況・10分ごと）は残し、取った物と違えば言う", () => {
    const raw = { overviews: [{ at: "2026-12-06T04:40", text: "高知県は、 ６日は曇り、雨の降る所があるでしょう。" }], ten: [{ time: "04:20", temp: 11.2, humidity: 95 }] };
    const notes = "天気概況（04:40）：「6日は曇り、雨の降る所がある」\n10分ごと（04:20）：湿度95%、気温11.2℃\n天気図（09時）：前線は南";
    expect(chartOf(`気温：1\n${notes}\nデータ 使った：x`)).toBe(notes);
    expect(wrongCopies(notes, raw)).toEqual([]);
    const why = (line: string, r: object = raw) => wrongCopies(line, r)[0]?.split("：").at(-1);
    expect(why("天気概況（04:40）：「6日は晴れ」")).toBe("発表の文と違う");
    expect(why("天気概況（05:40）：「6日は曇り」")).toBe("05:40 の発表は無い");
    expect(why("天気概況（4時40分）：「6日は曇り」")).toBe("時刻は（04:40）の形で書く");
    expect(why("天気概況（04:40）：「6日は曇り」", { overviews: null, ten: null })).toBe("概況の文が取れていないので、照らせない");
    expect(why("10分ごと（04:20）：湿度96%")).toBe("その時刻の値と違う");
  });
  it("天気図の印：経緯線が合わない絵は断る。印つきの絵は高知の所に赤い丸", () => {
    expect(chartFit(decodePng(CHART_PNG))).toBeGreaterThan(0.9);
    expect(() => markedChart(encodePng(plain(600, 581)))).toThrow("天気図の形が変わった");
    expect(() => markedChart(encodePng(plain(500, 500)))).toThrow("天気図の形が変わった");
    // 2 画素ずれただけでも断る（12/26、8 画素ずれた印が前の線 0.35 を通っていた）
    const whole = decodePng(CHART_PNG);
    const moved = plain(600, 581);
    whole.px.copy(moved.px, 2 * 600 * 4, 0, 579 * 600 * 4);
    expect(() => markedChart(encodePng(moved))).toThrow("天気図の形が変わった");
    const im = decodePng(markedChart(CHART_PNG));
    const [x, y] = chartXY(33.567, 133.548).map((v: number, i: number) => Math.round((v + 0.5 - [170, 170][i]) * 4));
    const near = Array.from({ length: 5 }, (_, i) => im.px.subarray((y * im.w + x + 9 + i) * 4, (y * im.w + x + 9 + i) * 4 + 3).join());
    expect(near).toContain("230,0,0");
  });
  it("天気図の位置：気象庁の絵で経緯線が交わる所の画素と、1 画素まで合う", () => {
    for (const [lat, lon, x, y] of CROSSES) {
      const [a, b] = chartXY(lat, lon);
      expect(Math.hypot(a - x, b - y), `${lat}N ${lon}E`).toBeLessThan(1);
    }
  });
  it("雨雲の並べ絵：絵の無い時刻は、雨の無い時刻と違う絵になる", () => {
    const tiles = [{ z: 8, x: 222, y: 102 }];
    const sheet = (body: Buffer | null) => radarSheet([{ hour: 1, tiles: body ? [{ ...tiles[0], body }] : [] }], tiles, { rings: [] });
    const dry = encodePng({ w: 256, h: 256, px: Buffer.alloc(256 * 256 * 4, 250) });
    expect(sheet(null).equals(sheet(dry))).toBe(false);
  });
});

describe("雨雲の絵の置き場", () => {
  it("月の変わり目でも、貯めた側と同じ名前で探す（12/1 の 1〜8 時と、11/30 の 24 時は、世界時ではまだ 11 月）", async () => {
    const asked: string[] = [];
    const page = async (u: string) => (asked.push(new URL(u).pathname), TILE_PNG);
    const opt = { p: await load(new URL("../scripts/lookback-material-parts.mjs", import.meta.url)), appUrl: APP, page, coast: JSON.parse(readFileSync("public/data/coast-japan.json", "utf8")), note: () => {} };
    for (const d of ["2026-12-01", "2026-11-30"]) await radarOf(d, mkdtempSync(join(tmpdir(), "radar-")), opt);
    expect(asked).toContain("/api/radar-file/radar/hrpns/2026-12/20261130160000/8/222/102.png");
    expect(asked).toContain("/api/radar-file/radar/hrpns/2026-12/20261130150000/8/222/102.png");
    expect(asked).toContain("/api/radar-file/radar/hrpns/2026-11/20261130140000/8/222/102.png");
  });
  it("壊れた時刻だけを「絵が無い」にし、わけを残す", async () => {
    const notes: string[] = [];
    const page = async (u: string) => (u.includes("20261205160000") ? Buffer.from("x") : TILE_PNG);
    const got = await radarOf(DATE, mkdtempSync(join(tmpdir(), "radar-")), { p: await load(new URL("../scripts/lookback-material-parts.mjs", import.meta.url)), appUrl: APP, page, coast: JSON.parse(readFileSync("public/data/coast-japan.json", "utf8")), note: (s: string) => notes.push(s) });
    expect(got.hours).toHaveLength(23);
    expect(got.read.hours[0]).toEqual({ hour: 1, none: true });
    expect(notes).toEqual(["1時：PNG ではない"]);
  });
});

describe("書き出す", () => {
  const files = (dir: string): string[] => readdirSync(dir, { recursive: true, withFileTypes: true }).flatMap((f) => (f.isFile() ? [readFileSync(join(f.parentPath, f.name), "utf8")] : []));
  it("アプリの URL は、材料にも、残した物にも、ログにも出ない。もうある材料は上書きせず、作り直しでも天気図の行を残す", async () => {
    const root = mkdtempSync(join(tmpdir(), "material-"));
    const out = join(root, "materials");
    const cache = mkdtempSync(join(tmpdir(), "material-cache-"));
    const logs: string[] = [];
    const w = web((u) => (u.pathname === "/api/normals" ? new Response("", { status: 404 }) : null));
    const look = mkdtempSync(join(tmpdir(), "material-look-"));
    const args = [DATE, "--out", out, "--cache", cache, "--look", look];
    const o = { env: { WN_APP_URL: APP }, log: (s: string) => logs.push(s), now: NOW, get: w.get, archive, shelf: noShelf, wait: async () => {} };
    await main(args, o);
    expect(logs.join()).toContain("日ごとの平年値：取れない（HTTP 404）");
    for (const s of [...files(out), ...files(cache), ...files(look), ...logs]) expect(s).not.toContain("himitsu");
    expect(readdirSync(look).filter((f) => f.endsWith(".png")).length, "天気図 7 枚と印つき 7 枚、雨雲 3 枚、雨の量 3 枚").toBe(20);
    // 気象庁の原本の文は、役に見せる 1 枚だけ。リポジトリに入る材料には入れない
    const sheet = readFileSync(join(look, "miru.md"), "utf8");
    expect(sheet.indexOf("一つ目")).toBeLessThan(sheet.indexOf("二つ目"));
    for (const s of files(out)) expect(s).not.toContain("ひみつの概況");
    expect(sheet).toContain("\n| 04:20 |");
    await expect(main([...args.slice(0, -1), "scripts/x", "--again"], o)).rejects.toThrow();
    await expect(main(args, o)).rejects.toThrow("もうある");
    const txt = join(out, "2026/12", `${DATE}.txt`);
    writeFileSync(txt, `${readFileSync(txt, "utf8")}天気図（09時）：前線が南岸にのびる。\n`);
    // 記事は、前の材料（最高気温が違う）で書いてある
    const json = join(out, "2026/12", `${DATE}.json`);
    const old = JSON.parse(readFileSync(json, "utf8"));
    expect(old.changed).toBeUndefined();
    writeFileSync(json, JSON.stringify({ ...old, day: { ...old.day, max: 1 } }));
    mkdirSync(join(root, "articles/2026/12"), { recursive: true });
    writeFileSync(join(root, "articles/2026/12", `${DATE}.json`), "{}");
    const before = w.asked.length;
    await main([...args, "--again"], o);
    expect(w.asked.slice(before).map((u) => u.pathname), "残した物は取り直さない").toEqual(["/api/normals"]);
    expect(chartOf(readFileSync(txt, "utf8"))).toBe("天気図（09時）：前線が南岸にのびる。");
    expect(JSON.parse(readFileSync(json, "utf8")).changed.what, "記事を書いたあとに値が変わった").toEqual(["一日の値"]);
  });
  it("記事の検査が、毎時の列と予報の言葉を読める", () => {
    const a = { date: DATE, view: "時間：x", title: ["a", "b"], hero: ["", "", "", ""], lead: "湿度と気圧と露点と風の雨", s: [], yo: { lead: "予報は「くもり時々雨」" }, end: "", calc: [], rows: ["hum", "pres", "dew", "wind"] };
    const fails = checkArticle(a, text).fail.map((f: { rule: string }) => f.rule);
    expect(fails).not.toContain("図");
    expect(fails).not.toContain("引用");
  });
});
