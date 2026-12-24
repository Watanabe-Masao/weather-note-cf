// 季節の中の暖かさの言葉（shared/words/seasonTemp.ts、外部設計レビュー STP-01・03・08・09、T-ST01・09・11・14・18）：
// 入力は本物の主張 seasonTempClaimOf（高知の本物の平年と、作った線）で作る。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { feelOf, type SeasonNormals, seasonNormalsOf, seasonTempClaimOf, thirdOf } from "../../shared/claims/seasonTemp";
import type { Claim } from "../../shared/claims/types";
import { NORMAL_SPREAD } from "../../shared/normalSpread";
import { seasonOf } from "../../shared/seasonCalendar";
import { WEIGHT_LINES } from "../../shared/weight/lines";
import { seasonWeightOf } from "../../shared/weight/seasonTemp";
import { judgeWord, sayOneOf } from "../../shared/words/rule";
import { junOf, SEASON_TEMP_BY_ID, SEASON_TEMP_MAIN, SEASON_TEMP_WORDS, type SeasonTempInput } from "../../shared/words/seasonTemp";

const ST = "47893";
const kochi = seasonNormalsOf(ST, "1991〜2020", readFileSync("research/standing-normal/data/kochi_normals_1991-2020.csv", "utf8").trim().split("\n").slice(1).map((l) => l.split(",")).map(([md, , max]) => ({ md: md!, max: Number(max) })))!;
const claimOf = (v: number, kind: "fixed" | "lower" = "fixed", guarantee: "observed" | "forecast" = "observed", date = "2026-12-19") => ({ key: { place: ST, item: "max", grain: "day", side: "value", span: { from: date, to: date } }, value: { kind, v, unit: "℃" }, marks: {}, conds: {}, guarantee, source: "" }) as unknown as Claim;
const ALL_MD = Array.from({ length: 366 }, (_, i) => addDays("2024-01-01", i).slice(5));
const flatTable = [{ station: ST, period: { max: "t", min: "t", temp: "t" }, p: { max: ALL_MD.map(() => [1, 2, 3] as const), min: [], temp: [] } }] as unknown as typeof NORMAL_SPREAD;
function input(today: string, v: number, o: { kind?: "fixed" | "lower"; g?: "observed" | "forecast"; normals?: SeasonNormals; table?: typeof NORMAL_SPREAD } = {}): SeasonTempInput {
  const c = seasonTempClaimOf(today, claimOf(v, o.kind, o.g, today), o.normals ?? kochi, o.table ?? NORMAL_SPREAD);
  if (c.kind !== "ok") throw new Error(c.kind);
  return { ...c, weight: seasonWeightOf(c) };
}
const seasonOfName = (d: string) => seasonOf(d).name;
const say = (i: SeasonTempInput, base = i.today) => sayOneOf(SEASON_TEMP_MAIN, SEASON_TEMP_BY_ID, i, { baseDate: base });
const text = (i: SeasonTempInput) => {
  const r = say(i);
  return r.kind === "accepted" ? r.text : null;
};

