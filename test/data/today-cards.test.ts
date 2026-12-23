// Worker の札の、端末の受け口（src/data/todayCards.ts）と、文を描く部品（src/ui/SaidText.tsx）。送る側は test/card-exit.test.ts。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { todayCards } from "../../src/data/todayCards";
import { SaidText } from "../../src/ui/SaidText";

const cold = "明日の朝は冷え込みます";

describe("端末の受け口", () => {
  const reply = (body: unknown) => (async () => Response.json(body)) as unknown as typeof fetch;
  const HERE = { day: "2026-12-24", station: "47893" };
  const ask = (f: typeof fetch) => todayCards("2026-12-24", "47893", f);
  it("届いた文は、すぐ中の見えない型に戻り、描くと 1 字も変わらない", async () => {
    const [got] = await ask(reply({ ...HERE, cards: [{ card: "maxFlow", main: "昨日の最高は12℃でした", more: ["続きの文"] }] }));
    expect(got!.card).toBe("maxFlow");
    expect(JSON.stringify(got!.main)).toBe("{}");
    expect([got!.main, ...got!.more].map((said) => renderToStaticMarkup(createElement(SaidText, { said })))).toEqual(["昨日の最高は12℃でした", "続きの文"]);
  });
  it("台帳に無い札は出さず、文の無い返事は落ちる", async () => {
    expect(await ask(reply({ ...HERE, cards: [{ card: "zz", main: cold, more: [] }] }))).toEqual([]);
    await expect(ask(reply({ ...HERE, cards: [{ card: "maxFlow", main: 3, more: [] }] }))).rejects.toThrow(TypeError);
  });
  it("地点を付けて呼ぶ。違う日・別の地点の返事は出さない", async () => {
    const asked: string[] = [];
    await todayCards("2026-12-24", "47893", (async (path: string) => (asked.push(path), Response.json({ ...HERE, cards: [] }))) as unknown as typeof fetch);
    expect(asked).toEqual(["/api/today-cards?station=47893"]);
    const cards = [{ card: "maxFlow", main: "昨日の最高は12℃でした", more: [] }];
    expect(await ask(reply({ ...HERE, cards }))).toHaveLength(1);
    expect(await ask(reply({ ...HERE, day: "2026-12-23", cards }))).toEqual([]);
    expect(await ask(reply({ ...HERE, station: "47662", cards }))).toEqual([]);
  });
  it("ただの文字は、描く部品に渡せない", () => {
    // @ts-expect-error 文字を渡した
    expect(() => renderToStaticMarkup(createElement(SaidText, { said: cold }))).toThrow(TypeError);
  });
});
