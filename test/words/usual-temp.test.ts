// 今日の最高・最低は「この時季としては」どの段か（shared/claims/usualTemp.ts・shared/words/usualTemp.ts）と、何もない日の一言。
// 物差しは本物の表（shared/usualRange.ts、高知 47893、12/22：最高 ふつう 12.1〜16.0・やや 9.8〜17.3・高め 8.1〜19.0、
// 最低 ふつう 1.1〜4.6・やや −0.1〜6.4・高め −1.6〜10.1）。
import { describe, expect, it } from "vitest";
import type { Claim } from "../../shared/claims/types";
import { usualQuietOf, usualTempClaimOf } from "../../shared/claims/usualTemp";
import { USUAL_WORDS } from "../../shared/usual";
import { WEIGHT_LINES } from "../../shared/weight/lines";
import { usualWeightOf } from "../../shared/weight/usualTemp";
import { judgeWord, sayOneOf } from "../../shared/words/rule";
import {
  USUAL_QUIET_BY_ID,
  USUAL_QUIET_MAIN,
  USUAL_QUIET_WORDS,
  USUAL_TEMP_BY_ID,
  USUAL_TEMP_MAIN,
  USUAL_TEMP_WORDS,
  type UsualTempInput,
} from "../../shared/words/usualTemp";

const ST = "47893";
const DAY = "2026-12-22";
type O = { kind?: "fixed" | "lower" | "upper"; g?: "observed" | "forecast" | "estimate"; date?: string; marks?: Record<string, true>; place?: string };
const claimOf = (item: "max" | "min", v: number, o: O = {}) =>
  ({ key: { place: o.place ?? ST, item, grain: "day", side: "value", span: { from: o.date ?? DAY, to: o.date ?? DAY } }, value: { kind: o.kind ?? "fixed", v, unit: "℃" }, marks: o.marks ?? {}, conds: {}, guarantee: o.g ?? "observed", source: "" }) as unknown as Claim;
const input = (item: "max" | "min", v: number, o: O = {}): UsualTempInput => {
  const c = usualTempClaimOf(DAY, claimOf(item, v, o));
  if (c.kind !== "ok") throw new Error(c.why);
  return { ...c, weight: usualWeightOf(c) };
};
const say = (i: UsualTempInput) => sayOneOf(USUAL_TEMP_MAIN, USUAL_TEMP_BY_ID, i, { baseDate: DAY });
const text = (i: UsualTempInput) => {
  const r = say(i);
  return r.kind === "accepted" ? r.text : null;
};
const quiet = (max: UsualTempInput, min: UsualTempInput) => {
  const r = sayOneOf(USUAL_QUIET_MAIN, USUAL_QUIET_BY_ID, usualQuietOf(max, min), { baseDate: DAY });
  return r.kind === "accepted" ? r.text : null;
};

describe("主張：今日の値を物差しに置く", () => {
  it("UT1 今日 1 日の観測・予報の値だけを受ける", () => {
    expect(usualTempClaimOf(DAY, claimOf("max", 14, { date: "2026-12-21" }))).toEqual({ kind: "none", why: "target" });
    expect(usualTempClaimOf(DAY, claimOf("max", 14, { marks: { insufficient: true } }))).toEqual({ kind: "none", why: "quality" });
    expect(usualTempClaimOf(DAY, claimOf("max", 14, { g: "estimate" }))).toEqual({ kind: "none", why: "guarantee" });
    expect(usualTempClaimOf(DAY, claimOf("max", 14, { kind: "upper" }))).toEqual({ kind: "none", why: "valueKind" });
    expect(usualTempClaimOf(DAY, claimOf("min", 3, { kind: "lower" }))).toEqual({ kind: "none", why: "valueKind" });
    expect(usualTempClaimOf(DAY, claimOf("max", 14, { place: "00000" }))).toEqual({ kind: "none", why: "noScale" });
    expect(input("max", 14).answer.word).toBe("ふつう");
  });
  it("UT1b 物差しを作った期間（2021-11〜2026-10）の日は言わない。次の日からは言う", () => {
    for (const k of ["max", "min"] as const) {
      const at = (date: string) => usualTempClaimOf(date, claimOf(k, 14, { date }));
      for (const date of ["2019-05-05", "2021-11-01", "2026-01-06", "2026-10-31"]) expect(at(date), date).toEqual({ kind: "none", why: "inTable" });
      expect(at("2026-11-01")).toMatchObject({ kind: "ok" });
    }
  });
});

