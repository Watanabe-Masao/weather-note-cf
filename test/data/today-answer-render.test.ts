// @vitest-environment jsdom
// 今日の答えの札（src/ui/todayAnswer/PairCards.tsx）が、受け取った言葉と図の点をそのまま描くか。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, describe, expect, it } from "vitest";
import { applyTheme, currentTheme, DATA, type ThemeName } from "../../src/design/tokens";
import { todayAnswer } from "../../src/todayAnswer";
import { PairCards } from "../../src/ui/todayAnswer/PairCards";
import { day, STATION } from "../support/stage2Examples";

const T = "2026-11-10";
const start = currentTheme();
afterAll(() => applyTheme(start));
const html = () => {
  const ready = (d: string, v: [number, number, number]) => ({ row: day(d, "actual", ...v), state: "ready" as const });
  const { said, figures } = todayAnswer(T, ready(T, [20, -3.2, 0]), ready("2025-11-10", [23.8, -3.2, 5.1]), null, Date.parse(`${T}T03:00:00Z`)).answer!;
  return renderToStaticMarkup(createElement(PairCards, { cards: said.cards!, figures, station: STATION, today: T, tag: null }));
};

describe("今日の答えの札を描く", () => {
  it("札は 3 枚で、図の名前（読み上げ）は、その札の 1 文を指す", () => {
    const box = document.createElement("div");
    box.innerHTML = html();
    const names = [...box.querySelectorAll("svg")].map((s) => box.querySelector(`[id="${s.getAttribute("aria-labelledby")}"]`)?.textContent);
    expect(names).toEqual(["最高は前年より 3.8℃ 低い", "最低はどちらも -3.2℃", "降水は前年より 5.1mm 少ない"]);
    expect([...box.querySelectorAll(".fact-answer")].map((e) => e.textContent)).toEqual(["20.0℃↓3.8", "-3.2℃＝", "0.0mm↓5.1"]);
  });
  it("色はテーマを替えると替わる（読み込んだ時の色のままにしない）", () => {
    const seen = (["navy", "mist", "warm"] satisfies ThemeName[]).map((name) => {
      applyTheme(name);
      const h = html();
      for (const c of [DATA.hot, DATA.cold, DATA.rain]) expect(h, name).toContain(`--fact-tone:${c}`);
      return DATA.hot;
    });
    expect(new Set(seen).size).toBeGreaterThan(1);
  });
});
