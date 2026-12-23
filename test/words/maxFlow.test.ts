// 最高気温の流れ（shared/words/maxFlow.ts、12/19 渡辺さん「流れの言葉を足す」）：昨日の観測・今日と明日の予報を、X1 の比べ 3 つから読む。
// 成り立つ例の文、向きの取り違え、基準日のずれ、量・知り方の取り違え、予報が外れた日、確定前、条件を 1 つずつ外すと落ちる（WT-18 と同じ考え）。
import { describe, expect, it } from "vitest";
import { type Compared, combine, question } from "../../shared/x1/question";
import type { Quantity, X1Value } from "../../shared/x1/types";
import { type MaxFlowPairs, maxFlowState } from "../../shared/x1/state";
import { MAX_FLOW, MAX_FLOW_BY_ID, MAX_FLOW_IDS, type MaxFlowInput } from "../../shared/words/maxFlow";
import { type FormKey, type WordContext, type WordRule, sayOneOf } from "../../shared/words/rule";
import { MIN_LOW_CARD_WITHIN, minLowCardShown } from "../../shared/words/minLow";
import { RAIN_DRY_CARD_FROM, rainDryCardShown } from "../../shared/words/rainDry";

const S = "47893";
const TODAY = "2026-12-18";
const BASE: WordContext = { baseDate: TODAY };
const at = (hm: string) => Date.parse(`${TODAY}T${hm}:00+09:00`);
type O = { T?: number; how?: "observed" | "forecast"; kind?: "fixed" | "lower"; provisional?: true; digits?: 0 | 1 };
const val = (date: string, v: number, quantity: Quantity, o: O = {}): X1Value => ({
  meaning: { station: S, item: "max", quantity, date, ...(o.T === undefined ? {} : { T: o.T }) },
  knowing: { v, digits: o.digits ?? 1, kind: o.kind ?? "fixed", how: o.how ?? "observed", ...(o.provisional ? { provisional: true as const } : {}) },
  basis: { maker: o.how === "forecast" ? "VPFW50" : "amedas", readAt: at("12:30") },
});
const ok = (v: X1Value) => ({ state: "ok" as const, value: v });
const fc = (d: string, v: number, o: O = {}) => ok(val(d, v, "dayForecast", { how: "forecast", digits: 0, ...o }));
/** y＝昨日の日の最高、t＝今日の予報、m＝明日の予報、s＝今日 12 時までの観測。 */
const mk = (y: number, t: number, m: number, s = 6, o: { y?: O; t?: O; m?: O } = {}): MaxFlowPairs => ({
  past: combine(question(S, "2026-12-17", -1, TODAY, at("12:30")), ok(val("2026-12-17", y, "day", o.y)), ok(val("2026-12-16", 7, "day"))),
  soFar: combine(question(S, TODAY, -1, TODAY, at("12:30")), ok(val(TODAY, s, "upToT", { T: 12 })), ok(val("2026-12-17", 5, "upToT", { T: 12 }))),
  ahead: combine(question(S, TODAY, 1, TODAY, at("12:30")), fc("2026-12-19", m, o.m), fc(TODAY, t, o.t)),
});
const say = (i: MaxFlowPairs, ctx = BASE) => sayOneOf(MAX_FLOW_IDS, MAX_FLOW_BY_ID, maxFlowState(i), ctx);

const POS: Record<string, { in: () => MaxFlowPairs; text: string }> = {
  "temp.max.flow.upDown": { in: () => mk(8.1, 13, 9), text: "今日は昨日より高く、明日は 4.0℃ 下がる予報" },
  "temp.max.flow.downUp": { in: () => mk(14.2, 10, 12), text: "今日は昨日より低く、明日は 2.0℃ 上がる予報" },
  "temp.max.flow.upUp": { in: () => mk(8.1, 11, 14), text: "今日は昨日より高く、明日はさらに 3.0℃ 上がる予報" },
  "temp.max.flow.downDown": { in: () => mk(14.2, 12, 9), text: "今日は昨日より低く、明日はさらに 3.0℃ 下がる予報" },
};

describe("最高気温の流れ：成り立つ例と文", () => {
  for (const [id, p] of Object.entries(POS)) {
    it(id, () => {
      const r = say(p.in());
      expect(r.kind === "accepted" && r.wordId).toBe(id);
      expect(r.kind === "accepted" && r.text).toBe(p.text);
    });
  }
  it("昨日と今日は向きだけ（観測 0.1℃ と予報 1℃ の差を数で言わない）。向きは見せる桁の差：15.6 と 16 は同じなので言わない", () => {
    expect(say(mk(15.4, 16, 12)).kind === "accepted").toBe(true);
    expect(say(mk(15.6, 16, 12)).kind).toBe("suppressed");
  });
  it("昨日が速報なら「（昨日は速報値）」", () => {
    const r = say(mk(8.1, 13, 9, 6, { y: { provisional: true } }));
    expect(r.kind === "accepted" && r.text).toBe("今日は昨日より高く、明日は 4.0℃ 下がる予報（昨日は速報値）");
  });
});

