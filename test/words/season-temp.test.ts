// 季節の中の暖かさの言葉（shared/words/seasonTemp.ts、外部設計レビュー STP-01・03・08・09、T-ST01・09・11・14・18）：
// 入力は本物の主張 seasonTempClaimOf（高知の本物の平年と、作った線）で作る。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { type SeasonNormals, seasonNormalsOf, seasonTempClaimOf } from "../../shared/claims/seasonTemp";
import type { Claim } from "../../shared/claims/types";
import { NORMAL_SPREAD } from "../../shared/normalSpread";
import { judgeWord, sayOneOf } from "../../shared/words/rule";
import { junOf, SEASON_MIN_DAYS, SEASON_TEMP_BY_ID, SEASON_TEMP_MAIN, SEASON_TEMP_WORDS, type SeasonTempInput } from "../../shared/words/seasonTemp";

const ST = "47893";
const kochi = seasonNormalsOf(ST, "1991〜2020", readFileSync("research/standing-normal/data/kochi_normals_1991-2020.csv", "utf8").trim().split("\n").slice(1).map((l) => l.split(",")).map(([md, , max]) => ({ md: md!, max: Number(max) })))!;
const claimOf = (v: number, kind: "fixed" | "lower" = "fixed", guarantee: "observed" | "forecast" = "observed") => ({ key: { place: ST, item: "max" }, value: { kind, v, unit: "℃" }, marks: {}, conds: {}, guarantee, source: "" }) as unknown as Claim;
const ALL_MD = Array.from({ length: 366 }, (_, i) => addDays("2024-01-01", i).slice(5));
const flatTable = [{ station: ST, period: { max: "t", min: "t", temp: "t" }, p: { max: ALL_MD.map(() => [1, 2, 3] as const), min: [], temp: [] } }] as unknown as typeof NORMAL_SPREAD;
function input(today: string, v: number, o: { kind?: "fixed" | "lower"; g?: "observed" | "forecast"; normals?: SeasonNormals; table?: typeof NORMAL_SPREAD } = {}): SeasonTempInput {
  const c = seasonTempClaimOf(today, claimOf(v, o.kind, o.g), o.normals ?? kochi, o.table ?? NORMAL_SPREAD);
  if (c.kind !== "ok") throw new Error(c.kind);
  return c;
}
const say = (i: SeasonTempInput, base = i.today) => sayOneOf(SEASON_TEMP_MAIN, SEASON_TEMP_BY_ID, i, { baseDate: base });
const text = (i: SeasonTempInput) => {
  const r = say(i);
  return r.kind === "accepted" ? r.text : null;
};

describe("一言（高知の本物の平年）", () => {
  it("確定・予報・ここまで（STP-01・03：「平年並み」と言わない、ここまでは主語を変える）", () => {
    expect(text(input("2026-12-19", 18.0))).toBe("今日の最高気温は、11月下旬ごろの平年と同じくらい");
    expect(text(input("2026-12-19", 18.0, { g: "forecast" }))).toBe("今日の最高気温は、11月下旬ごろの平年と同じくらいになる予報");
    expect(text(input("2026-12-19", 18.0, { kind: "lower" }))).toBe("ここまでの最高気温は、11月下旬ごろの平年と同じくらい");
    for (const w of SEASON_TEMP_WORDS) for (const f of Object.values(w.forms)) expect(f).not.toContain("平年並み");
  });
  it("いちばん寒いころより低い：確定と予報だけ。ここまでの観測では言わない（T-ST14：予報から途中の観測に変わっても寒い札にしない）", () => {
    expect(text(input("2026-12-19", 9.6))).toBe("今日の最高気温は、いちばん寒いころの平年より低い");
    expect(text(input("2026-12-19", 9.6, { g: "forecast" }))).toBe("今日の最高気温は、いちばん寒いころの平年より低くなる予報");
    expect(text(input("2026-12-19", 9.6, { kind: "lower" }))).toBeNull();
    expect(text(input("2026-12-19", 13.0, { kind: "lower" }))).toBeNull(); // 午前の途中の観測（段は低い側）
  });
  it("T-ST01 ここまでの値が上がると言う季節が変わる：どの値でも「今日の最高気温」とは言わない", () => {
    const at18 = say(input("2026-12-19", 18.0, { kind: "lower" }));
    const at21 = say(input("2026-12-19", 21.0, { kind: "lower" }));
    expect(at18.kind === "accepted" && at21.kind === "accepted" && at18.bindings.jun !== at21.bindings.jun).toBe(true);
    for (const r of [at18, at21]) expect(r.kind === "accepted" && r.text.startsWith("ここまでの最高気温は、")).toBe(true);
  });
  it("段 ±1 は言わない（ふつうの幅のすぐ外まで）", () => {
    expect(input("2026-12-19", 16.5).step).toBe(1);
    expect(text(input("2026-12-19", 16.5))).toBeNull();
  });
  it("一言の 3 つの部分をつなぐと文と同じ（太字にする語は旬）", () => {
    const r = say(input("2026-12-19", 18.0, { g: "forecast" }));
    if (r.kind !== "accepted") throw new Error();
    expect(`${r.bindings.head}${r.bindings.word}${r.bindings.tail}`).toBe(r.text);
    expect([r.bindings.word, r.bindings.side, r.bindings.repLabel]).toEqual(["11月下旬", "warm", "11/23"]);
  });
});

