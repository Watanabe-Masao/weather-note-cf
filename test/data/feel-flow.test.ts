// 体感の一日の流れ（shared/claims/feelFlow.ts）：言うことを 1 つに決める順と、向きが変わる日の条件。
import { describe, expect, it } from "vitest";
import { FEEL_FLOW_LINES, feelFlowsOf } from "../../shared/claims/feelFlow";
import { type FeelBand, feelReasonOf, isGap } from "../../shared/claims/feelReason";
import { readSaid } from "../../shared/said";
import type { WeatherRow } from "../../shared/types";
import { flowSaid } from "../../shared/words/feelFlow";
import { daysSaid, feelSaid } from "../../shared/words/feelReason";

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
    expect(said(over, "shade")).toMatch(/^日かげでは、夕方までは昨日より/);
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
  it("区間の中に、その物が効いていない時間帯（0）があれば、要因を言わない", () => {
    // 日が一日出ない：昼は日差しが減って寒いが、夜明け前は日差しの分が 0 で、気温だけが下げた
    const over: Over = (n) => ({ sun: 0, temp: n <= 8 ? 11 : n <= 17 ? 13 : 19 });
    const { runs } = flows(over).sun as Extract<ReturnType<typeof flows>["sun"], { kind: "turn" }>;
    expect(runs[0]).toMatchObject({ first: "predawn", way: "colder", by: null });
    expect(said(over)).toMatch(/^夕方までは昨日より(少し)?寒く、夜にかけては気温が上がって/);
  });
  it("朝が過ぎて昼過ぎが見込みのあいだの対比は、時間の順に 2 文で言い、昼過ぎは「なりそう」", () => {
    const over = temps(13, 19, 13, 13, 13, 13, 13);
    expect(said(over)).toBe("昼過ぎは昨日とほぼ同じでも、朝は気温が上がって暖かく感じられたはず");
    expect(said(ahead(8, over))).toBe("朝は昨日より気温が上がって暖かく感じられたはず。昼過ぎは昨日とほぼ同じ体感になりそう");
    expect(said(ahead(8, over), "shade")).toBe("日かげでは、朝は昨日より気温が上がって暖かく感じられたはず。昼過ぎは昨日とほぼ同じ体感になりそう");
    expect(flowSaid(flows(ahead(8, over)).sun, "sun", null).apart).toBe(true);
    expect(said(ahead(0, over))).toBe("昼過ぎは昨日とほぼ同じでも、朝は暖かく感じられそう");
    // 朝が先の対比は、昼過ぎの側が「〜そう」と言うので、そのまま
    expect(said(ahead(8, temps(13, 13, 13, 19, 13, 13, 13)))).toBe("朝は昨日とほぼ同じでも、昼過ぎは暖かく感じられそう");
  });
  it("どの時間帯も差が 2 未満なら、一日を通してほぼ同じ。予報が残れば「なりそう」", () => {
    expect(said(() => ({}))).toBe("一日を通して昨日とほぼ同じ体感だったはず");
    expect(said(ahead(12, () => ({})), "shade")).toBe("日かげでは、一日を通して昨日とほぼ同じ体感になりそう");
  });
  it("そろわない時間帯があれば、ほぼ同じとも、いちばん違うとも言わない", () => {
    const gone: Over = (n) => (n > 15 && n < 18 ? { temp: null } : {});
    expect(flows(gone).sun).toEqual({ kind: "gap" });
    expect(flows((n) => ({ ...temps(18, 18, 18, 18, 18, 8, 8)(n), ...gone(n) })).sun.kind).not.toBe("turn");
  });
  it("まだ寒い時間が昨日より上がったら、「暖かく」でなく「寒さがやわらいだ」。続いた日でない比べでは「暖かく」のまま", () => {
    const [cold, less] = [hours(BASE, () => ({ temp: 1, sun: 0 })), (t: number) => hours(TARGET, (n) => ({ temp: n < 18 ? t : -6, sun: 0 }))];
    const reason = feelReasonOf(ST, TARGET, cold, less(7))!;
    const morning = reason.bands.find((b): b is FeelBand => b.id === "morning" && !isGap(b))!;
    expect(morning.sun.say).toMatchObject({ way: "warmer", felt: "eased" });
    const text = (lines: readonly Parameters<typeof readSaid>[0][]) => lines.map(readSaid).join("");
    expect(text(feelSaid(morning.sun.say, false, true))).toBe("昨日より気温が上がって寒さがやわらいだはず");
    expect(text(feelSaid(morning.sun.say, false, false))).toBe("昨日より気温が上がって寒さがやわらぎそう");
    expect(text(daysSaid(morning.sun.say, "yesterday", false, true))).toBe("前日より気温が上がって寒さがやわらいだはず");
    expect(text(daysSaid(morning.sun.say, "sameDate", false, true))).toBe("前年の同じ日より気温が高くて暖かく感じられたはず");
    const flow = feelFlowsOf({ station: ST, base: BASE, target: TARGET, before: cold, after: less(7) }, reason).shade;
    expect(text(flowSaid(flow, "shade", null).lines)).toBe("日かげでは、夕方までは昨日より気温が上がって寒さがやわらぎ、夜にかけては気温が下がって寒く感じられたはず");
    // 上がったあとが 9 以上なら「暖かく」
    const warm = feelReasonOf(ST, TARGET, cold, less(16))!.bands.find((b): b is FeelBand => b.id === "morning" && !isGap(b))!;
    expect(warm.sun.say).toMatchObject({ way: "warmer", felt: "warm" });
  });
});
