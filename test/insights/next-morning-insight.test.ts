// 1 日の気づき「明日の朝」（shared/insights/day.ts day.nextMorning）も、まとめの気温の行・今日の分け方と同じ決め方で向きを言う
// （shared/nextMorning.ts。保守 12/20 ⚠1：前は今の観測を見ずに「明日の朝は◯℃まで下がる見込み」と言い、5℃以下の側では
// 明日の最低のほうが高くても「下がる」と言いえた）。出す条件（3℃以上下がる・5℃以下）と点数は前のまま。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { dayInsights } from "../../shared/insightText";
import { type DayInput } from "../../shared/insights";
import { fromWire, toWire } from "../../shared/insights/wire";
import type { WeatherRow } from "../../shared/types";
import { dayInputOf } from "../../src/data/insightInput";
import { summaryLines } from "../support/daySummaryText";
import { restWord, shownOf, splitToday } from "../support/todaySplitText";
import { FIXED, storeWith } from "../support/store";
import { day, STATION } from "../support/stage2Examples";

const D = "2026-12-16";
const N = addDays(D, 1);
const row = (date: string, type: "actual" | "forecast", max: number, min: number): WeatherRow => ({ date, n: +date.slice(8), type, provider: "JMA", raw: {}, quality: {}, max, min }) as WeatherRow;
const input = (o: Partial<DayInput> & { row: WeatherRow; next: WeatherRow }): DayInput => ({ date: D, today: D, prev: null, prevWeek: null, nextWeek: null, before: [], after: [o.next], rest: null, x1: null, ...o });
const said = (x: DayInput) => dayInsights(x).find((i) => i.kind === "day.nextMorning");

describe("1 日の気づきの「明日の朝」：今日は今の観測と明日の最低で向きを決める", () => {
  // 今日の最低 15.5℃・明日の最低 12.0℃（3.5℃ 下がるので出す条件に入る）。
  const today = row(D, "forecast", 20, 15.5);
  const next = row(N, "forecast", 18, 12);
  it("いま 11.7℃・明日の朝 12.0℃（12/16 の実機の値）：「まで下がる」と言わず、予報の値だけ", () => {
    const i = said(input({ row: today, next, nowTemp: 11.7 }))!;
    expect(i.text).toBe("明日の最低気温は12.0℃の見込み。");
    expect(i.rows).toEqual([{ k: "明日の最低気温", v: "12.0℃", own: true, fc: true }]);
  });
  it("いま 15.0℃：下がる向きで言う（前の言い方のまま）", () => {
    const i = said(input({ row: today, next, nowTemp: 15 }))!;
    expect(i.text).toBe("明日の朝は12.0℃まで下がる見込み。");
    expect(i.rows).toEqual([{ k: "明日の朝", v: "12.0℃まで下がる", own: true, fc: true }]);
  });
  it("同じ値（いま 12.0℃）・今の観測が無い（古い形の送り）：下がるとは言わない", () => {
    expect(said(input({ row: today, next, nowTemp: 12 }))?.text).toBe("明日の最低気温は12.0℃の見込み。");
    expect(said(input({ row: today, next }))?.text).toBe("明日の最低気温は12.0℃の見込み。");
  });
  it("出す条件と点数は今の観測で変わらない", () => {
    const a = said(input({ row: today, next, nowTemp: 11.7 }))!;
    const b = said(input({ row: today, next, nowTemp: 15 }))!;
    expect(a.score).toBe(b.score);
    expect(said(input({ row: row(D, "forecast", 20, 13), next, nowTemp: 15 }))).toBeUndefined(); // 1℃ 差・12℃ は条件の外
  });
});

describe("今日でない日：その日の最低が明日の最低より高いときだけ「まで下がる」", () => {
  const F = addDays(D, 2);
  const at = (min: number, nmin: number) => input({ date: F, row: row(F, "forecast", 12, min), next: row(addDays(F, 1), "forecast", 10, nmin), nowTemp: 99 });
  it("5℃以下の側で、1日後の最低（4.5℃）がこの日の最低（4.0℃）より高い：下がると言わない", () => {
    expect(said(at(4, 4.5))?.text).toBe("1日後の最低気温は4.5℃の見込み。");
  });
  it("この日の最低 8.0℃ → 1日後 4.5℃：下がる向き。今日でない日は今の観測を見ない（99℃ を渡しても同じ）", () => {
    expect(said(at(8, 4.5))?.text).toBe("1日後の朝は4.5℃まで下がる見込み。");
    expect(said(at(4.5, 4.5))?.text).toBe("1日後の最低気温は4.5℃の見込み。");
  });
});

