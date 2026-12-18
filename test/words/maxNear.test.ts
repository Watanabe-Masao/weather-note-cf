// 最初に登録する言葉（言葉の成立条件の共通仕様 第 3 版 10.3）：最高気温の前の日との比べ。
// 主張は X1 の正本（question・combine・x1DiffClaim）から作る。反証の試験 WT-07・09・16・18・21。
import { describe, expect, it } from "vitest";
import { x1DiffClaim } from "../../shared/x1/claim";
import { type Compared, combine, question } from "../../shared/x1/question";
import type { Quantity, X1Value } from "../../shared/x1/types";
import { fallbackErrors } from "../../shared/words/fallback";
import { MAX_NEAR, MAX_NEAR_BY_ID, type MaxNearInput } from "../../shared/words/maxNear";
import { type FormKey, type WordContext, type WordRule, sayOneOf } from "../../shared/words/rule";

const S = "47893";
const TODAY = "2026-12-18";
const BASE: WordContext = { baseDate: TODAY };
const at = (hm: string) => Date.parse(`${TODAY}T${hm}:00+09:00`);
const val = (date: string, v: number, quantity: Quantity, o: { T?: number; how?: "observed" | "forecast"; kind?: "fixed" | "lower"; provisional?: true; station?: string } = {}): X1Value => ({
  meaning: { station: o.station ?? S, item: "max", quantity, date, ...(o.T === undefined ? {} : { T: o.T }) },
  knowing: { v, digits: 1, kind: o.kind ?? "fixed", how: o.how ?? "observed", ...(o.provisional ? { provisional: true as const } : {}) },
  basis: { maker: o.how === "forecast" ? "VPFW50" : "amedas", readAt: at("15:30") },
});
const mk = (c: Compared): MaxNearInput => ({ compared: c, claim: x1DiffClaim(c) });
/** 今日と昨日（15 時までの観測）。 */
const tvy = (today: number, yday: number, o: Parameters<typeof val>[3] = {}) => {
  const q = question(S, TODAY, -1, TODAY, at("15:30"));
  return mk(combine(q, { state: "ok", value: val(TODAY, today, "upToT", { T: 15, ...o }) }, { state: "ok", value: val("2026-12-17", yday, "upToT", { T: 15 }) }));
};
/** 明日と今日（週間天気予報）。 */
const tmr = (tmrw: number, today: number) => {
  const q = question(S, TODAY, 1, TODAY, at("15:30"));
  const f = (d: string, v: number) => ({ state: "ok" as const, value: val(d, v, "dayForecast", { how: "forecast" }) });
  return mk(combine(q, f("2026-12-19", tmrw), f(TODAY, today)));
};
/** 昨日と一昨日（日の最高）。 */
const past = (yday: number, before: number) => {
  const q = question(S, "2026-12-17", -1, TODAY, at("15:30"));
  return mk(combine(q, { state: "ok", value: val("2026-12-17", yday, "day") }, { state: "ok", value: val("2026-12-16", before, "day") }));
};
const GROUPS = {
  todayVsYesterday: ["temp.max.todayVsYesterday.higher", "temp.max.todayVsYesterday.lower", "temp.max.todayVsYesterday.same"],
  tomorrowVsToday: ["temp.max.tomorrowVsToday.higher", "temp.max.tomorrowVsToday.lower", "temp.max.tomorrowVsToday.same"],
  pastPair: ["temp.max.pastPair.higher", "temp.max.pastPair.lower", "temp.max.pastPair.same"],
};
const ALL = Object.values(GROUPS).flat();
type Case = { name: string; in: () => MaxNearInput; ctx?: WordContext; want: string | null; text?: string; not?: string };
// 言葉ごとの成り立つ例（言い方の文も確かめる）
const POS: Record<string, { in: () => MaxNearInput; text: string }> = {
  "temp.max.todayVsYesterday.higher": { in: () => tvy(18, 15), text: "今日 15 時までの最高気温は、昨日の同じ時刻までより 3.0℃ 高い" },
  "temp.max.todayVsYesterday.lower": { in: () => tvy(13.5, 15), text: "今日 15 時までの最高気温は、昨日の同じ時刻までより 1.5℃ 低い" },
  "temp.max.todayVsYesterday.same": { in: () => tvy(15.04, 14.96), text: "今日 15 時までの最高気温は、昨日の同じ時刻までと同じ" },
  "temp.max.tomorrowVsToday.higher": { in: () => tmr(20, 17), text: "明日の最高気温は、今日より 3.0℃ 高くなる予報" },
  "temp.max.tomorrowVsToday.lower": { in: () => tmr(15, 17), text: "明日の最高気温は、今日より 2.0℃ 低くなる予報" },
  "temp.max.tomorrowVsToday.same": { in: () => tmr(17, 17), text: "明日の最高気温は、今日と同じ予報" },
  "temp.max.pastPair.higher": { in: () => past(18, 15), text: "昨日の最高気温は、一昨日より 3.0℃ 高かった" },
  "temp.max.pastPair.lower": { in: () => past(12, 15), text: "昨日の最高気温は、一昨日より 3.0℃ 低かった" },
  "temp.max.pastPair.same": { in: () => past(15, 15), text: "昨日の最高気温は、一昨日と同じだった" },
};
const key = (i: MaxNearInput, k: Partial<MaxNearInput["claim"]["key"]>): MaxNearInput => ({ ...i, claim: { ...i.claim, key: { ...i.claim.key, ...k } as MaxNearInput["claim"]["key"] } });
const q = (i: MaxNearInput, o: Partial<Compared["q"]>): MaxNearInput => ({ ...i, compared: { ...i.compared, q: { ...i.compared.q, ...o } } as Compared });
const CASES: Case[] = Object.entries(POS).flatMap(([id, p]): Case[] => [
  { name: `${id}：成り立つ`, in: p.in, want: id, text: p.text },
  { name: `${id}：基準日が 1 日ずれる（W2-01）`, in: p.in, ctx: { baseDate: "2026-12-19" }, want: null, not: id },
  { name: `${id}：差の主張の地点が違う（WT-07）`, in: () => key(p.in(), { place: "44132" }), want: null, not: id },
  { name: `${id}：差の主張の日が違う`, in: () => key(p.in(), { span: { from: "2026-12-01", to: "2026-12-01" } }), want: null, not: id },
  { name: `${id}：差の主張の T が違う`, in: () => key(p.in(), { upTo: 12 }), want: null, not: id },
  { name: `${id}：確定前の値を含む`, in: () => { const i = p.in(); return { ...i, claim: { ...i.claim, marks: { ...i.claim.marks, provisional: true as const } } }; }, want: null, not: id },
  { name: `${id}：比べが成り立たない（差の主張だけ残る）`, in: () => { const i = p.in(); return { ...i, compared: { state: "no" as const, q: i.compared.q, why: { state: "none" as const, why: "無い" }, later: { state: "none" as const, why: "無い" }, earlier: { state: "none" as const, why: "無い" } } }; }, want: null, not: id },
  { name: `${id}：知り方と量の組が言い方に無い`, in: () => { const i = p.in(); // 予報なのに日の最高、観測の 1〜T 時なのに予報、観測の日の最高なのに予報の量（T は変えない）
    return q(i, i.compared.q.how === "forecast" ? { quantity: { q: "day" } } : i.compared.q.quantity.q === "upToT" ? { how: "forecast" } : { quantity: { q: "sameForecast" } }); }, want: null, not: id },
  ...(id.endsWith(".same") ? [] : [{ name: `${id}：差の主張が確定でない（R4-02）`, in: () => { const i = p.in(); return { ...i, claim: { ...i.claim, value: { ...i.claim.value, kind: id.endsWith(".higher") ? ("lower" as const) : ("upper" as const) } } }; }, want: null, not: id } as Case]),
  ...Object.keys(POS).filter((o) => o !== id && o.split(".").slice(0, 3).join(".") === id.split(".").slice(0, 3).join(".")).map((o): Case => ({ name: `${id}：向きが違う（${o}）`, in: POS[o]!.in, want: null, not: id })),
]);
CASES.push(
  { name: "WT-21 両側を丸めてから引く（20.04 と 19.96 は 20.0 と 20.0 → 同じ）", in: () => tvy(20.04, 19.96), want: "temp.max.todayVsYesterday.same" },
  { name: "WT-21 丸める前の差 0.12 でも、見せる数は 20.1 − 20.0 = 0.1", in: () => tvy(20.12, 20.0), want: "temp.max.todayVsYesterday.higher", text: "今日 15 時までの最高気温は、昨日の同じ時刻までより 0.1℃ 高い" },
  { name: "WT-09 今日が下限で差が負（向きが決まらない）→ 出さない", in: () => tvy(14, 15, { kind: "lower" }), want: null },
  { name: "今日が下限で差が 0（>=）→ 出さない（0℃ 以上とも言わない）", in: () => tvy(15, 15, { kind: "lower" }), want: null },
  { name: "R4-02 今日が下限で差が正 → 出さない（「3.0℃ 高い」と言わない）", in: () => tvy(16, 15, { kind: "lower" }), want: null },
  { name: "R4-02 昨日が下限 18.0・一昨日が確定 15.0（差は下限）→ 出さない", in: () => mk(combine(question(S, "2026-12-17", -1, TODAY, at("15:30")), { state: "ok", value: val("2026-12-17", 18, "day", { kind: "lower" }) }, { state: "ok", value: val("2026-12-16", 15, "day") })), want: null },
  { name: "R4-02 昨日が確定 12.0・一昨日が下限 15.0（差は上限）→ 出さない", in: () => mk(combine(question(S, "2026-12-17", -1, TODAY, at("15:30")), { state: "ok", value: val("2026-12-17", 12, "day") }, { state: "ok", value: val("2026-12-16", 15, "day", { kind: "lower" }) })), want: null },
  { name: "R4-08 見せる数は両側を丸めてから引く：22.14 と 19.25 は 22.1 − 19.3 = 2.8（丸める前の差 2.89 を丸めた 2.9 ではない）", in: () => tvy(22.14, 19.25), want: "temp.max.todayVsYesterday.higher", text: "今日 15 時までの最高気温は、昨日の同じ時刻までより 2.8℃ 高い" },
  { name: "片側がまだ → 出さない", in: () => mk(combine(question(S, TODAY, -1, TODAY, at("15:30")), { state: "ok", value: val(TODAY, 18, "upToT", { T: 15 }) }, { state: "wait", why: "まだ" })), want: null },
);

