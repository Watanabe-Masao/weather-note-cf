// 去年のこの時期と比べる言葉（shared/words/lastYearMax.ts、12/19 統合審査 R-01・R-03）：確かさの順で主文は 0 か 1、等しい値は言わない、
// 低い側はここまでの観測が止める。入力は本物の主張（lastYearMaxClaimOf）で作る。
import { describe, expect, it } from "vitest";
import { dayValueClaim } from "../../shared/claims/day";
import { lastYearDates, lastYearMaxClaimOf } from "../../shared/claims/lastYearMax";
import type { WeatherRow } from "../../shared/types";
import { judgeWord, sayOneOf } from "../../shared/words/rule";
import { LAST_YEAR_BY_ID, LAST_YEAR_MAIN, LAST_YEAR_WORDS, type LastYearMaxInput, lastYearPick } from "../../shared/words/lastYearMax";

const P = "47893";
const TODAY = "2026-12-19";
const FETCHED = Date.parse("2026-12-19T00:00:00Z");
const row = (date: string, max: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 8, max, min: max - 8, rain: 0, sun: 5, ...o });
// 去年の窓：いちばん低い 12.0（12/18 ほか）、いちばん高い 15.0
const DAYS = lastYearDates(TODAY).map((d, i) => ({ date: d, row: row(d, 12 + (i % 7) * 0.5), fixed: true, fetchedAt: FETCHED }));
type Kind = "observed" | "forecast" | "soFarSeen" | "early";
function input(kind: Kind, v: number, soFar: number | null = null): LastYearMaxInput {
  const o: Partial<WeatherRow> =
    kind === "forecast" ? { type: "forecast" } : kind === "soFarSeen" ? ({ type: "forecast", observed: { upTo: 13, max: { n: 12 } } } as unknown as Partial<WeatherRow>) : kind === "early" ? { provider: "JMA-recent", quality: { max: "partial" } } : {};
  const c = lastYearMaxClaimOf({ today: TODAY, target: dayValueClaim(row(TODAY, v, o), P, "max"), place: P, days: DAYS, soFar, now: "2026-12-19T09:00" });
  if (c.kind !== "ok") throw new Error(c.why);
  return c;
}
const say = (i: LastYearMaxInput, base = TODAY) => sayOneOf(LAST_YEAR_MAIN, LAST_YEAR_BY_ID, i, { baseDate: base });
const text = (i: LastYearMaxInput) => {
  const r = say(i);
  return r.kind === "accepted" ? r.text : null;
};
const S = "今日の最高気温は、";

describe("R-03 の言葉", () => {
  it("確定の観測：どの日よりも低い・高い", () => {
    expect(text(input("observed", 11.5))).toBe(`${S}去年のこの時期のどの日よりも低い`);
    expect(text(input("observed", 15.5))).toBe(`${S}去年のこの時期のどの日よりも高い`);
    expect(text(input("observed", 13))).toBeNull();
  });
  it("予報：低くなる予報・高くなる予報", () => {
    expect(text(input("forecast", 11.5))).toBe(`${S}去年のこの時期のどの日よりも低くなる予報`);
    expect(text(input("forecast", 15.5, 10))).toBe(`${S}去年のこの時期のどの日よりも高くなる予報`);
  });
  it("「なかった低さ」のような、条件より広く読める言葉を使わない", () => {
    for (const w of LAST_YEAR_WORDS) for (const f of Object.values(w.forms)) {
      expect(f).toContain("去年のこの時期のどの日よりも");
      expect(f).not.toMatch(/なかった|記録|いちばん|最も/);
    }
  });
  it("一言（lead）は見出し「最高気温」の下に出す主語の無い形で、3 つの部分をつなぐと同じ", () => {
    const r = say(input("forecast", 11.5));
    if (r.kind !== "accepted") throw new Error();
    expect(r.bindings.lead).toBe("去年のこの時期のどの日よりも低くなる予報");
    expect(`${r.bindings.head}${r.bindings.word}${r.bindings.tail}`).toBe(r.bindings.lead);
    expect(r.text).toBe(`${S}${r.bindings.lead}`);
  });
});

