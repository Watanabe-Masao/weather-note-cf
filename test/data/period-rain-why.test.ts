// 雨の答えと主張に、外した日とわけ・断ったわけを持たせる（12/15 再審査 3 回目 K4-04）。今ある物を運ぶだけ（新しい判定は足さない）。
// (a) 取得の時刻が分からない日ばかりの月：単独の値も、組の差と同じく「断った」とわけを持つ（前は「判定できない」で、わけが消えた）。
// (b) 演算が外した日とわけ（adoption.excluded）を、雨の答え（側）と単独の値の主張（conds.excluded）に載せる。
// (c) 時間帯の日：帯の入口のわけ（bandDayOf の missing.rain。同じ時刻が 2 つ など）を、月の雨の外した日のわけにする（前は「その項目の値が無い」）。
// 入力と答えは手で書いた。
import { describe, expect, it } from "vitest";
import { planFor } from "../../shared/claims/plan";
import { periodRainOf } from "../../shared/claims/periodRain";
import { hoursOf, SUN_DAY } from "../../shared/timeBands";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../../src/data/store";
import { rainInputOf } from "../../src/periodRainInput";
import { fakeStore, FIXED, storeWith } from "../support/store";
import { day, STATION } from "../support/stage2Examples";

const D = ["2026-11-01", "2026-11-02", "2026-11-03"];
const B = ["2025-11-02", "2025-11-03", "2025-11-04"];
const rows = (rain: (d: string) => number, edit: (r: WeatherRow) => WeatherRow = (r) => r) => Object.fromEntries([...D, ...B].map((d) => [d, edit(day(d, "actual", 18, 10, rain(d)))]));
const rainOf = (store: WeatherStore, bands: string[] | null = null) => {
  const plan = planFor("sameWeekday", D, bands as never);
  return periodRainOf({ place: STATION, grain: "month", plan }, rainInputOf(store, STATION, plan));
};

describe("(b) 外した日とわけ：演算の採否から", () => {
  const ins = (r: WeatherRow) => (r.date === "2026-11-02" ? ({ ...r, quality: { ...(r.quality as object), rain: "insufficient" } } as WeatherRow) : r);
  const pr = rainOf(storeWith(FIXED, rows(() => 2, ins)));
  it("雨の答えの側：11/2 は資料不足で外した", () => expect(pr.a.excluded?.rain).toEqual([{ date: "2026-11-02", why: "資料不足" }]));
  it("単独の値の主張：外した日とわけ", () => expect(pr.claims[0]!.conds.excluded).toEqual([{ date: "2026-11-02", why: "資料不足" }]));
  it("外した日の無い側は持たない", () => expect(pr.claims[1]!.conds.excluded).toBeUndefined());
});

describe("(a) 取得の時刻が分からない日ばかり：単独の値も断ったわけを持つ", () => {
  const pr = rainOf(fakeStore({ days: rows(() => 2), other: "ready", kind: "fixed", fetchedAt: null }));
  const c = pr.claims[0]!;
  it("値は refused（前は undetermined）", () => expect(c.value.why).toBe("refused"));
  it("断ったわけは、雨の答えの側と主張に同じもの", () => expect([typeof c.conds.refused?.why, c.conds.refused]).toEqual(["string", pr.a.refused]));
});

describe("(c) 時間帯の日：帯の入口のわけを、外した日のわけに", () => {
  const n1 = hoursOf(SUN_DAY.bands("2026-11-01", STATION).find((b) => b.id === "noon")!)[0]!;
  const H = (date: string, twice: boolean) =>
    Array.from({ length: 24 }, (_, i) => i + 1).flatMap((n) => {
      const r = { ...day(date, "actual", 18, 10, 0), n, temp: 10, rain: 0.5, sun: 0.5, humidity: 60, wind: 2, pressure: 1010 } as WeatherRow;
      return twice && n === n1 ? [r, { ...r, rain: 9 }] : [r];
    });
  const store = fakeStore({ days: rows(() => 2), other: "ready", kind: "fixed", fetchedAt: FIXED.fetchedAt, hours: Object.fromEntries([...D, ...B].map((d) => [d, H(d, d === "2026-11-01")])) });
  const pr = rainOf(store, ["noon"]);
  const want = [{ date: "2026-11-01", why: `予定の時刻が欠けた（${n1}時：同じ時刻が2つ）` }];
  it("雨の答えの側：11/1 は同じ時刻が 2 つで外した（前は値が無いと言った）", () => expect(pr.a.excluded?.rain?.map((x) => `${x.date} ${x.why}`).join(",")).toBe(want.map((x) => `${x.date} ${x.why}`).join(",")));
  it("単独の値の主張も同じわけ", () => expect(pr.claims[0]!.conds.excluded).toEqual(want));
});
