// Worker の札の出口（worker/src/cardDoor.ts）：言葉の層が作った文（Said）でできた札だけが通る。
// 型の守りは @ts-expect-error で確かめる（守りがゆるむと tsc -b がこの行で落ちる）。実行時の守りは expect で確かめる。
import { describe, expect, it } from "vitest";
import { say } from "../shared/said";
import { cardReply } from "../worker/src/cardDoor";
import type { SaidCard } from "../worker/src/cards/card";

const cold = "明日の朝は冷え込みます";
const card: SaidCard = { card: "maxFlow", main: say`昨日の最高は${12}℃でした`, more: [say`続きの文`] };

describe("札の返事に入るのは、言葉の層が作った文だけ", () => {
  it("作った文は、書いたとおりに返る", async () => {
    expect(await cardReply([card]).json()).toEqual({ cards: [{ card: "maxFlow", main: "昨日の最高は12℃でした", more: ["続きの文"] }] });
    expect(await cardReply([]).json()).toEqual({ cards: [] });
  });
  it("主文や続きに文字を入れると、型が合わず、偽っても返す前に落ちる", () => {
    // @ts-expect-error 主文がただの文字
    expect(() => cardReply([{ ...card, main: cold }])).toThrow(TypeError);
    // @ts-expect-error 続きがただの文字
    expect(() => cardReply([{ ...card, more: [cold] }])).toThrow(TypeError);
    expect(() => cardReply(JSON.parse(`[{"card":"maxFlow","main":"${cold}","more":[]}]`) as SaidCard[])).toThrow(TypeError);
  });
  it("札の名前の所に文を入れても、返す前に落ちる", () => {
    // @ts-expect-error 台帳に無い札
    expect(() => cardReply([{ ...card, card: cold }])).toThrow(TypeError);
  });
  it("札に足した余分な欄は、端末へ出ない", async () => {
    expect(await cardReply([Object.assign({ note: cold }, card)]).text()).not.toContain(cold);
  });
});