describe("作った線での境目", () => {
  /** 今日から n 日前に平年がちょうど v になる、なだらかな線（それより前は高く、後は低い）。 */
  const slope = (today: string, back: number): SeasonNormals => ({ station: ST, period: "t", max: new Map(Array.from({ length: 367 }, (_, k) => [addDays(today, k - 183).slice(5), k - 183 <= -back ? 20 : 10])) });
  it("T-ST09 13 日・14 日・15 日のずれ：14 日から言う", () => {
    const got = [13, 14, 15].map((n) => {
      const i = input("2026-12-19", 20, { normals: slope("2026-12-19", n), table: flatTable });
      return [i.chosen!.repDays, text(i) != null];
    });
    expect(SEASON_MIN_DAYS).toBe(14);
    expect(got).toEqual([[-13, false], [-14, true], [-15, true]]);
  });
  it("T-ST11 1 年のいちばん高い平年とちょうど同じなら交点（「より高い」と言わない）、超えれば言う", () => {
    const n = { station: ST, period: "t", max: new Map(ALL_MD.map((md) => [md, md === "08-10" ? 20 : 10])) } as SeasonNormals;
    expect(text(input("2026-12-19", 20, { normals: n, table: flatTable }))).toBe("今日の最高気温は、8月上旬ごろの平年と同じくらい");
    expect(text(input("2026-12-19", 20.5, { normals: n, table: flatTable }))).toBe("今日の最高気温は、いちばん暑いころの平年より高い");
    expect(text(input("2026-12-19", 20.5, { normals: n, table: flatTable, kind: "lower" }))).toBe("ここまでの最高気温は、すでにいちばん暑いころの平年より高い");
  });
  it("旬の境目（10・11・20・21 日）", () => {
    expect(["2026-11-10", "2026-11-11", "2026-11-20", "2026-11-21"].map(junOf)).toEqual(["11月上旬", "11月中旬", "11月中旬", "11月下旬"]);
  });
  it("T-ST18 読み上げだけでも確定・予報・ここまでが分かる（文の頭と終わりが違う）", () => {
    const t = ["fixed", "forecast", "lower"].map((k) => text(input("2026-12-19", 18, k === "forecast" ? { g: "forecast" } : k === "lower" ? { kind: "lower" } : {})));
    expect(new Set(t).size).toBe(3);
  });
  it("条件を 1 つずつ外すと誤りが出る（どの条件も効いている）", () => {
    const cases: [string, SeasonTempInput, string][] = [
      ["today", input("2026-12-19", 18), "2026-12-20"],
      ["step.far", input("2026-12-19", 16.5), "2026-12-19"],
      ["match", input("2026-12-19", 20, { normals: slope("2026-12-19", 13), table: flatTable }), "2026-12-19"],
      ["value.whole", input("2026-12-19", 18, { kind: "lower" }), "2026-12-19"],
    ];
    for (const [cond, i, base] of cases) {
      const r = SEASON_TEMP_BY_ID.get("season.max.match")!;
      expect(judgeWord(r, i, { baseDate: base }).verdict).not.toBe("satisfied");
      const loose = { ...r, conditions: r.conditions.filter((x) => x.id !== cond), forms: { ...r.forms, soFar: "x" } }; // 言い方の鍵の見張り（form）も外す
      expect(judgeWord(loose, i, { baseDate: base }).verdict, cond).toBe("satisfied");
    }
    const lowCold = input("2026-12-19", 9.6, { kind: "lower" });
    const below = SEASON_TEMP_BY_ID.get("season.max.belowMin")!;
    expect(judgeWord({ ...below, conditions: below.conditions.filter((x) => x.id !== "value.whole"), forms: { ...below.forms, soFar: "x" } }, lowCold, { baseDate: "2026-12-19" }).verdict).toBe("satisfied");
  });
  it("主文はどの入力でも高々 1 つ（高知の本物で 1 年の毎日 × 8℃〜34℃）", () => {
    for (let k = 0; k < 365; k += 5)
      for (let v = 8; v <= 34; v += 2)
        for (const o of [{}, { g: "forecast" as const }, { kind: "lower" as const }]) {
          const i = input(addDays("2026-01-01", k), v, o);
          expect(SEASON_TEMP_WORDS.filter((r) => judgeWord(r, i, { baseDate: i.today }).verdict === "satisfied").length).toBeLessThanOrEqual(1);
        }
  });
});
