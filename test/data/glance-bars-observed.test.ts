// @vitest-environment jsdom
// ひと目の比べの棒（12/15 意味の鍵の再審査 K2-08）：最高・最低の棒の「予報」は、行の種類でなく項目の出どころで決める。
// 明日（12/14）を開くと、前日は今日（12/13）。今日の行は予報でも、最高は観測に替えた値（今日ここまでの観測 20.0）なので、
// 前日の最高の棒は「前日」（斜線なし）。最低は予報のまま（替えていない）なので「前日（予報）」。答えは手で書いた。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
function rows(hours: WeatherRow[] = [hour(9, 12), hour(13, 20)]): Record<string, WeatherRow> {
  const out: Record<string, WeatherRow> = {};
  for (let i = 0; i < 40; i++) {
    const d = addDays("2026-11-20", i);
    out[d] = R(d, d >= TODAY ? "forecast" : "actual");
  }
  out[TODAY] = overlayObserved(R(TODAY, "forecast"), hours)!;
  return out;
}
/**
 * 相手の名前（前週・前日・翌日）と、相手ごとの斜線（予報）かどうか（前週・前日・翌日の順）。
 * 12/18 案A：最低・平均も差の棒（src/ui/nearBars/DayDiffBars.tsx）になった。相手の名前に「（予報）」は付けず、斜線と「予報 8.0」で言うので、
 * 行の印（data-fc、斜線の元）を名前に「（予報）」として写し、名前の下の字（「予報 5.0」）を斜線の代わりに読む（前の日の値の棒の名前と同じ形）。この日は真ん中の線で、斜線の棒は無い。
 */
const bars = (item?: string, hours?: WeatherRow[]) =>
  renderPart(DayGlance as never, { store: storeWith(FIXED, rows(hours)), station: ST, date: "2026-12-14", today: TODAY, kind: "weekly" } as never, item ? (b) => ([...b.querySelectorAll("button")].find((x) => x.textContent?.trim() === item) as HTMLElement | undefined)?.click() : null, (b) => {
    const gs = [...b.querySelectorAll(".nb svg g[data-who]")];
    const names = gs.map((g) => `${g.querySelector(".nb-who")?.textContent?.trim() ?? ""}${g.getAttribute("data-fc") ? "（予報）" : ""}`);
    // 何の値か（名前の下の小さい字）が「予報 …」か。差が 0 の行は棒が無いので、斜線でなくこの字で読む。
    const fc = gs.map((g) => (g.querySelectorAll("text")[1]?.textContent?.startsWith("予報") ? "予報" : "—"));
    return `${names.join(" ")}｜${fc.join(" ")}`;
  });

describe("前日＝今日の最低の棒の予報は、項目の出どころで（K2-08）", () => {
  // 12/17 X1 PR 5c：最高の棒は前後の日の比べ（X1）の差の棒に移った。明日を開いたときの前日（今日）との比べは予報どうし（test/data/x1-flow.test.ts と
  // src/ui/nearBars/NearBars.tsx）。ここでは、まだ日の値の棒の最低で、項目の出どころで予報かを決めることを見る。
  it("最低の棒：前日（今日の最低は予報のまま）は「前日（予報）」で斜線。翌日（12/15）も予報", () => expect(bars("最低")).toBe("前週の月曜 前日（予報） 翌日（予報）｜— 予報 予報"));
  it("最低の棒：前日＝今日の最低が観測に替わった（3 時 2℃ が予報の 5℃ より低い）なら「前日」で斜線なし", () => expect(bars("最低", [hour(3, 2), hour(9, 12), hour(13, 20)])).toBe("前週の月曜 前日 翌日（予報）｜— — 予報"));
});

describe("今日を開いて最低の棒：今日の最低が今日ここまでの観測なら、この日の棒は「今日ここまで」と言い、このあとの予報を添える（決定 ①、#1102）", () => {
  // 12/17 X1 PR 5c：最高の棒が X1 の差の棒に移ったので、今日ここまでの棒の名前と添え書きは最低の棒で見る（前は比べの登録の A が最高で見ていた）。
  // 今日の時間の行：3 時 2℃（予報の最低 5℃ より低いので観測に替わる）、9 時 12℃、13 時 20℃。14 時からは時間の行が無い（このあとの予報が無い）。
  // ひと目は「今日」を時計から読むので、時計を今日の 14 時にする。
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T14:00:00+09:00`));
  });
  afterEach(() => vi.useRealTimers());
  const today = () =>
    renderPart(DayGlance as never, { store: storeWith(FIXED, rows([hour(3, 2), hour(9, 12), hour(13, 20)])), station: ST, date: TODAY, today: TODAY, kind: "weekly" } as never, (b) => ([...b.querySelectorAll("button")].find((x) => x.textContent?.trim() === "最低") as HTMLElement | undefined)?.click(), (b) => {
      // 12/18 案A：最低は差の棒。この日の名前は真ん中の線の上（.nb-here の 1 つ目）、添え書きは図の説明。
      const fig = b.querySelector(".nb");
      const here = fig?.querySelector("text.nb-here:not(.nb-here-v)")?.textContent?.trim();
      return `${here ?? "（この日の棒が無い）"}｜${/\d+〜\d+時の予報は|このあと(?:上がる|下がる|変わる)ことがある/.test(fig?.querySelector("figcaption")?.textContent ?? "") ? "添え書きあり" : "添え書きなし"}`;
    });
  it("この日の棒の名前", () => expect(today().split("｜")[0]).toBe("今日ここまで"));
  it("図の説明に今日ここまでの添え書き", () => expect(today().split("｜")[1]).toBe("添え書きあり"));
});
