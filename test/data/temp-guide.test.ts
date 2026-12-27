// @vitest-environment jsdom
// ひと目の気温のグラフの補助線（12/27 渡辺さん）：［最高｜最低｜平均］で選んでいる値の高さに 1 本。名前と値は上の気温の札と同じ。答えは手で書いた。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { overlayObserved } from "../../src/data/observed";
import { guideLabelSpot, labelWidth } from "../../src/ui/glanceLine";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";

vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: false }) }));
const { DayGlance } = await import("../../src/ui/DayGlance");

const ST = "47893";
const TODAY = "2026-12-13";
const PAST = "2026-12-10";
const R = (date: string, type: "actual" | "forecast", o: Record<string, unknown> = {}) =>
  ({ date, n: +date.slice(8), type, provider: "JMA", raw: {}, quality: {}, max: 15, min: 5, temp: 10, rain: 0, sun: 4, ...o }) as unknown as WeatherRow;
const hour = (date: string, n: number, temp: number) => ({ ...R(date, "actual"), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;

const seen = [hour(TODAY, 9, 12), hour(TODAY, 10, 14), hour(TODAY, 13, 20)];
const storeOf = (past: Record<string, unknown> = {}) => {
  const rows: Record<string, WeatherRow> = {};
  for (let i = 0; i < 40; i++) {
    const d = addDays("2026-11-20", i);
    rows[d] = R(d, d >= TODAY ? "forecast" : "actual");
  }
  rows[TODAY] = overlayObserved(R(TODAY, "forecast"), seen)!;
  rows[PAST] = R(PAST, "actual", past);
  return storeWith(FIXED, rows, { [TODAY]: seen, [PAST]: [hour(PAST, 5, 6), hour(PAST, 6, 5.5), hour(PAST, 14, 14.5)] });
};
const click = (name: string) => (b: HTMLElement) => ([...b.querySelectorAll(".dg-pick button")].find((x) => x.textContent?.trim() === name) as HTMLElement).click();
const show = (date: string, name: string, past?: Record<string, unknown>) =>
  renderPart(DayGlance as never, { store: storeOf(past), station: ST, date, today: TODAY, kind: "weekly" } as never, click(name), (b) => {
    const page = b.querySelector('.dg-page[aria-hidden="false"]')!;
    const gs = [...page.querySelectorAll("[data-guide]")];
    const ticks = [...page.querySelectorAll(".chart-grid")].map((l) => l.nextElementSibling?.textContent).join("/");
    return `${gs.map((g) => g.textContent).join("・") || "線なし"}｜${ticks}`;
  });

describe("気温のグラフの補助線", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T14:00:00+09:00`));
  });
  afterEach(() => vi.useRealTimers());

  it("今日：観測に替わった最高は「ここまでの最高」、予報のままの最低・平均は「見込み」。選んでいる 1 本だけ", () => {
    expect(show(TODAY, "最高").split("｜")[0]).toBe("ここまでの最高 20.0");
    expect(show(TODAY, "最低").split("｜")[0]).toBe("最低の見込み 5.0");
    expect(show(TODAY, "平均").split("｜")[0]).toBe("平均の見込み 10.0");
  });
  it("過ぎた日は「最高」「最低」「平均」。軸は 3 つとも入る幅で、選び直しても動かない", () => {
    expect(["最高", "最低", "平均"].map((k) => show(PAST, k))).toEqual(["最高 15.0｜4/10/16", "最低 5.0｜4/10/16", "平均 10.0｜4/10/16"]);
  });
  it("資料不足の値には線を引かない（DS-10）。ほかの値の線は出る", () => {
    const past = { quality: { max: "insufficient" } };
    expect(show(PAST, "最高", past).split("｜")[0]).toBe("線なし");
    expect(show(PAST, "最低", past).split("｜")[0]).toBe("最低 5.0");
  });
  it("値が無い日は線を引かない", () => expect(show(PAST, "平均", { temp: null }).split("｜")[0]).toBe("線なし"));
});

describe("補助線の名前の置き場", () => {
  const base = { y: 60, width: labelWidth(2, "15.0"), left: 30, right: 330, bottom: 124 };
  it("空いていれば左の端。最高は線の上、最低は線の下", () => {
    expect(guideLabelSpot({ ...base, side: "above", lines: [] })).toEqual({ x: 30, anchor: "start", dy: -4 });
    expect(guideLabelSpot({ ...base, side: "below", lines: [] })).toEqual({ x: 30, anchor: "start", dy: 11 });
  });
  it("左の端に線があれば右の端へ。点と点の間を線が横切るときも避ける", () => {
    expect(guideLabelSpot({ ...base, side: "above", lines: [[{ x: 40, y: 20 }, { x: 50, y: 84 }]] })).toEqual({ x: 330, anchor: "end", dy: -4 });
  });
  it("平均は空いている側へ。下が時刻の字に当たるときは上へ", () => {
    const flat = Array.from({ length: 30 }, (_, i) => ({ x: 30 + i * 10, y: 52 }));
    expect(guideLabelSpot({ ...base, side: "free", lines: [flat] }).dy).toBe(11);
    expect(guideLabelSpot({ ...base, y: 118, side: "below", lines: [] }).dy).toBe(-4);
  });
});