describe("一言（高知の本物の平年）", () => {
  it("確定・予報・ここまで（STP-01・03：「平年並み」と言わない、ここまでは主語を変える）", () => {
    // 秋の暖かい日（交点は同じ秋）は季節名を言わず旬で言う。
    expect(text(input("2026-10-20", 29.0))).toBe("今日の最高気温は、9月中旬ごろの平年と同じくらい");
    expect(text(input("2026-10-20", 29.0, { g: "forecast" }))).toBe("今日の最高気温は、9月中旬ごろの平年と同じくらいになる予報");
    expect(text(input("2026-10-20", 29.0, { kind: "lower" }))).toBe("ここまでの最高気温は、9月中旬ごろの平年と同じくらい");
    // 冬の暖かい日は春の側を指し、季節名で言う（12/20）。ここまでの値は季節名を言わない。
    expect(text(input("2026-12-19", 18.0))).toBe("春のような暖かさ");
    expect(text(input("2026-12-19", 18.0, { g: "forecast" }))).toBe("春のような暖かさになる予報");
    expect(text(input("2026-12-19", 18.0, { kind: "lower" }))).toBe("ここまでの最高気温は、3月下旬ごろの平年と同じくらい");
    for (const w of SEASON_TEMP_WORDS) for (const f of Object.values(w.forms)) expect(f).not.toContain("平年並み");
  });
  it("1 年の平年の端より低い日は言わない（12/19 渡辺さん「いちばん寒いころの平年より低い」は不要）。寒い側のここまでも言わない（T-ST14）", () => {
    expect(text(input("2026-12-19", 9.6))).toBeNull();
    expect(text(input("2026-12-19", 9.6, { g: "forecast" }))).toBeNull();
    expect(text(input("2026-12-19", 9.6, { kind: "lower" }))).toBeNull();
    expect(text(input("2026-12-19", 13.0, { kind: "lower" }))).toBeNull(); // 午前の途中の観測（段は低い側）
    expect(SEASON_TEMP_BY_ID.has("season.max.belowMin")).toBe(false);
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
  it("一言の 3 つの部分をつなぐと文と同じ（太字にする語は旬、季節名の一言では季節名）", () => {
    const r = say(input("2026-10-20", 29.0, { g: "forecast" }));
    if (r.kind !== "accepted") throw new Error();
    expect(`${r.bindings.head}${r.bindings.word}${r.bindings.tail}`).toBe(r.text);
    expect([r.bindings.word, r.bindings.side, r.bindings.basis]).toEqual(["9月中旬", "warm", ""]);
    const w = say(input("2026-12-19", 18.0, { g: "forecast" }));
    if (w.kind !== "accepted") throw new Error();
    expect(`${w.bindings.head}${w.bindings.word}${w.bindings.tail}`).toBe(w.text);
    expect([w.bindings.word, w.bindings.side, w.bindings.repLabel, w.bindings.basis]).toEqual(["春", "warm", "3/29", "最高気温は 3月下旬ごろの平年と同じくらいになる予報"]);
  });
  it("冬の暖かい日は春の側（picked は今日より後、chosen は近い秋の側のまま）", () => {
    const i = input("2026-12-19", 18.0);
    expect([i.pickRule, i.picked!.rep, i.chosen!.rep]).toEqual(["ahead", "2027-03-29", "2026-11-23"]);
    const spring = input("2026-04-10", 24.0);
    expect([spring.pickRule, spring.picked]).toEqual(["nearest", spring.chosen]);
  });
  it("感じの言葉の組：暖かい側は夏だけ暑さ、寒い側は冬だけ寒さ、起きない組は null", () => {
    expect([feelOf("warm", "春"), feelOf("warm", "夏"), feelOf("warm", "秋"), feelOf("warm", "冬")]).toEqual(["warm", "hot", "warm", null]);
    expect([feelOf("cold", "春"), feelOf("cold", "夏"), feelOf("cold", "秋"), feelOf("cold", "冬")]).toEqual(["cool", null, "cool", "cold"]);
  });
  // 1 年の毎日（3 日おき）× 27 通りの値を回す網羅の試験（手元で約 2 秒、CI で 5 秒を越えた日があった。上限は vitest.config.ts の 1 か所、#1179）。
  // 同じ (日, 値) の入力を 2 回作っていたのを 1 回にした（確かめることは前と同じ）。
  it("高知の本物で 1 年の毎日 × 8〜34℃：起きない組は出ず、季節名は今日と違う季節だけ、冬の暖かさは先の側（春、とても暖かい日だけ夏）", () => {
    const seen = new Set<string>();
    for (let k = 0; k < 365; k += 3)
      for (let v = 8; v <= 34; v += 1) {
        const i = input(addDays("2026-01-01", k), v);
        // 高知の冬に起こりうる最高（25℃まで）なら、冬の暖かさは春だけ。
        if (v <= 25 && seasonOfName(i.today) === "冬" && i.picked && i.step >= 2) {
          expect(i.pickRule, `${i.today} ${v}`).toBe("ahead");
          expect(seasonOfName(i.picked.rep), `${i.today} ${v}`).toBe("春");
        }
        if (!i.picked || Math.abs(i.step) < 2) continue;
        const target = seasonOfName(i.picked.rep);
        const l = i.now.like;
        if (target !== seasonOfName(i.today)) expect(feelOf(i.step > 0 ? "warm" : "cold", target), `${i.today} ${v}`).not.toBeNull();
        if (l) {
          expect(l.season).not.toBe(seasonOfName(i.today));
          seen.add(`${seasonOfName(i.today)}→${l.season}`);
          if (seasonOfName(i.today) === "冬" && i.step > 0 && i.pickRule === "ahead") expect(["春", "夏"]).toContain(l.season);
        }
      }
    expect(seen.has("冬→春")).toBe(true);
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
    expect(WEIGHT_LINES["season.days"].value.days).toBe(14);
    expect(got).toEqual([[-13, false], [-14, true], [-15, true]]);
  });
  it("T-ST11 1 年のいちばん高い平年とちょうど同じなら交点、超えれば言わない（端を越える言葉は不要、12/19 渡辺さん）", () => {
    const n = { station: ST, period: "t", max: new Map(ALL_MD.map((md) => [md, md === "08-10" ? 20 : 10])) } as SeasonNormals;
    // 12/19 は冬の暖かい日で、先の側の 8/10 は探す窓（183 日）の外：いちばん近い交点に戻るので季節名を言わず旬で言う（SW-02）。
    expect(input("2026-12-19", 20, { normals: n, table: flatTable }).pickRule).toBe("noAhead");
    expect(text(input("2026-12-19", 20, { normals: n, table: flatTable }))).toBe("今日の最高気温は、8月上旬ごろの平年と同じくらい");
    expect(text(input("2026-08-25", 20, { normals: n, table: flatTable }))).toBe("今日の最高気温は、8月上旬ごろの平年と同じくらい"); // 今日も交点も夏
    expect(text(input("2026-09-19", 20, { normals: n, table: flatTable }))).toBe("夏のような暑さ"); // 9月は秋
    expect(text(input("2026-12-19", 20.5, { normals: n, table: flatTable }))).toBeNull();
    expect(text(input("2026-12-19", 20.5, { normals: n, table: flatTable, kind: "lower" }))).toBeNull();
    expect(SEASON_TEMP_WORDS.map((w) => w.id)).toEqual(["season.max.like", "season.max.match", "season.max.match.soFar"]);
  });
  it("旬の境目（10・11・20・21 日）", () => {
    expect(["2026-11-10", "2026-11-11", "2026-11-20", "2026-11-21"].map((date) => junOf({ date, third: thirdOf(date) }))).toEqual(["11月上旬", "11月中旬", "11月中旬", "11月下旬"]);
  });
  it("T-ST18 読み上げだけでも確定・予報・ここまでが分かる（文の頭と終わりが違う）", () => {
    const t = ["fixed", "forecast", "lower"].map((k) => text(input("2026-12-19", 18, k === "forecast" ? { g: "forecast" } : k === "lower" ? { kind: "lower" } : {})));
    expect(new Set(t).size).toBe(3);
  });
  it("条件を 1 つずつ外すと誤りが出る（どの条件も効いている）", () => {
    const cases: [string, SeasonTempInput, string][] = [
      ["today", input("2026-10-20", 29), "2026-10-21"],
      ["step.far", input("2026-10-20", 27), "2026-10-20"],
      ["match", input("2026-12-19", 20, { normals: slope("2026-12-19", 13), table: flatTable }), "2026-12-19"],
      ["value.whole", input("2026-10-20", 29, { kind: "lower" }), "2026-10-20"],
      ["season.unlike", input("2026-12-19", 18), "2026-12-19"],
    ];
    for (const [cond, i, base] of cases) {
      const r = SEASON_TEMP_BY_ID.get("season.max.match")!;
      expect(judgeWord(r, i, { baseDate: base }).verdict).not.toBe("satisfied");
      const loose = { ...r, conditions: r.conditions.filter((x) => x.id !== cond), forms: { ...r.forms, soFar: "x" } }; // 言い方の鍵の見張り（form）も外す
      expect(judgeWord(loose, i, { baseDate: base }).verdict, cond).toBe("satisfied");
    }
  });
  it("季節名の主文の条件も、1 つずつ外すと誤りが出る", () => {
    const r = SEASON_TEMP_BY_ID.get("season.max.like")!;
    const cases: [string, SeasonTempInput, string][] = [
      ["season.like", input("2026-10-20", 29), "2026-10-20"],
      ["value.whole", input("2026-12-19", 18, { kind: "lower" }), "2026-12-19"],
    ];
    for (const [cond, i, base] of cases) {
      expect(judgeWord(r, i, { baseDate: base }).verdict).not.toBe("satisfied");
      const loose = { ...r, conditions: r.conditions.filter((x) => x.id !== cond), forms: { ...r.forms, soFar: "x" } };
      expect(judgeWord(loose, i, { baseDate: base }).verdict, cond).toBe("satisfied");
    }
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
