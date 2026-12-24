// 最高の続きの札の文（shared/words/maxRun.ts の 〜Said）：観測の部品・予報の部品・根拠の行。
// 部品に分けた文は、1 つにつないだ文（test/words/maxRun.test.ts・maxRun-scenarios.test.ts が照らす）と、いつも同じことを言う。
import { describe, expect, it } from "vitest";
import type { FlowSay } from "../../shared/claims/dayFlow";
import type { MaxRunBasis } from "../../shared/claims/maxRunCard";
import { readSaid, type Said } from "../../shared/said";
import { stated } from "../../shared/stated";
import { MAX_RUN_AHEAD, MAX_RUN_BY_ID, MAX_RUN_COUNTED, MAX_RUN_IDS, MAX_RUN_SEEN, MAX_RUN_WHY, maxRunAheadSaid, maxRunCountedSaid, maxRunSeenSaid, maxRunWhySaid } from "../../shared/words/maxRun";
import { sayOneOf } from "../../shared/words/rule";

const day = "2026-12-14";
const read = (s: Said | null) => (s === null ? null : readSaid(s));
const say = (dir: "up" | "down", through: "today" | "yesterday", exact: boolean, relation: FlowSay["relation"], provisional = false): FlowSay => ({
  status: "ok",
  item: "max",
  baseDate: day,
  seen: { dir, rises: 3, days: 4, exact, to: day, through, provisional },
  ahead: relation ? { day: "tomorrow", status: "ok", dir: "up", to: "2026-12-15", provisional: false } : null,
  relation,
  grounds: { seen: "provisional", ahead: "provisional" },
  groundsIds: { seen: "flow.run.line", ahead: "flow.ahead.line" },
});

describe("2 行に分けた文", () => {
  it("つなぐと、1 つの文と同じ（向き・どこまで・下限・関係・速報の 64 通り）。予報の部品は、関係が無いときだけ無い", () => {
    let n = 0;
    for (const dir of ["up", "down"] as const)
      for (const through of ["today", "yesterday"] as const)
        for (const exact of [true, false])
          for (const relation of ["same", "opposite", "flat", null] as const)
            for (const provisional of [true, false]) {
              const s = say(dir, through, exact, relation, provisional);
              const state = stated({ day, of: s });
              const [a, b] = [read(maxRunSeenSaid(state)), read(maxRunAheadSaid(state))];
              const whole = sayOneOf(MAX_RUN_IDS, MAX_RUN_BY_ID, s, { baseDate: day });
              expect(b === null).toBe(relation === null);
              expect([a, b].filter((x) => x !== null).map((x) => `${x}。`).join("")).toBe(whole.kind === "accepted" ? whole.text : "");
              n++;
            }
    expect(n).toBe(64);
    expect([MAX_RUN_SEEN.length, MAX_RUN_AHEAD.length]).toEqual([32, 24]);
  });
  it("例：渡辺さんに見せた形", () => {
    const s = stated({ day, of: say("up", "today", true, "opposite") });
    expect([read(maxRunSeenSaid(s)), read(maxRunAheadSaid(s))]).toEqual(["4日間連続で最高気温が上がりました", "明日は下がる見込みです"]);
  });
  it("観測を言えないときは、予報の部品だけを言うことも無い", () => {
    const s = stated({ day, of: { ...say("up", "today", true, "same"), seen: null } });
    expect([read(maxRunSeenSaid(s)), read(maxRunAheadSaid(s))]).toEqual([null, null]);
  });
});

describe("根拠の行", () => {
  const basis = (o: Partial<MaxRunBasis> = {}): MaxRunBasis => ({ from: "2026-12-09", through: "today", quick: "today", against: "observed", late: null, waits: false, ...o });
  const lines = (o?: Partial<MaxRunBasis>) => [read(maxRunCountedSaid(stated({ day, of: basis(o) }))), read(maxRunWhySaid(stated({ day, of: basis(o) })))];
  it("数えた日と速報の印", () => {
    expect(lines()[0]).toBe("数えたのは12/9〜今日の観測（今日は速報値）");
    expect(lines({ quick: "some" })[0]).toBe("数えたのは12/9〜今日の観測（速報値を含む）");
    expect(lines({ through: "yesterday", quick: "none", from: "2027-01-02" })[0]).toBe("数えたのは1/2〜昨日の観測");
  });
  it("明日を何と比べたか・予報を言わないわけ。どちらも無ければ何も出さない", () => {
    expect(lines()[1]).toBe("明日は、今日の観測と比べた向き");
    expect(lines({ against: "forecast" })[1]).toBe("明日は、今日の予報と比べた向き");
    expect(lines({ against: null, late: "tomorrow" })[1]).toBe("明日の予報は、新しい発表がまだ届いていません");
    expect(lines({ against: null, late: "today" })[1]).toBe("今日の予報は、新しい発表がまだ届いていません");
    expect(lines({ against: null, waits: true })[1]).toBe("明日は、18時の観測がそろってから比べます");
    expect(lines({ against: null })[1]).toBeNull();
  });
  it("言い分けは互いに重ならない", () => {
    const ctx = { baseDate: day };
    for (const through of ["today", "yesterday"] as const)
      for (const quick of ["none", "today", "some"] as const)
        expect(MAX_RUN_COUNTED.filter((r) => r.conditions.every((c) => c.evaluate(basis({ through, quick }), ctx) === "satisfied"))).toHaveLength(1);
    for (const o of [{ against: "observed", late: null }, { against: "forecast", late: null }, { against: null, late: "today" }, { against: null, late: "tomorrow" }, { against: null, late: null, waits: true }] as const)
      expect(MAX_RUN_WHY.filter((r) => r.conditions.every((c) => c.evaluate(basis(o), ctx) === "satisfied"))).toHaveLength(1);
  });
});
