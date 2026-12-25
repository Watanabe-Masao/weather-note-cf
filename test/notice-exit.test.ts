// 使う人への知らせの出口（worker/src/deliver.ts）：言葉の層が作った文（Said）だけが通る。
// 型の守りは @ts-expect-error で確かめる（守りがゆるむと、型の確かめ tsc -b がこの行で落ちる）。実行時の守りは expect で確かめる。
import { describe, expect, it } from "vitest";
import type { TyphoonState } from "../shared/claims/typhoonNear";
import { clockOf, type StationId, stationIdOf } from "../shared/facts";
import { stationNameOf } from "../shared/names";
import { type Said, readSaid, say, sayNumber } from "../shared/said";
import { keep, keptText, stated, readState } from "../shared/stated";
import type { Db } from "../worker/src/accounts/types";
import { sendToUser } from "../worker/src/deliver";
import { testNotice, typhoonDue, typhoonNotice } from "../worker/src/notices/person";
import type { AdminNotice, PersonNotice } from "../worker/src/notify";
import { payloadJson } from "../worker/src/payload";
import { sendPush } from "../worker/src/webpush";

const db = {} as Db;
const place = stationNameOf("47893")!;
const kochi = stationIdOf("47893")!;
const now = clockOf(Date.parse("2026-11-18T16:00:00+09:00"));
const gale = typhoonDue({ number: "2632", kind: "gale", found_at: clockOf(Date.parse("2026-11-18T15:00:00+09:00")), detail: '{"kind":"gale","level":1,"at":"2026-11-18T15:00:00+09:00"}' }, undefined, kochi, clockOf(Date.parse("2026-11-18T16:00:00+09:00")))!;
const cold = "明日の朝は冷え込みます";

describe("ただの文字は、使う人への知らせにならない", () => {
  it("題や本文に文字を入れると、型が合わず、偽っても送る前に落ちる", () => {
    // @ts-expect-error 題がただの文字
    expect(() => sendToUser(db, "u", { ...testNotice(now), title: cold }, 0)).toThrow(TypeError);
    // @ts-expect-error 本文がただの文字
    expect(() => sendToUser(db, "u", { ...testNotice(now), body: cold }, 0)).toThrow(TypeError);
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
    const inside = { number: 32, station: kochi, kind: "inside", area: "storm", at: { month: 1, day: 1, weekday: 0, hour: 0 } } as const;
    // @ts-expect-error 状態の層が決めていない状態
    expect(() => typhoonNotice("2632", "gale", inside)).toThrow(TypeError);
    expect(() => typhoonNotice("2632", "gale", JSON.parse(JSON.stringify(gale)) as typeof gale)).toThrow(TypeError);
  });
  it("保存する記録は、中を見られず、手で書いた物は文字に戻らない", () => {
    const k = keep('{"kind":"gale"}');
    expect(JSON.stringify(k)).toBe("{}");
    // @ts-expect-error 文字として読む
    expect(k.length).toBeUndefined();
    expect(() => keptText({} as typeof k)).toThrow(TypeError);
    expect(() => Reflect.construct(k.constructor, ["a", "b"])).toThrow(TypeError);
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
    // 状態の中の数や地点の所に文字があっても、文にならない
    const at = { month: 1, day: 1, weekday: 0, hour: 0 } as const;
    expect(() => typhoonNotice("2632", "gale", stated<TyphoonState>({ number: 32, station: cold as StationId, kind: "inside", area: "gale", at }))).toThrow(TypeError);
    expect(() => typhoonNotice("2632", "gale", stated<TyphoonState>({ number: JSON.parse(`"${cold}"`) as number, station: kochi, kind: "inside", area: "gale", at }))).toThrow(TypeError);
  });
  it("作った文や名前の型をたどって、別の文を作り直せない", () => {
    for (const x of [place, say`文`]) expect(() => Reflect.construct(x.constructor, [cold, cold])).toThrow(TypeError);
    expect(() => readSaid(say`${Object.assign(Object.create(place) as typeof place, { name: () => cold })}`)).toThrow(TypeError);
    expect(readSaid(say`${Object.assign(stationNameOf("47893")!, { name: () => cold })}`)).toBe("高知");
  });
  it("数・名前・Said は、書いたとおりの文になる", () => {
    const part: Said = say`${2}時`;
    expect(readSaid(say`${place}は${part}ごろ`)).toBe("高知は2時ごろ");
    expect(readSaid(sayNumber(-1.25, 1, "℃"))).toMatch(/1\.[23]℃$/);
    expect(() => say`差は${-3}℃`).toThrow(TypeError); // 符号は向きを言うので、数には持たせない
  });
});
