// 比べの状態（shared/x1/state.ts）。文に出る所は test/words/maxNear.test.ts・maxFlow.test.ts が、比べから状態を通して言葉まで確かめる。
// ここは、言葉の例からは届かない境目（量・知り方の取り違え、ちょうど同じ値、明日だけの確定前の印）を、状態の欄で確かめる。
import { describe, expect, it } from "vitest";
import { combine, question } from "../../shared/x1/question";
import { type MaxFlowPairs, maxFlowState } from "../../shared/x1/state";
import type { Quantity, X1Value } from "../../shared/x1/types";

const S = "47893";
const [BEFORE, YDAY, TODAY, NEXT] = ["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19"] as const;
const NOW = Date.parse(`${TODAY}T12:30:00+09:00`);
const val = (date: string, v: number, quantity: Quantity, how: "observed" | "forecast", o: { T?: number; provisional?: true } = {}) => ({
  state: "ok" as const,
  value: {
    meaning: { station: S, item: "max", quantity, date, ...(o.T === undefined ? {} : { T: o.T }) },
    knowing: { v, digits: 1, kind: "fixed", how, ...(o.provisional ? { provisional: true } : {}) },
    basis: { maker: "amedas", readAt: NOW },
  } as X1Value,
});
const flow = (o: Partial<MaxFlowPairs> = {}): MaxFlowPairs => ({
  past: combine(question(S, YDAY, -1, TODAY, NOW), val(YDAY, 8, "day", "observed"), val(BEFORE, 7, "day", "observed")),
  soFar: combine(question(S, TODAY, -1, TODAY, NOW), val(TODAY, 6, "upToT", "observed", { T: 12 }), val(YDAY, 5, "upToT", "observed", { T: 12 })),
  ahead: combine(question(S, TODAY, 1, TODAY, NOW), val(NEXT, 9, "dayForecast", "forecast"), val(TODAY, 13, "dayForecast", "forecast")),
  ...o,
});
const facts = (o?: Partial<MaxFlowPairs>) => {
  const f = maxFlowState(flow(o)).facts;
  if (!f) throw new Error("比べが成り立っていない（試験の入力が違う）");
  return f;
};

describe("最高気温の流れの状態", () => {
  it("もとの例：昨日は日の最高の観測、予報は外れていない、今日は上がり明日は下がる", () => {
    expect(facts()).toEqual({ yesterdayFixedDay: true, soFarNotAbove: true, todayVsYesterday: ">", tomorrowVsToday: "<", tomorrowShown: 4, yesterdayProvisional: false, forecastProvisional: false });
  });
  it("昨日の値が 1〜T 時の最高なら、日の最高の観測としない", () => {
    const past = combine(question(S, YDAY, -1, YDAY, NOW), val(YDAY, 8, "upToT", "observed", { T: 12 }), val(BEFORE, 7, "upToT", "observed", { T: 12 }));
    expect(facts({ past }).yesterdayFixedDay).toBe(false);
  });
  it("昨日の値が予報なら、日の最高の観測としない", () => {
    const past = combine(question(S, YDAY, -1, BEFORE, NOW), val(YDAY, 8, "dayForecast", "forecast"), val(BEFORE, 7, "dayForecast", "forecast"));
    expect(facts({ past }).yesterdayFixedDay).toBe(false);
  });
  it("今日ここまでが観測でなければ、予報が外れていないと言わない", () => {
    const soFar = combine(question(S, TODAY, -1, YDAY, NOW), val(TODAY, 6, "dayForecast", "forecast"), val(YDAY, 5, "dayForecast", "forecast"));
    expect(facts({ soFar }).soFarNotAbove).toBe(false);
  });
  it("今日ここまでの観測が今日の予報とちょうど同じなら、超えていない", () => {
    const soFar = combine(question(S, TODAY, -1, TODAY, NOW), val(TODAY, 13, "upToT", "observed", { T: 12 }), val(YDAY, 5, "upToT", "observed", { T: 12 }));
    expect(facts({ soFar }).soFarNotAbove).toBe(true);
  });
  it("明日の予報だけが確定前の印を持っても、予報が確定前", () => {
    const ahead = combine(question(S, TODAY, 1, TODAY, NOW), val(NEXT, 9, "dayForecast", "forecast", { provisional: true }), val(TODAY, 13, "dayForecast", "forecast"));
    expect(facts({ ahead }).forecastProvisional).toBe(true);
  });
});
