// 比べ方の計画を入口で一度だけ確かめて固定する（12/15 意味の鍵の再審査 K2-02・K2-03、R06・R08・R18）。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { claimKeyText, monthRainClaims, yearRainClaims } from "../../shared/claims/period";
import { type ComparePlan, planFor, planOf } from "../../shared/claims/plan";
import { addDays } from "../../shared/dates";
import { sameWeekdayBack } from "../../shared/prevYear";

const nov = Array.from({ length: 30 }, (_, i) => addDays("2026-11-01", i));
const feb = Array.from({ length: 11 }, (_, i) => addDays("2024-02-19", i)); // 2/19〜29
const S = { rain: 1, q: {} };
const why = (f: () => unknown) => {
  try {
    f();
    return "通った";
  } catch (e) {
    return String((e as Error).message);
  }
};
const month = (plan: ComparePlan, place = "47893") => monthRainClaims({ place, grain: "month", plan, a: S, b: S, pair: undefined });
const bandsOf = (cs: ReturnType<typeof month>) => cs.map((c) => claimKeyText(c.key).split("|")[6] + (c.key.side === "diff" ? `/${claimKeyText(c.key).split("|")[10]}` : "")).join(" ");

describe("相手の無い日も確かめる（K2-02・R08）", () => {
  const ok = planFor("calendar", feb);
  it("選んだ日々から作ると、相手の無い日は 2/29 だけ", () => expect([ok.a.length, ok.onlyA, ok.onlyB]).toEqual([10, ["2024-02-29"], []]));
  it("相手のある 2/19 を両側の相手の無い日に移した計画は断る", () =>
    expect(why(() => planOf({ partner: "calendar", a: feb.slice(1, 10), b: feb.slice(1, 10).map((d) => `2023${d.slice(4)}`), onlyA: ["2024-02-19", "2024-02-29"], onlyB: ["2023-02-19"] }))).toBe(
      "比べ方の計画：2024-02-19 は相手のある日（相手の無い日に入れない）",
    ));
  it("B の相手の無い日は 2/29 だけ", () =>
    expect(why(() => planOf({ partner: "calendar", a: feb.slice(1, 10), b: feb.slice(1, 10).map((d) => `2023${d.slice(4)}`), onlyB: ["2023-02-19"] }))).toBe("比べ方の計画：2023-02-19 は B の相手の無い日（2/29）ではない"));
  it("前年同曜日に相手の無い日は無い", () => expect(why(() => planOf({ partner: "sameWeekday", a: nov, b: nov.map(sameWeekdayBack), onlyA: ["2026-12-01"] }))).toBe("比べ方の計画：前年同曜日に相手の無い日は無い"));
  it("相手の無い日が日の順でない・暦に無い日も断る", () => {
    expect(why(() => planOf({ partner: "calendar", a: [], b: [], onlyA: ["2028-02-29", "2024-02-29"] }))).toBe("比べ方の計画：日の順でない、または同じ日が 2 つある");
    expect(why(() => planOf({ partner: "calendar", a: [], b: [], onlyA: ["2025-02-29"] }))).toBe("比べ方の計画：暦に無い日 2025-02-29");
  });
});

describe("planOf を通った計画だけを主張が受ける（R18）", () => {
  it("形の同じ手作りの計画は断る（7 日ずらした B でも、正しい B でも）", () => {
    const fake = { partner: "sameWeekday", a: nov, b: nov.map((d) => addDays(d, -371)), onlyA: [], onlyB: [], bands: null } as ComparePlan;
    expect(why(() => month(fake))).toBe("比べ方の計画：planOf で作っていない計画は受けない");
    expect(why(() => month({ ...planFor("sameWeekday", nov) }))).toBe("比べ方の計画：planOf で作っていない計画は受けない");
  });
  it("地点の無い主張は作らない", () => expect(why(() => month(planFor("sameWeekday", nov), ""))).toBe("期間の主張：地点が無い"));
  it("年の主張も同じ", () => expect(why(() => yearRainClaims({ place: "47893", grain: "year", plan: { ...planFor("calendar", feb) }, a: S, b: S, pair: undefined }))).toBe("比べ方の計画：planOf で作っていない計画は受けない"));
});

describe("帯は一度だけ読んで固定する（K2-03・R06）", () => {
  it("一度しか読めない反復子で渡しても、今年・前年・差の両側がみな朝", () => expect(bandsOf(month(planFor("sameWeekday", nov, new Set(["morning"]).values())))).toBe("morning morning morning/morning"));
  it("Set・配列・反復子で同じ計画", () => {
    const ks = [new Set(["noon", "morning"]), ["noon", "morning"], new Set(["morning", "noon"]).values()].map((b) => JSON.stringify(planFor("sameWeekday", nov, b).bands));
    expect(ks).toEqual(Array(3).fill('["morning","noon"]'));
  });
});

describe("作った計画は書き換えられない", () => {
  it("組の日を足そうとすると投げる", () => expect(why(() => (planFor("sameWeekday", nov).a as string[]).push("2026-12-01"))).toContain("object is not extensible"));
});
