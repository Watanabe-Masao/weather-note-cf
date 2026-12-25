// 台風の日の印「台」と、その名前（title と読み上げ）。言葉は shared/words/typhoonTag.ts、どの印かは店の答え（src/data/typhoonDays.ts）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TyphoonDaysContext, type TyphoonDayState } from "../../src/data/typhoonDays";
import { TyphoonTag } from "../../src/ui/TyphoonTag";

const html = (on: TyphoonDayState) => renderToStaticMarkup(createElement(TyphoonDaysContext.Provider, { value: () => on }, createElement(TyphoonTag, { date: "2026-09-01" })));

describe("台風の日の印", () => {
  it.each([
    ["storm", "台風14号 暴風域"],
    ["gale", "台風14号 強風域"],
    ["warning", "台風14号 暴風警戒域（予報）"],
  ] as const)("%s の名前は「%s」", (area, name) => {
    expect(html({ number: 14, area })).toBe(`<span class="typhoon-tag ${area}" role="img" aria-label="${name}" title="${name}">台</span>`);
  });
  it("台風の無い日と、読めなかった日は描かない", () => {
    expect([html("none"), html("unknown")]).toEqual(["", ""]);
  });
});
