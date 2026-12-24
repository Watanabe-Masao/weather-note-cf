// 言葉の答えの文（said）：台帳の言い方に差し込めるのは、数・名前・Said だけ。答えはそのまま Worker の札に入る。
// 型の守りは @ts-expect-error で確かめる（守りがゆるむと tsc -b がこの行で落ちる）。実行時の守りは expect で確かめる。
import { describe, expect, it } from "vitest";
import { readSaid, say, sayClock, sayDate, sayForm, sayNumber } from "../../shared/said";
import { thirdOf } from "../../shared/claims/seasonTemp";
import { junOf, SEASON_TEMP_BY_ID } from "../../shared/words/seasonTemp";
import { sayOneOf, type WordRule } from "../../shared/words/rule";
import { wireOf } from "../../worker/src/cardDoor";

const cold = "明日の朝は冷え込みます";
const rule = (bind: WordRule<number>["bind"]): ReadonlyMap<string, WordRule<number>> =>
  new Map([["w", { id: "w", version: 1, mainIndicator: "x", conditions: [], forms: { observed: "差は {x}℃、{day}" }, formOf: () => "observed", bind, parts: () => ({ note: "添え物" }), evidence: () => [], tests: [], fallbackIds: [] }]]);
const answer = (bind: WordRule<number>["bind"]) => {
  const r = sayOneOf(["w"], rule(bind), 3.14, { baseDate: "2026-12-24" });
  if (r.kind !== "accepted") throw new Error("言えない");
  return r;
};

describe("言葉の答えの文", () => {
  it("said と text は同じ文で、答えはそのまま札に入って端末へ出る", async () => {
    const r = answer((i) => ({ x: sayNumber(i, 1), day: say`${12}/${24}` }));
    expect([readSaid(r.said), r.text]).toEqual(["差は 3.1℃、12/24", "差は 3.1℃、12/24"]);
    expect(r.bindings).toEqual({ x: "3.1", day: "12/24", note: "添え物" });
    expect(wireOf({ card: "maxFlow", main: r.said, more: [], basis: [], figure: null })).toEqual({ card: "maxFlow", main: "差は 3.1℃、12/24", more: [], basis: [], figure: null });
  });
  it("ただの文字を差し込むと、型が合わず、偽っても言葉を作る前に落ちる", () => {
    // @ts-expect-error 差し込む値がただの文字
    expect(() => answer(() => ({ x: 1, day: cold }))).toThrow(TypeError);
    expect(() => answer(() => JSON.parse(`{"x":1,"day":"${cold}"}`) as Record<string, number>)).toThrow(TypeError);
  });
  it("答えの文字（text）は、札に入らない", () => {
    const r = answer(() => ({ x: 1, day: 2 }));
    // @ts-expect-error 主文がただの文字
    expect(() => wireOf({ card: "maxFlow", main: r.text, more: [], basis: [], figure: null })).toThrow(TypeError);
  });
  it("暦の日の所に、文は入らない", () => {
    expect(readSaid(sayDate("2026-12-24"))).toBe("2026-12-24");
    for (const t of [cold, "2026-12-24 は冷え込みます", "2026-12-24\n冷え込み", ""]) expect(() => sayDate(t), t).toThrow(TypeError);
    expect(["7:11", "16:57", "0:03"].map((t) => readSaid(sayClock(t)))).toEqual(["7:11", "16:57", "0:03"]);
    for (const t of [cold, "7:11 に冷え込みます", "7:1", "冷え込み 7:11", ""]) expect(() => sayClock(t), t).toThrow(TypeError);
  });
  it("差し込む値の無い所は、名前のまま残る（持っていない道具の名前も引かない）", () => {
    expect(readSaid(sayForm("{x}と{toString}", { x: 1 }))).toBe("1と{toString}");
  });
});

describe("旬：文に差し込む形と、図と根拠の行の形が同じ", () => {
  it("1 年の全部の日で同じ", () => {
    const bind = SEASON_TEMP_BY_ID.get("season.max.match")!.bind;
    for (let t = Date.UTC(2024, 0, 1); t < Date.UTC(2025, 0, 1); t += 864e5) {
      const rep = new Date(t).toISOString().slice(0, 10);
      const pick = { date: rep, third: thirdOf(rep) };
      const slots = bind({ now: { pick, like: null } } as never, { baseDate: rep });
      expect(readSaid(sayForm("{jun}", slots))).toBe(junOf(pick));
    }
  });
});
