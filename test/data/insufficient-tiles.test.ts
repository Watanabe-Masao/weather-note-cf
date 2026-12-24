// @vitest-environment jsdom
// 資料不足（気象庁の表の「]」）の値は、日ごと・比べるの札と日のまとめの表のどの項目でも「]」を添える（DS-10、2026-12-24 渡辺さん）。
// 札は「資料不足」と言い、棒・輪・割合にしない。前は最高・最低・雨だけで、2023/3/2 の日照は印なしの「1.7 h・昼の 15%」だった。
import { describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { day, STATION } from "../support/stage2Examples";

vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: true }) }));
Object.defineProperty(Element.prototype, "clientWidth", { configurable: true, get: () => 135 }); // jsdom は幅を測らない（図は幅があるときだけ描く）
const { DayTiles } = await import("../../src/ui/day/DayTiles");
const { GlanceTiles } = await import("../../src/ui/DayGlance");
const { DaySummaryCard } = await import("../../src/ui/DaySummaryCard");

const D = "2023-03-02";
const base = { ...day(D, "actual", 13.3, 4.6, 0, { sun: 1.7, wind: 2.3, windMax: 5.6, gust: 9.8, humidity: 55 }), temp: 9.9 } as unknown as WeatherRow;
const ins = (...ks: string[]) => ({ ...base, quality: Object.fromEntries(ks.map((k) => [k, "insufficient"])) }) as unknown as WeatherRow;
const at = (row: WeatherRow) => ({ store: storeWith(FIXED, { [D]: row }), row, station: STATION, date: D, today: "2026-12-24" });
/** 日ごとの札 1 枚：文字と、図の中の塗った棒・枠の棒・輪の数。 */
const card = (row: WeatherRow, label: string) =>
  JSON.parse(
    renderPart(DayTiles, { ...at(row), item: "temp", onPick: () => undefined }, null, (b) => {
      const c = [...b.querySelectorAll(".fact")].find((x) => x.querySelector(".fact-head")?.textContent === label)!;
      const n = (q: string) => c.querySelectorAll(q).length;
      return JSON.stringify({ v: c.querySelector(".fact-v")?.textContent, basis: c.querySelector(".fact-basis")?.textContent, bar: n("rect[data-bar=target]"), frame: n("rect[data-bar=compare]"), ring: n("[data-share]") });
    }),
  ) as { v: string; basis: string; bar: number; frame: number; ring: number };
const glance = (row: WeatherRow) => renderPart(GlanceTiles, at(row));

describe("日ごとの札：資料不足", () => {
  it("日照：「1.7]」と「資料不足」。昼の割合と棒は出さない", () => {
    expect(card(ins("sun"), "日照")).toMatchObject({ v: "1.7]h", basis: "資料不足右端＝昼の長さ", bar: 0 });
    expect(card(base, "日照")).toMatchObject({ v: "1.7h", basis: "昼の 15%右端＝昼の長さ", bar: 1 });
  });
  it("風：平均と最大は別々に見る", () => {
    expect(card(ins("wind"), "風")).toMatchObject({ v: "2.3]m/s", basis: "資料不足・枠＝最大 5.6", bar: 0, frame: 1 });
    expect(card(ins("windMax"), "風")).toMatchObject({ v: "2.3m/s", basis: "資料不足・枠＝最大 5.6]", bar: 1, frame: 0 });
    expect(card(base, "風")).toMatchObject({ v: "2.3m/s", basis: "枠＝最大 5.6", bar: 1, frame: 1 });
  });
  it("湿度：輪を塗らない", () => {
    expect(card(ins("humidity"), "湿度")).toMatchObject({ v: "55]%", basis: "1日の平均資料不足", ring: 0 });
    expect(card(base, "湿度")).toMatchObject({ v: "55%", basis: "1日の平均", ring: 1 });
  });
  it("平均気温（最低の札の根拠）", () => {
    expect(card(ins("temp"), "最低").basis).toContain("平均 9.9]℃");
    expect(card(base, "最低").basis).toContain("平均 9.9℃");
  });
});

describe("比べるの概要の札：資料不足", () => {
  it("日照・風・湿度・平均気温に「]」と「資料不足」", () => {
    expect(glance(ins("sun"))).toMatch(/日照 資料不足 1\.7\] ?h/);
    expect(glance(ins("wind"))).toMatch(/風 資料不足 2\.3\] ?m\/s/);
    expect(glance(ins("windMax"))).toMatch(/風 資料不足 2\.3 ?m\/s/);
    expect(glance(ins("humidity"))).toMatch(/湿度 資料不足 55\] ?%/);
    expect(glance(ins("temp"))).toMatch(/平均 9\.9\] ?℃/);
  });
  it("対照：資料不足が無ければ、印も「資料不足」も無い", () => {
    expect(glance(base)).toMatch(/日照 昼の 15% 1\.7 ?h/);
    expect(glance(base)).not.toMatch(/\]|資料不足/);
  });
  const drawn = (row: WeatherRow) => renderPart(GlanceTiles, at(row), null, (b) => `${b.querySelectorAll(".dg-ring circle[stroke-dasharray]").length}/${b.querySelectorAll(".dg-mean").length}`);
  it("最大風速の棒にもしない", () => {
    const label = (row: WeatherRow) => renderPart(GlanceTiles, at(row), null, (b) => b.querySelector(".dg-bar[aria-label^=最大風速]")!.getAttribute("aria-label")!.slice(0, 8));
    expect(label(base)).toBe("最大風速 5.6");
    expect(label(ins("windMax"))).toMatch(/^最大風速 —/);
  });
  it("輪と平均の印にもしない", () => {
    expect(drawn(base)).toBe("2/1");
    expect(drawn(ins("sun", "humidity", "temp"))).toBe("0/0");
  });
});

it("日のまとめの表：日照・平均風速・最大風速・最大瞬間に「]」", () => {
  const rows = { [D]: ins("sun", "wind", "windMax", "gust"), "2022-03-03": { ...base, date: "2022-03-03" } as WeatherRow };
  const text = renderPart(DaySummaryCard, { store: storeWith(FIXED, rows), station: STATION, ask: { date: D, other: "2022-03-03" }, typhoons: [] as never, onClose: () => undefined });
  for (const t of [/日照h 1\.7\] 1\.7 —/, /平均風速m\/s 2\.3\] 2\.3 —/, /最大風速m\/s 5\.6\] 5\.6 —/, /最大瞬間m\/s 9\.8\] 9\.8 —/]) expect(text).toMatch(t);
});