// 「この言葉は成り立たない」の例は、その言葉だけを判定する（並びの前の言葉に取られて見落とさない）
const outcome = (rules: ReadonlyMap<string, WordRule<MaxNearInput>>, c: Case) => sayOneOf(c.not != null ? [c.not] : ALL, rules, c.in(), c.ctx ?? BASE);
const ok = (rules: ReadonlyMap<string, WordRule<MaxNearInput>>, c: Case) => {
  const r = outcome(rules, c);
  const id = r.kind === "accepted" ? r.wordId : null;
  if (c.not != null) return id !== c.not;
  return id === c.want && (c.text == null || (r.kind === "accepted" && r.text === c.text));
};

describe("最高気温の前の日との比べの言葉（10.3）", () => {
  for (const c of CASES)
    it(c.name, () => {
      const r = outcome(MAX_NEAR_BY_ID, c);
      const id = r.kind === "accepted" ? r.wordId : null;
      if (c.not != null) expect(id).not.toBe(c.not);
      else expect(id).toBe(c.want);
      if (c.text && r.kind === "accepted") expect(r.text).toBe(c.text);
      if (r.kind === "accepted") expect(r.text).not.toMatch(/今日の最高気温は/); // WT-16
    });
  it("言い方の鍵は X1 の問いから：今日と昨日は今日ここまで、明日と今日は予報、過ぎた日どうしは観測", () => {
    const f = (i: MaxNearInput) => { const r = sayOneOf(ALL, MAX_NEAR_BY_ID, i, BASE); return r.kind === "accepted" ? r.form : null; };
    expect([f(tvy(18, 15)), f(tmr(20, 17)), f(past(18, 15))]).toEqual(["soFar", "forecast", "observed"]);
  });
  it("台帳の縮退：無い ID も循環も無い", () => {
    expect(fallbackErrors(MAX_NEAR)).toEqual([]);
  });
});

describe("WT-18：条件を 1 つずつ外すと、どれかの例が落ちる", () => {
  for (const r of MAX_NEAR)
    for (const c of [...r.conditions.map((x) => x.id), "form"])
      it(`${r.id} の ${c}`, () => {
        const broken: WordRule<MaxNearInput> =
          c === "form" ? { ...r, formOf: () => Object.keys(r.forms)[0] as FormKey } : { ...r, conditions: r.conditions.map((x) => (x.id === c ? { ...x, evaluate: () => "satisfied" as const } : x)) };
        const rules = new Map(MAX_NEAR_BY_ID);
        rules.set(r.id, broken);
        expect(CASES.every((k) => ok(MAX_NEAR_BY_ID, k))).toBe(true);
        expect(CASES.some((k) => !ok(rules, k))).toBe(true);
      });
});
