// Worker の札の出口（worker/src/cardDoor.ts）（端末の受け口は test/data/today-cards.test.ts）：言葉の層が作った文（Said）でできた札だけが通る。
// 型の守りは @ts-expect-error で確かめる（守りがゆるむと tsc -b がこの行で落ちる）。実行時の守りは expect で確かめる。
import { describe, expect, it } from "vitest";
import { say } from "../shared/said";
import { cardReply, wireOf } from "../worker/src/cardDoor";
import worker from "../worker/src/index";
import type { SaidCard } from "../worker/src/cards/card";

const cold = "明日の朝は冷え込みます";
const card: SaidCard = { card: "maxFlow", main: say`昨日の最高は${12}℃でした`, more: [say`続きの文`] };

describe("札の返事に入るのは、言葉の層が作った文だけ", () => {
  it("作った文は、書いたとおりに返る", async () => {
    expect(wireOf([card])).toEqual({ cards: [{ card: "maxFlow", main: "昨日の最高は12℃でした", more: ["続きの文"] }] });
    expect(wireOf([])).toEqual({ cards: [] });
    // 札はまだ 1 枚も無い。札の道は、出口の答えをそのまま返す
    expect(await cardReply({ today: "2026-12-24", station: "47893" }).json()).toEqual({ cards: [] });
    const r = await worker.fetch(new Request("https://x.test/api/today-cards?station=47893"), {} as never, { waitUntil: () => undefined } as never);
    expect([r.status, await r.json()]).toEqual([200, { cards: [] }]);
  });
  it("主文や続きに文字を入れると、型が合わず、偽っても返す前に落ちる", () => {
    // @ts-expect-error 主文がただの文字
    expect(() => wireOf([{ ...card, main: cold }])).toThrow(TypeError);
    // @ts-expect-error 続きがただの文字
    expect(() => wireOf([{ ...card, more: [cold] }])).toThrow(TypeError);
    expect(() => wireOf(JSON.parse(`[{"card":"maxFlow","main":"${cold}","more":[]}]`) as SaidCard[])).toThrow(TypeError);
  });
  it("札の名前の所に文を入れても、返す前に落ちる", () => {
    // @ts-expect-error 台帳に無い札
    expect(() => wireOf([{ ...card, card: cold }])).toThrow(TypeError);
  });
  it("札に足した余分な欄は、端末へ出ない", () => {
    expect(JSON.stringify(wireOf([Object.assign({ note: cold }, card)]))).not.toContain(cold);
  });
  it("札や文を、出口へ直に渡せない（渡せるのは事実だけ）", () => {
    // @ts-expect-error 札を渡した
    expect(cardReply([card]).status).toBe(200); // 渡しても、中身は使われない
  });
});