describe("最高気温の流れ：言わない", () => {
  it("同じ（見せる差 0）の日は流れの言葉を持たない", () => {
    expect(say(mk(8.1, 13, 13)).kind).toBe("suppressed");
    expect(say(mk(13.2, 13, 9)).kind).toBe("suppressed");
  });
  it("今日ここまでの観測が今日の予報を超えた（予報が外れた）", () => {
    expect(say(mk(8.1, 13, 9, 14.6)).kind).toBe("suppressed");
  });
  it("基準日が 1 日ずれる", () => {
    expect(say(POS["temp.max.flow.upDown"]!.in(), { baseDate: "2026-12-19" }).kind).toBe("suppressed");
  });
  it("昨日の日の最高が下限（観測の欠け）", () => {
    expect(say(mk(8.1, 13, 9, 6, { y: { kind: "lower" } })).kind).toBe("suppressed");
  });
  it("予報が確定前の印を持つ", () => {
    expect(say(mk(8.1, 13, 9, 6, { t: { provisional: true } })).kind).toBe("suppressed");
  });
  it("比べが 1 つでも成り立たない（値が無い）", () => {
    const i = mk(8.1, 13, 9);
    const no = combine(question(S, TODAY, 1, TODAY, at("12:30")), { state: "none", why: "x" }, fc(TODAY, 13));
    expect(say({ ...i, ahead: no }).kind).toBe("suppressed");
  });
  it("2 つ以上の言葉が同時に成り立たない", () => {
    for (const p of Object.values(POS)) expect(MAX_FLOW.filter((r) => say(p.in()).kind === "accepted" && sayOneOf([r.id], MAX_FLOW_BY_ID, maxFlowState(p.in()), BASE).kind === "accepted")).toHaveLength(1);
  });
});

// 条件を 1 つ外す（いつも成り立つにする）と、その条件だけが止めていた入力が通ってしまう＝どの条件も効いている。
describe("条件を 1 つずつ外すと落ちる", () => {
  const BREAK: Record<string, () => MaxFlowPairs> = {
    "days.base": () => mk(8.1, 13, 9),
    "yesterday.day": () => mk(8.1, 13, 9, 6, { y: { kind: "lower" } }),
    "soFar.notAbove": () => mk(8.1, 13, 9, 14.6),
    "today>yesterday": () => mk(14.2, 13, 9),
    "tomorrow<today": () => mk(8.1, 13, 15),
  };
  const rule = MAX_FLOW_BY_ID.get("temp.max.flow.upDown")!;
  for (const [c, input] of Object.entries(BREAK)) {
    it(c, () => {
      const ctx = c === "days.base" ? { baseDate: "2026-12-19" } : BASE;
      const loose: WordRule<MaxFlowInput> = { ...rule, conditions: rule.conditions.map((x) => (x.id === c ? { ...x, evaluate: () => "satisfied" as const } : x)) };
      expect(sayOneOf([rule.id], MAX_FLOW_BY_ID, maxFlowState(input()), ctx).kind).toBe("suppressed");
      expect(sayOneOf([rule.id], new Map([[rule.id, loose]]), maxFlowState(input()), ctx).kind).toBe("accepted");
    });
  }
  it("言い方（form）", () => {
    const i = mk(8.1, 13, 9, 6, { t: { provisional: true } });
    const loose = { ...rule, formOf: () => "outlook" as FormKey };
    expect(sayOneOf([rule.id], new Map([[rule.id, loose]]), maxFlowState(i), BASE).kind).toBe("accepted");
  });
});

describe("札に出す境目（12/19 渡辺さん）", () => {
  const acc = (wordId: string, b: Record<string, string | number>) => ({ kind: "accepted", wordId, bindings: b });
  it(`雨は ${RAIN_DRY_CARD_FROM} 日から`, () => {
    expect(rainDryCardShown(acc("rain.dry.streak.fixed", { n: 2 }))).toBe(false);
    expect(rainDryCardShown(acc("rain.dry.streak.fixed", { n: 3 }))).toBe(true);
    expect(rainDryCardShown(acc("rain.dry.streak.range", { n: 3, most: 5 }))).toBe(true);
    expect(rainDryCardShown({ kind: "suppressed" })).toBe(false);
  });
  it(`最低は ${MIN_LOW_CARD_WITHIN}℃ 以内、並んだ・下回ったはいつも、少なくともは出さない`, () => {
    expect(minLowCardShown(acc("temp.min.today.toRecord", { x: "2.0" }))).toBe(true);
    expect(minLowCardShown(acc("temp.min.today.toRecord", { x: "2.1" }))).toBe(false);
    expect(minLowCardShown(acc("temp.min.yesterday.toRecord.atLeast", { x: "0.5" }))).toBe(false);
    expect(minLowCardShown(acc("temp.min.today.tie", {}))).toBe(true);
    expect(minLowCardShown(acc("temp.min.yesterday.record", {}))).toBe(true);
  });
});
