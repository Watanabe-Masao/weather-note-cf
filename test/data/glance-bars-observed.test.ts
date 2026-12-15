// @vitest-environment jsdom
// ひと目の比べの棒（12/15 意味の鍵の再審査 K2-08）：最高・最低の棒の「予報」は、行の種類でなく項目の出どころで決める。
// 明日（12/14）を開くと、前日は今日（12/13）。今日の行は予報でも、最高は観測に替えた値（今日ここまでの観測 20.0）なので、
// 前日の最高の棒は「前日」（斜線なし）。最低は予報のまま（替えていない）なので「前日（予報）」。答えは手で書いた。
import { describe, expect, it, vi } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { overlayObserved } from "../../src/data/observed";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";

vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: false }) }));
const { DayGlance } = await import("../../src/ui/DayGlance");

const ST = "47893";
const TODAY = "2026-12-13";
const R = (date: string, type: "actual" | "forecast", o: Record<string, unknown> = {}) =>
  ({ date, n: +date.slice(8), type, provider: "JMA", raw: {}, quality: {}, max: 15, min: 5, temp: 10, rain: 0, sun: 4, ...o }) as unknown as WeatherRow;
const hour = (n: number, temp: number) => ({ ...R(TODAY, "actual"), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
function rows(): Record<string, WeatherRow> {
  const out: Record<string, WeatherRow> = {};
  for (let i = 0; i < 40; i++) {
    const d = addDays("2026-11-20", i);
    out[d] = R(d, d >= TODAY ? "forecast" : "actual");
  }
  out[TODAY] = overlayObserved(R(TODAY, "forecast"), [hour(9, 12), hour(13, 20)])!;
  return out;
}
/** 棒の名前（前週・前日・翌日）と、棒ごとの斜線（予報）かどうか（前週・前日・この日・翌日の順）。 */
const bars = () =>
  renderPart(DayGlance as never, { store: storeWith(FIXED, rows()), station: ST, date: "2026-12-14", today: TODAY, kind: "週間" } as never, null, (b) => {
    const names = [...b.querySelectorAll(".dg-bars text")].map((x) => x.textContent?.trim()).filter((x) => x && /前日|翌日|前週/.test(x));
    const fc = [...b.querySelectorAll("rect.dg-bar")].map((x) => (x.classList.contains("fc") ? "予報" : "—"));
    return `${names.join(" ")}｜${fc.join(" ")}`;
  });

describe("前日＝今日の観測に替えた最高は、予報の棒にしない（K2-08）", () => {
  it("最高の棒：前日は「前日」で斜線なし。翌日（12/15）は予報のまま", () => expect(bars()).toBe("前週の月曜 前日 翌日（予報）｜— — — 予報"));
});
