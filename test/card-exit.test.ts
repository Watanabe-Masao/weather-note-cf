// Worker の札の出口（worker/src/cardDoor.ts）（端末の受け口は test/data/today-cards.test.ts）：言葉の層が作った文（Said）でできた札だけが通る。
// 型の守りは @ts-expect-error で確かめる（守りがゆるむと tsc -b がこの行で落ちる）。実行時の守りは expect で確かめる。
import { describe, expect, it } from "vitest";
import { jstToday } from "../shared/dates";
import { clockOf, dayOf, stationIdOf } from "../shared/facts";
import { say } from "../shared/said";
import { cardReply, wireOf, wiresOf } from "../worker/src/cardDoor";
import { todayCards } from "../src/data/todayCards";
import worker from "../worker/src/index";
import type { CardFacts, SaidCard } from "../worker/src/cards/card";

const facts: CardFacts = { today: dayOf("2026-12-24"), station: stationIdOf("47893")!, now: clockOf(Date.parse("2026-12-24T09:00:00+09:00")), recent: [], hours: [], nights: [], ten: [], ahead: [], past: [] };
const cold = "明日の朝は冷え込みます";
const card: SaidCard = { card: "maxFlow", main: say`昨日の最高は${12}℃でした`, more: [say`続きの文`], basis: [say`根拠の行`], figure: null };
const WIRE = { card: "maxFlow", main: "昨日の最高は12℃でした", more: ["続きの文"], basis: ["根拠の行"], figure: null };
/** 札が落ちないはずの所で渡す。 */
const never = (why: string) => {
  throw new Error(why);
};

describe("札の返事に入るのは、言葉の層が作った文だけ", () => {
  it("作った文は、書いたとおりに返る", async () => {
    expect(wireOf(card)).toEqual(WIRE);
    // 事実が無ければ札も無い。札の道は、出口の答えをそのまま返す（本物の札が端末まで届くことは test/card-facts.test.ts）
    const reply = cardReply(facts, never);
    expect(reply.headers.get("cache-control")).toBe("no-store");
    expect(await reply.json()).toEqual({ day: "2026-12-24", station: "47893", cards: [] });
    const r = await worker.fetch(new Request("https://x.test/api/today-cards?station=47893"), {} as never, { waitUntil: () => undefined } as never);
    expect([r.status, await r.json()]).toEqual([200, { day: jstToday(), station: "47893", cards: [] }]);
  });
  it("端末の受け口と本物の Worker をつないで動く。地点が無ければ断る", async () => {
    const real = (async (path: string) => worker.fetch(new Request(`https://x.test${path}`), {} as never, { waitUntil: () => undefined } as never)) as unknown as typeof fetch;
    expect(await todayCards(jstToday(), "47893", real)).toEqual([]);
    await expect(todayCards(jstToday(), "zz", real)).rejects.toThrow("観測地点を選んでください。");
  });
  it("札 1 枚が作れなくても、ほかの札は順のまま出て、落ちたわけが残る", () => {
    const broken = new Error("観測の形が違う");
    const failed: string[] = [];
    const makers = [
      () => card,
      () => {
        throw broken;
      },
      () => null,
      () => JSON.parse(`{"card":"minFlow","main":"${cold}","more":[]}`) as SaidCard, // 偽の文の札
      (f: CardFacts): SaidCard => ({ card: "solstice", main: say`${f.today === "2026-12-24" ? 24 : 0}日`, more: [], basis: [], figure: null }),
    ];
    expect(wiresOf(facts, makers, (why) => failed.push(why))).toEqual([
      WIRE,
      { card: "solstice", main: "24日", more: [], basis: [], figure: null },
    ]);
    expect(failed).toEqual(["Error: 観測の形が違う", expect.stringMatching(/^TypeError: /)]);
  });
  it("作れた札から、決まった順・同じ項目は 1 枚・2 枚までで選んで返す（並べた順に依らない）", () => {
    const of = (id: SaidCard["card"]) => (): SaidCard => ({ card: id, main: say`${1}日`, more: [], basis: [], figure: null });
    const picked = (...ids: SaidCard["card"][]) => wiresOf(facts, ids.map(of), never).map((c) => c.card);
    expect(picked("solstice", "maxFlow", "minLow")).toEqual(["minLow", "maxFlow"]);
    expect(picked("maxFlow", "lastYearMax", "solstice")).toEqual(["lastYearMax", "solstice"]);
  });
  it("作れなかった札は、枠も項目も取らない（同じ項目の次の札が出る）", () => {
    const failed: string[] = [];
    const bad = () => JSON.parse(`{"card":"lastYearMax","main":"${cold}","more":[],"basis":[],"figure":null}`) as SaidCard;
    expect(wiresOf(facts, [bad, () => card], (why) => failed.push(why))).toEqual([WIRE]);
    expect(failed).toEqual([expect.stringMatching(/^TypeError: /)]);
  });
  it("主文や続きに文字を入れると、型が合わず、偽っても返す前に落ちる", () => {
    // @ts-expect-error 主文がただの文字
    expect(() => wireOf({ ...card, main: cold })).toThrow(TypeError);
    // @ts-expect-error 続きがただの文字
    expect(() => wireOf({ ...card, more: [cold] })).toThrow(TypeError);
    expect(() => wireOf(JSON.parse(`{"card":"maxFlow","main":"${cold}","more":[]}`) as SaidCard)).toThrow(TypeError);
  });
  it("札の名前の所に文を入れても、返す前に落ちる", () => {
    // @ts-expect-error 台帳に無い札
    expect(() => wireOf({ ...card, card: cold })).toThrow(TypeError);
  });
  it("札に足した余分な欄は、端末へ出ない", () => {
    expect(JSON.stringify(wireOf(Object.assign({ note: cold }, card)))).not.toContain(cold);
  });
  it("札や文を、出口へ直に渡せない（渡せるのは事実だけ）", async () => {
    // @ts-expect-error 札を渡した（事実の欄が無いので、札は 1 枚も作られない）
    expect(await cardReply([card], () => undefined).json()).toEqual({ cards: [] });
    // 事実に札や文を添えても、返事には出ない
    expect(await cardReply(Object.assign({ cards: [card], main: cold }, facts), never).json()).toEqual({ day: "2026-12-24", station: "47893", cards: [] });
  });
});
