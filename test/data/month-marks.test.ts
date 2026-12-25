// 月・年の概要の欠けのある値（WPE M6 Phase 7 P5c-1、集計の契約 Q2・Q7・2-5、見せ方は案 A：12/9 渡辺さん）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../../src/data/store";
import { cmpOf } from "../../src/monthWire";
import { diffDays, overTag, pairsOf, shownOf, statsOf } from "../../src/monthStats";
import { PairNote, Tile } from "../../src/ui/month/MonthTile";
import { pairShown } from "../support/signedText";

const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const row = (d: string, o: Partial<WeatherRow> = {}) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 20, min: 10, rain: 2, sun: 5, ...o }) as WeatherRow;
const storeOf = (rows: Record<string, WeatherRow | null>) =>
  ({ getDay: (_s: string, d: string) => ({ row: rows[d] ?? null, kind: "fixed", fetchedAt: Date.parse("2026-12-05T00:00:00Z") }), getHours: () => ({ state: "empty", rows: [] }) }) as unknown as WeatherStore;
const month = (missing: string[], o: (d: string) => Partial<WeatherRow> = () => ({})) => statsOf(storeOf(Object.fromEntries(days.map((d) => [d, missing.includes(d) ? null : row(d, o(d))]))), "47893", days);
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("欠けのある月の値の印（P5c-1）", () => {
  const full = month([]);
  const three = month(["2026-11-12", "2026-11-13", "2026-11-14"]);
  const four = month(["2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15"]);
  it("そろった月は印が無く、今までどおり", () => {
    expect([full.rain, full.rainDays, full.q]).toEqual([60, 30, {}]);
    expect([shownOf(full, "rain", 0, "mm"), shownOf(full, "rainDays", 0, "日"), overTag(full, "temp")]).toEqual(["60mm", "30日", null]);
  });
  it("欠けた日があれば、合計と日数は下限（「少なくとも」）。差・言葉・AI には使わない", () => {
    expect([three.rain, three.rainDays, three.q.rain, three.q.rainDays]).toEqual([54, 27, { lower: true }, { lower: true }]);
    expect([shownOf(three, "rain", 0, "mm"), shownOf(three, "rainDays", 0, "日")]).toEqual(["少なくとも 54mm", "少なくとも 27日"]);
    expect([cmpOf(three, "rain"), diffDays(three, full, "rainDays")]).toEqual([null, "—"]);
  });
  it("平均：欠けが予定の日数の 10% まで（30 日なら 3 日）は札なし。超えたら値は出して札「30日中26日の平均」（W-01）、差には使わない（Q7 の B2）", () => {
    expect([three.temp, overTag(three, "temp"), cmpOf(three, "temp")]).toEqual([15, null, 15]);
    expect([four.temp, overTag(four, "temp"), cmpOf(four, "temp")]).toEqual([15, "30日中26日の平均", null]);
  });
  it("下限が 0 なら「—」（無かったと読めるため）。真夏日のような 0 になりやすい日数も同じ", () => {
    const dry = month(["2026-11-12"], () => ({ rain: 0 }));
    expect([dry.rain, shownOf(dry, "rain", 0, "mm"), shownOf(dry, "hot30", 0, "日")]).toEqual([0, "—", "—"]);
    expect([shownOf(full, "hot30", 0, "日")]).toEqual(["0日"]);
  });
  it("タイル：下限は「少なくとも」、札は値の下、前年の差はどちらかに印があれば「—」", () => {
    const tile = (a: typeof full, k: "temp" | "rain") => text(renderToStaticMarkup(createElement(Tile, { name: "x", a, b: full, k, unit: "u", digits: 0, color: "#000" })));
    expect(tile(full, "rain")).toBe("x 60 u 前年 ±0");
    expect(tile(three, "rain")).toBe("x 少なくとも 54 u 前年 —");
    expect(tile(four, "temp")).toBe("x 15 u 30日中26日の平均 前年 —");
  });
});

