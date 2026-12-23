// Worker の札の、端末の受け口（src/data/todayCards.ts）と、文を描く部品（src/ui/SaidText.tsx）。送る側は test/card-exit.test.ts。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { todayCards } from "../../src/data/todayCards";
import { SaidText } from "../../src/ui/SaidText";

const cold = "明日の朝は冷え込みます";

describe("端末の受け口", () => {
  const reply = (body: unknown) => (async () => Response.json(body)) as unknown as typeof fetch;
  it("届いた文は、すぐ中の見えない型に戻り、描くと 1 字も変わらない", async () => {
    const [got] = await todayCards(reply({ cards: [{ card: "maxFlow", main: "昨日の最高は12℃でした", more: ["続きの文"] }] }));
    expect(got!.card).toBe("maxFlow");
    expect(JSON.stringify(got!.main)).toBe("{}");
    expect([got!.main, ...got!.more].map((said) => renderToStaticMarkup(createElement(SaidText, { said })))).toEqual(["昨日の最高は12℃でした", "続きの文"]);
  });
  it("台帳に無い札は出さず、文の無い返事は落ちる", async () => {
    expect(await todayCards(reply({ cards: [{ card: "zz", main: cold, more: [] }] }))).toEqual([]);
    await expect(todayCards(reply({ cards: [{ card: "maxFlow", main: 3, more: [] }] }))).rejects.toThrow(TypeError);
  });
  it("ただの文字は、描く部品に渡せない", () => {
    // @ts-expect-error 文字を渡した
    expect(() => renderToStaticMarkup(createElement(SaidText, { said: cold }))).toThrow(TypeError);
  });
});