describe("R-01 確かさの順", () => {
  it("予報で、ここまでの観測がすでに去年のいちばん高い値より高い → 「すでに」（予報の文より先）", () => {
    expect(text(input("forecast", 17, 15.2))).toBe(`${S}すでに去年のこの時期のどの日よりも高い`);
    expect(text(input("forecast", 17, 15))).toBe(`${S}去年のこの時期のどの日よりも高くなる予報`); // 等しいはまだ超えていない
  });
  it("ここまでの観測が予報に届いた（観測の lower）：高い側は「すでに」、低い側は予報の文（予報は観測以下）", () => {
    expect(text(input("soFarSeen", 15.4))).toBe(`${S}すでに去年のこの時期のどの日よりも高い`);
    expect(text(input("soFarSeen", 11.8))).toBe(`${S}去年のこの時期のどの日よりも低くなる予報`);
  });
  it("低い側：ここまでの観測が去年のいちばん低い値以上なら言わない（日の最高はもう下回れない）", () => {
    expect(text(input("forecast", 11.5, 12))).toBeNull();
    expect(text(input("forecast", 11.5, 12.3))).toBeNull();
    expect(text(input("forecast", 11.5, 11.9))).toBe(`${S}去年のこの時期のどの日よりも低くなる予報`);
  });
  it("予報の無い lower（締めの前の速報）：低い側は言わない、高い側は「すでに」", () => {
    expect(text(input("early", 11))).toBeNull();
    expect(text(input("early", 16))).toBe(`${S}すでに去年のこの時期のどの日よりも高い`);
  });
  it("等しい値（去年の端と同じ）は言わない", () => {
    for (const k of ["observed", "forecast", "soFarSeen"] as const) {
      expect(text(input(k, 12))).toBeNull();
      expect(text(input(k, 15))).toBeNull();
    }
  });
  it("どの組み合わせでも、条件を満たす主文は 0 か 1（すべての種類 × 今日の値 × ここまでの観測）", () => {
    const vs = [11, 11.9, 12, 12.1, 13, 14.9, 15, 15.1, 16];
    const sf = [null, 10, 11.9, 12, 12.1, 14.9, 15, 15.1, 16];
    let n = 0;
    for (const k of ["observed", "forecast", "soFarSeen", "early"] as const)
      for (const v of vs)
        for (const s of k === "forecast" ? sf : [null]) {
          if (k === "forecast" && s != null && s > v) continue; // ここまでの観測が予報を超えたら観測の lower になる（soFarSeen）
          const i = input(k, v, s);
          const ok = LAST_YEAR_WORDS.filter((w) => judgeWord(w, i, { baseDate: TODAY }).verdict === "satisfied");
          expect(ok.length, `${k} ${v} ${s}`).toBeLessThanOrEqual(1);
          expect(ok.length === 1, `${k} ${v} ${s}`).toBe(lastYearPick(i) != null);
          n++;
        }
    expect(n).toBeGreaterThan(60);
  });
  it("基準日が今日でなければ言わない", () => {
    expect(say(input("observed", 11.5), "2026-12-20").kind).not.toBe("accepted");
  });
});

describe("根拠の 1 行（R-02：期間と端の日）", () => {
  it("一言・図・根拠が同じ期間と値を指す", () => {
    const i = input("forecast", 11.5);
    const r = say(i);
    if (r.kind !== "accepted") throw new Error();
    expect(r.bindings.scope).toBe("今日 11.5℃（予報）・去年 12/4〜1/3 でいちばん低い 12.0℃（12/4 ほか 4 日）");
    expect([r.bindings.from, r.bindings.to]).toEqual(["12/4", "1/3"]);
    expect(i.series.map((s) => s.date)).toEqual(lastYearDates(TODAY));
  });
  it("「すでに」はここまでの観測の値を書く", () => {
    const r = say(input("forecast", 17, 15.2));
    if (r.kind !== "accepted") throw new Error();
    expect(r.bindings.scope).toBe("今日 15.2℃（ここまで）・去年 12/4〜1/3 でいちばん高い 15.0℃（12/10 ほか 3 日）");
  });
});
