// 体感の一日の流れ（shared/claims/feelFlow.ts）：言うことを 1 つに決める順と、向きが変わる日の条件。
import { describe, expect, it } from "vitest";
import { FEEL_FLOW_LINES, feelFlowsOf } from "../../shared/claims/feelFlow";
import { feelReasonOf } from "../../shared/claims/feelReason";
import { readSaid } from "../../shared/said";
import type { WeatherRow } from "../../shared/types";
import { flowSaid } from "../../shared/words/feelFlow";

const [BASE, TARGET, ST] = ["2026-11-25", "2026-11-26", "47893"];
type Over = (n: number) => Record<string, unknown>;
const hours = (date: string, over: Over = () => ({})) =>
  Array.from({ length: 24 }, (_, i) => ({ date, n: i + 1, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 13, humidity: 50, wind: 3, rain: 0, sun: i > 6 && i < 16 ? 1 : 0, ...over(i + 1) }) as WeatherRow);
const flows = (over: Over) => {
  const [before, after] = [hours(BASE), hours(TARGET, over)];
  return feelFlowsOf({ station: ST, base: BASE, target: TARGET, before, after }, feelReasonOf(ST, TARGET, before, after)!);
};
const said = (over: Over, e: "sun" | "shade" = "sun") => flowSaid(flows(over)[e], e, null).lines.map(readSaid).join("");
/** 時間帯の終わりの時刻ごとの気温（夜明け前 6・朝 8・昼前 11・昼過ぎ 15・夕方 17・夜 20・夜遅く 24）。 */
const temps = (...t: number[]): Over => (n) => ({ temp: t[[6, 8, 11, 15, 17, 20, 24].findIndex((to) => n <= to)] });
// 予報の風は 10m の高さの風。観測の 3 m/s を 10m に直した値にして、風の差を無くす
const ahead = (from: number, over: Over): Over => (n) => ({ ...over(n), ...(n > from ? { type: "forecast", wind: 1.76 } : {}) });

describe("体感の一日の流れ", () => {
  it("向きが 1 回変わる日は、2 つの区間を順に言う。どの時間帯でも気温が同じ向きに効いたので、要因も言う", () => {
    const over = temps(18, 18, 18, 18, 18, 8, 8);
    expect(flows(over).sun).toMatchObject({ kind: "turn", runs: [{ first: "predawn", last: "evening", way: "warmer", by: "temp" }, { first: "night", last: "late", way: "colder", by: "temp" }] });
    expect(said(over)).toBe("夕方までは昨日より気温が上がって暖かく、夜にかけては気温が下がって寒く感じられたはず");
    expect(said(over, "shade")).toMatch(/^日かげなら、夕方までは昨日より/);
  });
  it("予報は、前の区間が全部観測で終わってから。後の区間の要因は言わない", () => {
    const over = temps(18, 18, 18, 18, 18, 8, 8);
    expect(said(ahead(17, over))).toBe("夕方までは昨日より気温が上がって暖かく感じられたはず。夜にかけては寒く感じられそう");
    expect(flows(ahead(16, over)).sun.kind).not.toBe("turn");
  });
  it("どちらにも入らない時間帯は 2 つまで。両方が 1 つだけの区間なら言わない", () => {
    expect(FEEL_FLOW_LINES).toEqual({ lean: 1, loose: 2, long: 2 });
    expect(flows(temps(18, 18, 18, 13, 13, 8, 8)).sun.kind).toBe("turn");
    expect(flows(temps(18, 18, 13, 13, 13, 8, 8)).sun.kind).not.toBe("turn");
    expect(flows(temps(13, 13, 13, 18, 13, 8, 13)).sun.kind).not.toBe("turn");
  });
  it("向きが 2 回変わる日は、流れとは言わず、いちばん違う時間帯を言う", () => {
    expect(flows(temps(18, 13, 6, 13, 13, 20, 20)).sun.kind).toBe("top");
    expect(said(temps(13, 13, 13, 13, 13, 6, 13))).toBe("昨日といちばん違うのは夜で、気温が下がって寒く感じられたはず");
    expect(said(ahead(17, temps(13, 13, 13, 13, 13, 6, 13)))).toBe("見込みも入れると、昨日といちばん違うのは夜で、寒く感じられそう");
  });
  it("対比は、向きの変わる日の次に言う", () => {
    const over = temps(13, 19, 13, 6, 13, 13, 13);
    expect(flows(over).sun).toMatchObject({ kind: "contrast", contrast: { kind: "parts" } });
    expect(said(over)).toBe("朝は昨日より暖かくても、昼過ぎは気温が下がって寒く感じられたはず");
  });
  it("どの時間帯も差が 2 未満なら、一日を通してほぼ同じ。予報が残れば「なりそう」", () => {
    expect(said(() => ({}))).toBe("一日を通して昨日とほぼ同じ体感だったはず");
    expect(said(ahead(12, () => ({})), "shade")).toBe("日かげなら、一日を通して昨日とほぼ同じ体感になりそう");
  });
  it("そろわない時間帯があれば、ほぼ同じとも、いちばん違うとも言わない", () => {
    const gone: Over = (n) => (n > 15 && n < 18 ? { temp: null } : {});
    expect(flows(gone).sun).toEqual({ kind: "gap" });
    expect(flows((n) => ({ ...temps(18, 18, 18, 18, 18, 8, 8)(n), ...gone(n) })).sun.kind).not.toBe("turn");
  });
});
