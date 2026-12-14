// @vitest-environment jsdom
// 資料不足の値（気象庁の表の「]」、DS-10）：値は表のまま出して「]」を添え、統計値（ひと目の「この1か月」の幅）には入れない。
// 12/14 段2 の完了審査 A の SA-C-04（渡辺さん「]」を付け、幅から外す）。前は日のカードの欄だけが「]」を添え、ひと目・まとめの札・
// 1 日の画面の見出しは印なし、ひと目の幅にはその日の資料不足の値が入っていた。値を言葉にする入口（claimValueText）を 1 つにした。
// 答えは手で書いた（幅の分は審査 A の添付 E-4 から）。
import { describe, expect, it, vi } from "vitest";
import { addDays } from "../../shared/dates";
import { dayValueClaim } from "../../shared/claims/day";
import type { WeatherRow } from "../../shared/types";
import { claimCellText } from "../../src/claimPeriodWords";
import { claimValueText } from "../../src/claimWords";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";

vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: false }) }));
const { DayGlance } = await import("../../src/ui/DayGlance");

const ST = "47893";
const TODAY = "2026-12-13";
const R = (date: string, type: "actual" | "forecast", o: Record<string, unknown> = {}) =>
  ({ date, n: +date.slice(8), type, provider: "JMA", raw: {}, quality: {}, max: 20.04, min: 12.06, temp: 16.04, rain: 0, sun: 4.04, ...o }) as unknown as WeatherRow;
function rows(over: Record<string, Record<string, unknown>> = {}): Record<string, WeatherRow> {
  const out: Record<string, WeatherRow> = {};
  for (let i = 0; i < 70; i++) {
    const d = addDays("2026-10-20", i);
    out[d] = R(d, d > TODAY ? "forecast" : "actual", over[d] ?? {});
  }
  return out;
}
const glance = (over: Record<string, Record<string, unknown>>) =>
  renderPart(DayGlance as never, { store: storeWith(FIXED, rows(over)), station: ST, date: "2026-12-10", today: TODAY, kind: "確定" } as never);

describe("値を言葉にする入口：資料不足の値には「]」（SA-C-04）", () => {
  const ins = R("2026-12-10", "actual", { max: 23.44, rain: 8.4, quality: { max: "insufficient", rain: "insufficient" } });
  it("最高 23.4 が資料不足なら「23.4]」、そろった最低は「12.1」", () => {
    expect(`${claimValueText(dayValueClaim(ins, ST, "max"), 1)} ${claimValueText(dayValueClaim(ins, ST, "min"), 1)}`).toBe("23.4] 12.1");
  });
  it("雨 8.4 が資料不足なら「8.4]」", () => {
    expect(claimValueText(dayValueClaim(ins, ST, "rain"), 1)).toBe("8.4]");
  });
  it("日のカードの欄も同じ入口なので「]」は 1 つ（「]]」にしない）", () => {
    expect(claimCellText(dayValueClaim(ins, ST, "max"), 1)).toBe("23.4]");
  });
});

describe("ひと目（部品を描いて読む）：資料不足の値は「]」つきで出し、「この1か月」の幅に入れない（SA-C-04）", () => {
  it("12/10 の最高 28.4 が資料不足：札は「28.4]」、幅の上の端は 20.0（28.4 ではない）", () => {
    const t = glance({ "2026-12-10": { max: 28.44, quality: { max: "insufficient" } } });
    expect(`${t.includes("28.4]") ? "28.4]" : "印なし"} ${t.match(/この1か月 [\d.]+〜[\d.]+℃/)?.[0]}`).toBe("28.4] この1か月 12.1〜20.0℃");
  });
  it("対照：資料不足でなければ 28.4 は印なしで、幅の上の端になる", () => {
    const t = glance({ "2026-12-10": { max: 28.44 } });
    expect(`${t.includes("28.4]") ? "28.4]" : "印なし"} ${t.match(/この1か月 [\d.]+〜[\d.]+℃/)?.[0]}`).toBe("印なし この1か月 12.1〜28.4℃");
  });
  it("雨 8.4 が資料不足：降水の札は「8.4]」", () => {
    expect(glance({ "2026-12-10": { rain: 8.44, quality: { rain: "insufficient" } } })).toContain("8.4]");
  });
});
