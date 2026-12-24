// 最初に登録する言葉（言葉の成立条件の共通仕様 第 3 版 10.1・10.2）：1 mm 以上の雨が無い日の続きと、最後に雨が降った日。
// 主張は公開の入口（aggregateOf）から作る。反証の試験 WT-07・13・14・15・18・19 と、言い方を持たない保証を断ること（W2-04）。
import { describe, expect, it } from "vitest";
import { withRainDryNow } from "../../shared/claims/rainDry";
import type { WeatherRow } from "../../shared/types";
import { fallbackErrors } from "../../shared/words/fallback";
import { RAIN_DRY, RAIN_DRY_BY_ID, RAIN_DRY_LAST, RAIN_DRY_STREAK, type StreakInput } from "../../shared/words/rainDry";
import { judgeWord, type WordContext, type WordRule, sayOneOf, sayWord } from "../../shared/words/rule";
import { type AggDay, aggregateOf } from "../../shared/wpe/publicPeriod";

const FETCHED = Date.parse("2026-11-11T03:00:00Z"); // 11/11 の朝に取得（11/10 までは終わっている）
const row = (date: string, rain: number): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 15, min: 5, rain, sun: 5 });
const D = Array.from({ length: 10 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`); // 11/1〜11/10
const FRAME = { from: "2026-11-01", to: "2026-11-11" };
const BASE: WordContext = { baseDate: "2026-11-11" };
/** prov：確定前（速報）の日。入口の facts.provisional から渡す（呼ぶ側が申告しない）。 */
const input = (rain: (number | null)[], frame = FRAME, where = "47893", prov: readonly string[] = []): StreakInput => {
  const days: AggDay[] = D.map((d, i) => ({ date: d, row: rain[i] == null ? null : row(d, rain[i]!), fixed: !prov.includes(d), fetchedAt: FETCHED }));
  const a = aggregateOf("streak.dryDays", where, days, frame);
  const finding = a.result && "finding" in a.result ? a.result.finding : undefined;
  if (!finding || !a.facts) throw new Error("主張が作れない");
  return withRainDryNow({ finding, meaning: "streak.dryDays", where, frame, provisional: a.facts.provisional });
};

// 例（入力 → 期待する言葉）。WT-18 でも使う。
type Case = { name: string; start: string; in: () => StreakInput; ctx?: WordContext; want: string | null; text?: string; not?: string };
const R = {
  exact: [0, 0, 0, 0, 0, 3, 0, 0, 0, 0], // 11/6 に 3 mm、11/7〜10 は 1 mm 未満
  gap: [0, 0, 0, 0, 0, 3, 0, null, 0, 0], // 11/8 が欠け
  open: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // 期間の頭から 1 mm 未満
  exact0: [0, 0, 0, 0, 0, 0, 0, 0, 0, 2], // 昨日が雨（確定 0）
  gap0: [0, 0, 0, 0, 0, 3, 0, 0, 0, null], // 昨日が欠け（範囲 0〜4）
  open0: [0, 0, 0, 0, 0, 0, 0, 0, 0, null], // 昨日が欠け、頭まで雨が無い（下限 0）
} satisfies Record<string, (number | null)[]>;
// 1 つの欄だけを変えた主張（照らしの条件を 1 つずつ確かめる。言葉の層は演算の契約を信じず、自分で照らす）
const tamper = (i: StreakInput, f: Partial<StreakInput["finding"]>, o: Partial<StreakInput> = {}): StreakInput => withRainDryNow({ ...i, ...o, finding: { ...i.finding, ...f } });
const KIND = { fixed: "exact", range: "gap", atLeast: "open" } as const;
const WORDS: { id: string; kind: keyof typeof KIND; text: string }[] = [
  { id: "rain.dry.streak.fixed", kind: "fixed", text: "昨日まで、1 mm 以上の雨が無い日が 4 日続いています" },
  { id: "rain.dry.streak.range", kind: "range", text: "昨日まで、1 mm 以上の雨が無い日は 2〜4 日続いています" },
  { id: "rain.dry.streak.atLeast", kind: "atLeast", text: "昨日まで、1 mm 以上の雨が無い日が少なくとも 10 日続いています" },
  { id: "rain.dry.lastRain.fixed", kind: "fixed", text: "昨日までの記録で、最後に 1 mm 以上の雨が降ったのは 5 日前（2026-11-06）です" },
  { id: "rain.dry.lastRain.range", kind: "range", text: "昨日までの記録で、最後に 1 mm 以上の雨が降ったのは 3〜5 日前です" },
  { id: "rain.dry.unseen.atLeast", kind: "atLeast", text: "昨日まで少なくとも 10 日間、1 mm 以上の雨は確かめられていません" },
];
const CASES: Case[] = WORDS.flatMap((w): Case[] => {
  const pos = () => input(R[KIND[w.kind]]);
  const others = (Object.keys(KIND) as (keyof typeof KIND)[]).filter((k) => k !== w.kind);
  return [
    { name: `${w.id}：成り立つ`, start: w.id, in: pos, want: w.id, text: w.text },
    { name: `${w.id}：0 日（WT-14）`, start: w.id, in: () => input(R[`${KIND[w.kind]}0` as keyof typeof R]), want: null, not: w.id },
    ...others.map((k): Case => ({ name: `${w.id}：値の種類が違う（${k}）`, start: w.id, in: () => input(R[KIND[k]]), want: null, not: w.id })),
    { name: `${w.id}：別の意味`, start: w.id, in: () => ({ ...pos(), meaning: "period.rainTotal" }), want: null, not: w.id },
    { name: `${w.id}：期間の終わりが基準日でない`, start: w.id, in: () => tamper(pos(), {}, { frame: { ...FRAME, to: "2026-11-10" } }), want: null, not: w.id },
    { name: `${w.id}：続きの終わりが昨日でない`, start: w.id, in: () => tamper(pos(), { subject: { ...pos().finding.subject, to: "2026-11-09" } }), want: null, not: w.id },
    { name: `${w.id}：観測と言えない系列（言い方が無い、W2-04）`, start: w.id, in: () => tamper(pos(), { var: { id: "day.rain", origin: "fc" } }), want: null, not: w.id },
    // R4-03：主張の変数・閾値・向きを照らす（意味の名前は同じまま、主張の欄だけを替える）
    { name: `${w.id}：主張の向きが雨の日の続き（meets 1、R4-03）`, start: w.id, in: () => tamper(pos(), { params: { ...pos().finding.params, meets: 1 } }), want: null, not: w.id },
    { name: `${w.id}：主張の閾値が文と違う（atLeast 5、R4-03）`, start: w.id, in: () => tamper(pos(), { params: { ...pos().finding.params, atLeast: 5 } }), want: null, not: w.id },
    { name: `${w.id}：主張の変数が雨でない（R4-03）`, start: w.id, in: () => tamper(pos(), { var: { ...pos().finding.var, id: "day.sun" } }), want: null, not: w.id },
    // R4-05：数えた日に確定前（速報）の日があれば、同じ言葉に「（速報値を含む）」
    { name: `${w.id}：昨日が速報（R4-05）`, start: w.id, in: () => input(R[KIND[w.kind]], FRAME, "47893", ["2026-11-10"]), want: w.id, text: `${w.text}（速報値を含む）` },
  ];
});
CASES.push(
  { name: "言い分け：確定でなく範囲", start: "rain.dry.streak.fixed", in: () => input(R.gap), want: "rain.dry.streak.range" },
  { name: "言い分け：確定でなく少なくとも", start: "rain.dry.streak.fixed", in: () => input(R.open), want: "rain.dry.streak.atLeast" },
  { name: "WT-15：頭まで続けば最後の雨の日を言わない", start: "rain.dry.lastRain.fixed", in: () => input(R.open), want: "rain.dry.unseen.atLeast" },
  { name: "WT-13：1 mm 未満の雨が毎日でも、雨なしとは言わない", start: "rain.dry.streak.fixed", in: () => input([0.5, 0.5, 0.5, 0.5, 0.5, 3, 0.5, 0.5, 0.5, 0.5]), want: "rain.dry.streak.fixed", text: "昨日まで、1 mm 以上の雨が無い日が 4 日続いています" },
  { name: "R4-05：最後の雨の日（edge）が速報なら添える", start: "rain.dry.lastRain.fixed", in: () => input(R.exact, FRAME, "47893", ["2026-11-06"]), want: "rain.dry.lastRain.fixed", text: "昨日までの記録で、最後に 1 mm 以上の雨が降ったのは 5 日前（2026-11-06）です（速報値を含む）" },
  { name: "R4-05：速報の日が数えた日の外（最後の雨より前）なら添えない", start: "rain.dry.streak.fixed", in: () => input(R.exact, FRAME, "47893", ["2026-11-05"]), want: "rain.dry.streak.fixed", text: "昨日まで、1 mm 以上の雨が無い日が 4 日続いています" },
  { name: "基準日が違えば出さない", start: "rain.dry.streak.fixed", in: () => input(R.exact), ctx: { baseDate: "2026-11-12" }, want: null },
  // R4-11：保証の印と中身が食い違う主張では言わない（印だけ・中身だけを信じない）
  { name: "R4-11：中身は範囲なのに印が確定（lower・upper を消した）なら言わない", start: "rain.dry.streak.fixed", in: () => tamper(input(R.gap), { lower: undefined, upper: undefined }), want: null },
  { name: "R4-11：中身は確定なのに印が範囲なら言わない", start: "rain.dry.streak.fixed", in: () => tamper(input(R.exact), { lower: ["n"], upper: ["most"] }), want: null },
  { name: "R4-11：中身は範囲なのに印が下限だけなら言わない", start: "rain.dry.streak.fixed", in: () => tamper(input(R.gap), { upper: undefined }), want: null },
);
// R4-15：確定・範囲・少なくともは排他の言い分けなので、並び（RAIN_DRY_STREAK・RAIN_DRY_LAST）から選ぶ。「成り立たない」例はその言葉だけを判定する。
const groupOf = (id: string): readonly string[] => ((RAIN_DRY_STREAK as readonly string[]).includes(id) ? RAIN_DRY_STREAK : RAIN_DRY_LAST);
const outcome = (rules: ReadonlyMap<string, WordRule<StreakInput>>, c: Case) => {
  const r = c.not != null ? sayWord(c.not, rules, c.in(), c.ctx ?? BASE) : sayOneOf(groupOf(c.start), rules, c.in(), c.ctx ?? BASE);
  return { r, id: r.kind === "accepted" ? r.wordId : null };
};
const ok = (rules: ReadonlyMap<string, WordRule<StreakInput>>, c: Case) => {
  const { r, id } = outcome(rules, c);
  if (c.not != null) return id !== c.not;
  return id === c.want && (c.text == null || (r.kind === "accepted" && r.text === c.text));
};
const say = (rules: ReadonlyMap<string, WordRule<StreakInput>>, c: Case) => outcome(rules, c).r;

describe("続いた日数と最後の雨の言葉（10.1・10.2）", () => {
  for (const c of CASES)
    it(c.name, () => {
      const r = say(RAIN_DRY_BY_ID, c);
      const id = r.kind === "accepted" ? r.wordId : null;
      if (c.not != null) expect(id).not.toBe(c.not);
      else expect(id).toBe(c.want);
      if (r.kind === "accepted" && c.text) expect(r.text).toBe(c.text);
      if (r.kind === "accepted") {
        expect(r.text).not.toMatch(/雨なし|雨が無い日が 0|少なくとも 0/);
        expect(r.text.startsWith("昨日まで")).toBe(true); // WT-19：今を言わない
      }
    });
  it("言い分けで、使った主張・試した言葉を残す", () => {
    const r = say(RAIN_DRY_BY_ID, CASES.find((c) => c.name === "言い分け：確定でなく範囲")!);
    expect(r).toMatchObject({ kind: "accepted", above: [], tried: ["rain.dry.streak.fixed", "rain.dry.streak.range"], evidence: ["streak.dryDays@47893:2026-11-01..2026-11-11"], form: "observed" });
  });
  it("R4-15 並びの中で 2 つ以上が同時に成り立たない（全部の例で）・縮退の並びは使わない", () => {
    for (const c of CASES)
      for (const g of [RAIN_DRY_STREAK, RAIN_DRY_LAST]) {
        const sat = g.filter((id) => judgeWord(RAIN_DRY_BY_ID.get(id)!, c.in(), c.ctx ?? BASE).verdict === "satisfied");
        expect(sat.length, `${c.name}：${sat.join("、")}`).toBeLessThanOrEqual(1);
      }
    expect(RAIN_DRY.filter((r) => r.fallbackIds.length > 0).map((r) => r.id)).toEqual([]);
    expect([...RAIN_DRY_STREAK, ...RAIN_DRY_LAST].sort()).toEqual(RAIN_DRY.map((r) => r.id).sort());
  });
  it("出さないときは、言葉ごと・条件ごとの答えを残す", () => {
    const r = say(RAIN_DRY_BY_ID, CASES.find((c) => c.name === "rain.dry.streak.fixed：0 日（WT-14）")!);
    expect(r.kind).toBe("suppressed");
    if (r.kind === "suppressed") expect(r.verdicts["rain.dry.streak.fixed"]!["n.positive"]).toBe("violated");
  });
  it("台帳の縮退：無い ID も循環も無い", () => {
    expect(fallbackErrors(RAIN_DRY)).toEqual([]);
  });
});

describe("WT-18：条件を 1 つずつ外すと、どれかの例が落ちる", () => {
  for (const r of RAIN_DRY)
    for (const c of [...r.conditions.map((x) => x.id), "form"])
      it(`${r.id} の ${c}`, () => {
        // 条件をいつも成立にした台帳（form は言い方を全部の保証に足す）
        const broken: WordRule<StreakInput> =
          c === "form"
            ? { ...r, formOf: () => "observed" }
            : { ...r, conditions: r.conditions.map((x) => (x.id === c ? { ...x, evaluate: () => "satisfied" as const } : x)) };
        const rules = new Map(RAIN_DRY_BY_ID);
        rules.set(r.id, broken);
        expect(CASES.every((k) => ok(RAIN_DRY_BY_ID, k))).toBe(true);
        const caught = CASES.some((k) => !ok(rules, k));
        expect(caught).toBe(true);
      });
});
