// @vitest-environment jsdom
// 今日の答えの 3 つの値（src/ui/todayAnswer/PairCards.tsx）と、6 つの値の札（src/ui/today/TileDeck.tsx）が、受け取った言葉と図の点をそのまま描くか。
import { createElement } from "react";
import { renderPart } from "../support/renderPart";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, describe, expect, it } from "vitest";
import { applyTheme, currentTheme, DATA, type ThemeName } from "../../src/design/tokens";
import { todayAnswer } from "../../src/todayAnswer";
import { TileDeck } from "../../src/ui/today/TileDeck";
import { pairTiles } from "../../src/ui/todayAnswer/PairCards";
import { day, STATION } from "../support/stage2Examples";

const T = "2026-11-10";
const start = currentTheme();
afterAll(() => applyTheme(start));
const tiles = () => {
  const ready = (d: string, v: [number, number, number]) => ({ row: day(d, "actual", ...v), state: "ready" as const });
  const { said, figures } = todayAnswer(T, ready(T, [20, -3.2, 0]), ready("2025-11-10", [23.8, -3.2, 5.1]), null, Date.parse(`${T}T03:00:00Z`)).answer!;
  return pairTiles({ cards: said.cards!, figures, station: STATION, today: T, id: "say" });
};
const html = () => renderToStaticMarkup(createElement(TileDeck, { label: "今日の値", tiles: tiles() }));

describe("今日の答えの札を描く", () => {
  it("値と差は、押さずに 3 つとも出ている", () => {
    const box = document.createElement("div");
    box.innerHTML = html();
    expect([...box.querySelectorAll(".deck-chip")].map((e) => e.textContent)).toEqual(["最高↓3.820.0℃", "最低＝-3.2℃", "降水↓5.10.0mm"]);
    expect([...box.querySelectorAll(".ta-say")].map((e) => e.textContent)).toEqual(["最高は前年より 3.8℃ 低い", "最低はどちらも -3.2℃", "降水は前年より 5.1mm 少ない"]);
  });
  it("チップを押すと図と根拠が替わり、図の名前（読み上げ）は、その値の 1 文を指す", () => {
    const read = (b: HTMLElement) => JSON.stringify([...b.querySelectorAll("svg")].map((s) => b.querySelector(`[id="${s.getAttribute("aria-labelledby")}"]`)?.textContent).concat(b.querySelector(".fact-basis")?.textContent ?? ""));
    const seen = (["max", "min", "rain"] as const).map((k) => JSON.parse(renderPart(TileDeck, { label: "今日の値", tiles: tiles() }, (b) => b.querySelector<HTMLElement>(`[data-tile="${k}"]`)!.click(), read)) as string[]);
    expect(seen.map((x) => x[0])).toEqual(["最高は前年より 3.8℃ 低い", "最低はどちらも -3.2℃", "降水は前年より 5.1mm 少ない"]);
    expect(seen.map((x) => x[1]!.slice(0, 7))).toEqual(["○ 23.8℃", "○ -3.2℃", "○ 5.1mm"].map((x) => x.slice(0, 7)));
  });
  it("色はテーマを替えると替わる（読み込んだ時の色のままにしない）", () => {
    const seen = (["navy", "mist", "warm"] satisfies ThemeName[]).map((name) => {
      applyTheme(name);
      const h = html();
      for (const c of [DATA.hot, DATA.cold, DATA.rain]) expect(h, name).toContain(`--tile-tone:${c}`);
      return DATA.hot;
    });
    expect(new Set(seen).size).toBeGreaterThan(1);
  });
});