describe("選んだ日だけの集計（P5c-1 の直し）：予定の日は選んだ日（間の日を欠けと数えない）", () => {
  const store = storeOf(Object.fromEntries(days.map((d) => [d, row(d)])));
  const sat = ["2026-11-07", "2026-11-14", "2026-11-21", "2026-11-28"];
  it("土曜日だけを選んでも、そろっていれば印は無い", () => {
    const s = statsOf(store, "47893", sat);
    expect([s.temp, s.rain, s.rainDays, s.q]).toEqual([15, 8, 4, {}]);
  });
  it("選んだ日の中に欠けがあれば、その日だけが欠け（4 日中 3 日）", () => {
    const s = statsOf(storeOf(Object.fromEntries(days.map((d) => [d, d === "2026-11-14" ? null : row(d)]))), "47893", sat);
    expect([s.rain, s.q.rain, overTag(s, "temp")]).toEqual([6, { lower: true }, "4日中3日の平均"]);
  });
});

describe("前年との差は組でそろえて（P5c-2、集計の契約 Q8）", () => {
  const prev = days.map((d) => `2025-${d.slice(5)}`);
  const both = (missingA: string[], missingB: string[], o: (d: string) => Partial<WeatherRow> = () => ({})) =>
    storeOf({ ...Object.fromEntries(days.map((d) => [d, missingA.includes(d) ? null : row(d, o(d))])), ...Object.fromEntries(prev.map((d) => [d, missingB.includes(d) ? null : row(d)])) });
  it("今年の雨が 3 日欠けても、前年の同じ 3 日を外した 27 日で差を出す（下限の合計でも差は出る）", () => {
    const st = both(["2026-11-12", "2026-11-13", "2026-11-14"], [], () => ({ rain: 3 }));
    const p = pairsOf(st, "47893", days, prev);
    expect(p.rain).toMatchObject({ a: 81, b: 54, d: 27, pairs: 27, expected: 30 });
    expect([pairShown(p.rain, "mm"), pairShown(p.rainDays, 0)]).toEqual(["+27.0（27日で）", "±0（27日で）"]);
  });
  it("欠けた組が 10% を超えたら差は「—」", () => {
    const p = pairsOf(both(["2026-11-01", "2026-11-02"], ["2025-11-20", "2025-11-21"]), "47893", days, prev);
    expect([p.temp, pairShown(p.temp, "℃")]).toEqual([null, "—"]);
  });
  it("タイルは組の差と「（N日で）」。注記に、組で比べた項目と日数", () => {
    const st = both(["2026-11-12"], []);
    const a = statsOf(st, "47893", days);
    const b = statsOf(st, "47893", prev);
    const p = pairsOf(st, "47893", days, prev);
    const tile = text(renderToStaticMarkup(createElement(Tile, { name: "x", a, b, k: "rain", unit: "mm", digits: 0, color: "#000", pair: p.rain })));
    expect(tile).toBe("x 少なくとも 58 mm 前年 ±0（29日で）");
    const note = text(renderToStaticMarkup(createElement(PairNote, { pairs: p, keys: ["temp", "rain"] })));
    expect(note).toBe("前年との差は、両方の年に値のある日どうしで比べています（平均気温 29 日・降水の合計 29 日／30 日）。");
    expect(renderToStaticMarkup(createElement(PairNote, { pairs: pairsOf(both([], []), "47893", days, prev), keys: ["temp"] }))).toBe("");
  });
});

describe("タイルの前年の差は、タイルの値と同じ桁（12/9 渡辺さん：雨 100mm に「前年 +99.5」と出ていた）", () => {
  const prev = days.map((d) => `2025-${d.slice(5)}`);
  it("雨（整数）は整数の差、気温（小数 1 桁）は小数 1 桁の差", () => {
    const st = storeOf({ ...Object.fromEntries(days.map((d, i) => [d, row(d, { rain: i === 0 ? 99.9 : 0, temp: 15.04 })])), ...Object.fromEntries(prev.map((d, i) => [d, row(d, { rain: i === 0 ? 0.4 : 0, temp: 14.0 })])) });
    const [a, b, p] = [statsOf(st, "47893", days), statsOf(st, "47893", prev), pairsOf(st, "47893", days, prev)];
    const tile = (k: "rain" | "temp", digits: number) => text(renderToStaticMarkup(createElement(Tile, { name: "x", a, b, k, unit: "u", digits, color: "#000", pair: p[k] })));
    expect(tile("rain", 0)).toBe("x 100 u 前年 +100");
    expect(tile("temp", 1)).toBe("x 15.0 u 前年 +1.0");
  });
});