describe("言葉：この時季としては", () => {
  it("UT2 確定・予報・速報", () => {
    expect(text(input("max", 14))).toBe("今日の最高気温は14.0℃、この時季としてはふつう");
    expect(text(input("max", 18, { g: "forecast" }))).toBe("今日の最高気温は18.0℃の予報、この時季としては高め");
    expect(text(input("min", -2, { marks: { provisional: true } }))).toBe("今日の最低気温は-2.0℃、この時季としてはかなり低い（速報値）");
  });

  it("UT3 境目ちょうどは内側（16.0 はふつう、17.3 はやや高め、19.0 は高め）", () => {
    expect(input("max", 16).answer.word).toBe("ふつう");
    expect(input("max", 17.3).answer.word).toBe("やや高め");
    expect(input("max", 19).answer.word).toBe("高め");
    expect(input("max", 19.1).answer.word).toBe("かなり高い");
  });

  it("UT4 ここまでの値は、動いても段が戻らない向きだけ言う", () => {
    expect(text(input("max", 18, { kind: "lower" }))).toBe("ここまでの最高気温は18.0℃、この時季としてはもう高め");
    expect(text(input("max", 13, { kind: "lower" }))).toBeNull(); // ふつう（このあと上がりうる）
    expect(text(input("max", 9, { kind: "lower" }))).toBeNull(); // 低い側（このあと上がりうる）
    expect(text(input("min", 0.5, { kind: "upper" }))).toBe("ここまでの最低気温は0.5℃、この時季としてはもうやや低め");
    expect(text(input("min", 3, { kind: "upper" }))).toBeNull();
    expect(text(input("min", 8, { kind: "upper" }))).toBeNull();
  });

  it("UT5 札に出すのは段が ±2 以上だけ", () => {
    expect(WEIGHT_LINES["usual.cardStep"].value.step).toBe(2);
    const shown = (i: UsualTempInput) => usualWeightOf(i).card;
    expect(shown(input("max", 14))).toBe(false);
    expect(shown(input("max", 17))).toBe(false);
    expect(shown(input("max", 18))).toBe(true);
    expect(shown(input("max", 25))).toBe(true);
    expect(shown(input("min", 0))).toBe(false);
    expect(shown(input("min", -1))).toBe(true);
  });

  it("UT6 互いに排他：どの値・種類でも成り立つ言葉は 1 つまで", () => {
    for (const item of ["max", "min"] as const)
      for (const kind of ["fixed", item === "max" ? "lower" : "upper"] as const)
        for (let v = -5; v <= 25; v += 0.5) {
          const i = input(item, v, { kind });
          const ok = USUAL_TEMP_WORDS.filter((w) => judgeWord(w, i, { baseDate: DAY }).verdict === "satisfied");
          expect(ok.length, `${item} ${kind} ${v}`).toBeLessThanOrEqual(1);
          if (kind === "fixed") expect(ok.length).toBe(1);
        }
  });

  it("UT7 段の名前は「ふつう」の正本だけ。平年の言葉を使わない", () => {
    for (const s of [-5, 0, 2, 5, 9, 14, 17, 18, 25]) for (const item of ["max", "min"] as const) {
      const r = say(input(item, s));
      if (r.kind === "accepted") expect(USUAL_WORDS).toContain(r.bindings.word);
    }
    for (const w of [...USUAL_TEMP_WORDS, ...USUAL_QUIET_WORDS]) for (const f of Object.values(w.forms)) expect(f).not.toMatch(/平年/);
  });

  it("UT8 基準日が違えば言わない", () => {
    expect(sayOneOf(USUAL_TEMP_MAIN, USUAL_TEMP_BY_ID, input("max", 14), { baseDate: "2026-12-23" }).kind).toBe("suppressed");
  });
});

describe("何もない日の一言", () => {
  it("UQ1 両方ふつう", () => {
    expect(quiet(input("max", 14), input("min", 3))).toBe("最高も最低も、この時季のふつうの範囲");
    expect(quiet(input("max", 14, { g: "forecast" }), input("min", 3))).toBe("予報では、最高も最低も、この時季のふつうの範囲");
  });
  it("UQ2 札の線の内側だが、どちらかがふつうでない日は段の名前で言う", () => {
    expect(quiet(input("max", 17), input("min", 3))).toBe("この時季としては、最高気温はやや高め、最低気温はふつう");
  });
  it("UQ3 札の線を越える値・ここまでの値・項目の取り違えでは言わない", () => {
    expect(quiet(input("max", 18), input("min", 3))).toBeNull();
    expect(quiet(input("max", 14, { kind: "lower" }), input("min", 3))).toBeNull();
    expect(quiet(input("max", 14), input("min", 3, { kind: "upper" }))).toBeNull();
    expect(quiet(input("min", 3), input("max", 14))).toBeNull();
  });
  it("UQ4 互いに排他", () => {
    for (const a of [10, 14, 17, 18]) for (const b of [0, 3, 5, 7]) {
      const i = usualQuietOf(input("max", a), input("min", b));
      expect(USUAL_QUIET_WORDS.filter((w) => judgeWord(w, i, { baseDate: DAY }).verdict === "satisfied").length).toBeLessThanOrEqual(1);
    }
  });
});