// 同じ入力（店の行と今の観測）から、まとめの気温の行・今日の分け方・1 日の気づきの 3 か所が同じ向きを言う。
// 1 日の気づきの入力は店から組む（src/data/insightInput.ts dayInputOf が今の観測 store.getLatest を渡すこと）。
describe("同じ入力で 3 か所が同じ向き（まとめの気温の行・今日の分け方・1 日の気づき）", () => {
  const T = "2026-12-13";
  const TM = addDays(T, 1);
  const hours = Array.from({ length: 24 }, (_, i) => ({ ...day(T, i + 1 <= 22 ? "actual" : "forecast", 0, 0, 0), n: i + 1, temp: 16 }) as unknown as WeatherRow);
  const rows = { [T]: day(T, "forecast", 20, 15.5, 0) as unknown as WeatherRow, [TM]: day(TM, "forecast", 18, 12, 0) as unknown as WeatherRow };
  const low = { v: 12, text: "12.0" };
  const storeAt = (now: number) => {
    const base = storeWith(FIXED, rows, { [T]: hours });
    const latest = { ...day(T, "actual", 0, 0, 0), n: 23, temp: now } as unknown as WeatherRow;
    return new Proxy(base as unknown as Record<string, unknown>, { get: (o, k: string) => (k === "getLatest" ? () => latest : o[k]) }) as unknown as typeof base;
  };
  const three = (now: number) => {
    const line = summaryLines({ row: rows[T]!, hours, feelWord: null, nextMin: low, sun: { rise: "6:59", set: "17:07" }, daytime: { from: 540, to: 1020 }, past: false, today: true, hourNow: 23, now: { temp: now, rain: 0, at: "23:20" } })
      .find((l) => l.label === "気温")!
      .text.split("。")
      .find((x) => x.includes("明日"))!;
    const split = restWord(shownOf(splitToday(hours, 23)!), "temp", low, now).split("。").find((x) => x.includes("明日"))!;
    const insight = said(dayInputOf(storeAt(now), STATION, T, T, null))!.text;
    return [line, split, insight].map((t) => (t.includes("まで") ? "下がる" : "値だけ"));
  };
  it("いま 11.7℃：3 か所とも予報の値だけ", () => expect(three(11.7)).toEqual(["値だけ", "値だけ", "値だけ"]));
  it("いま 15.0℃：3 か所とも下がる向き", () => expect(three(15)).toEqual(["下がる", "下がる", "下がる"]));
});

describe("Worker へ送る物：今の気温を送り、Worker が作り直す文も同じ向き", () => {
  const x = input({ row: row(D, "forecast", 20, 15.5), next: row(N, "forecast", 18, 12), nowTemp: 11.7 });
  it("送って戻すと今の気温が残り、文が端末と同じ", () => {
    const back = fromWire(JSON.parse(JSON.stringify(toWire(x))));
    expect(back.scope).toBe("day");
    expect(said(back.input as DayInput)?.text).toBe(said(x)?.text);
    expect(said(back.input as DayInput)?.text).toBe("明日の最低気温は12.0℃の見込み。");
  });
  it("今の気温の無い古い形の送りは受けて、下がるとは言わない側。今日でない日の今の気温と、範囲の外は断る", () => {
    const { now: _drop, ...old } = toWire({ ...x, nowTemp: 15 });
    expect(said(fromWire(old).input as DayInput)?.text).toBe("明日の最低気温は12.0℃の見込み。");
    expect(said(fromWire(toWire({ ...x, nowTemp: 15 })).input as DayInput)?.text).toBe("明日の朝は12.0℃まで下がる見込み。");
    expect(() => fromWire({ ...toWire(x), today: addDays(D, -1) })).toThrow();
    expect(() => fromWire({ ...toWire(x), now: 99 })).toThrow();
  });
});
