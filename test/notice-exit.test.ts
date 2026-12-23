// 使う人への知らせの出口（worker/src/deliver.ts）：言葉の層が作った文（Said）だけが通る。
// 型の守りは @ts-expect-error で確かめる（守りがゆるむと、型の確かめ tsc -b がこの行で落ちる）。実行時の守りは expect で確かめる。
import { describe, expect, it } from "vitest";
import { stationNameOf } from "../shared/names";
import { type Said, readSaid, say } from "../shared/said";
import { stated, readState } from "../shared/stated";
import type { Db } from "../worker/src/accounts";
import { sendToUser } from "../worker/src/deliver";
import { testNotice, typhoonFrom, typhoonNotice } from "../worker/src/notices/person";
import type { AdminNotice, PersonNotice } from "../worker/src/notify";
import { payloadJson } from "../worker/src/payload";
import { sendPush } from "../worker/src/webpush";

const db = {} as Db;
const place = stationNameOf("47893")!;
const warning = typhoonFrom('{"kind":"warning","first":0,"issuedAt":""}');
const cold = "明日の朝は冷え込みます";

describe("ただの文字は、使う人への知らせにならない", () => {
  it("題や本文に文字を入れると、型が合わず、偽っても送る前に落ちる", () => {
    // @ts-expect-error 題がただの文字
    expect(() => sendToUser(db, "u", { ...testNotice(0), title: cold }, 0)).toThrow(TypeError);
    // @ts-expect-error 本文がただの文字
    expect(() => sendToUser(db, "u", { ...testNotice(0), body: cold }, 0)).toThrow(TypeError);
    expect(() => sendToUser(db, "u", JSON.parse(`{"title":"${cold}","body":"${cold}"}`) as PersonNotice, 0)).toThrow(TypeError);
  });
  it("封をしていない中身は、送る道具が受け取らない", async () => {
    // @ts-expect-error 封をしていない
    const sent = sendPush({ endpoint: "https://push.test/x", p256dh: "", auth: "" }, { title: cold, body: "", url: "/", tag: "x" }, {} as never, "");
    await expect(sent).rejects.toThrow(TypeError);
    // @ts-expect-error 封をしていない
    expect(() => payloadJson({ title: cold })).toThrow(TypeError);
  });
});

describe("管理者への知らせの題は、決めた種類から選ぶ", () => {
  it("気象の文を題にすると、型が合わない", () => {
    // @ts-expect-error 決めた種類でない題
    const wrong: AdminNotice = { title: cold, body: "", url: "/", tag: "x" };
    expect(wrong.title).toBe(cold);
  });
});

describe("どの文にするかは、状態の層が決めた状態だけで選ぶ", () => {
  it("状態を手で書くと、型が合わず、偽っても文になる前に落ちる", () => {
    const inside = { kind: "inside", area: "storm", at: { month: 1, day: 1, weekday: 0, hour: 0 } } as const;
    // @ts-expect-error 状態の層が決めていない状態
    expect(() => typhoonNotice("2632", 32, place, { ...warning, state: inside })).toThrow(TypeError);
    expect(() => typhoonNotice("2632", 32, place, JSON.parse(JSON.stringify(warning)) as typeof warning)).toThrow(TypeError);
  });
  it("状態の型をたどって作り直したり、中を書き替えたりできない", () => {
    const s = stated("up");
    expect(() => Reflect.construct(s.constructor, ["up", "down"])).toThrow(TypeError);
    expect(readState(Object.assign(s, { value: "down" }))).toBe("up");
  });
});

describe("say に差し込めるのは、数・名前・Said だけ", () => {
  it("外から来た文字は、型でも実行時でも断る", () => {
    // @ts-expect-error 文字を差し込む
    expect(() => say`${cold}`).toThrow(TypeError);
    // @ts-expect-error 文字から作る
    expect(() => say(cold)).toThrow(TypeError);
    // @ts-expect-error 地点の名前の所に文字
    expect(() => typhoonNotice("2632", 32, cold, warning)).toThrow(TypeError);
    expect(() => typhoonNotice("2632", JSON.parse(`"${cold}"`) as number, place, warning)).toThrow(TypeError);
  });
  it("作った文や名前の型をたどって、別の文を作り直せない", () => {
    for (const x of [place, say`文`]) expect(() => Reflect.construct(x.constructor, [cold, cold])).toThrow(TypeError);
    expect(() => readSaid(say`${Object.assign(Object.create(place) as typeof place, { name: () => cold })}`)).toThrow(TypeError);
    expect(readSaid(say`${Object.assign(stationNameOf("47893")!, { name: () => cold })}`)).toBe("高知");
  });
  it("数・名前・Said は、書いたとおりの文になる", () => {
    const part: Said = say`${2}時`;
    expect(readSaid(say`${place}は${part}ごろ`)).toBe("高知は2時ごろ");
  });
});
