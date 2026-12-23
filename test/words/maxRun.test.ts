// 最高気温の続き（shared/words/maxRun.ts）：状態の側の材料（flowSayOf）だけを読んで文を選ぶ。
// 渡辺さんの例の文、今日まで・昨日まで（朝）、つなぎの も／は、予報を主語にした「同じくらい」、観測だけ、日数が下限、
// 速報値・予報の確定前、根拠が無い、予報を越えた日、条件を 1 つずつ外すと落ちる。
import { describe, expect, it } from "vitest";
import { type FlowEdge, type FlowSay, type FlowSayInput, flowSayOf } from "../../shared/claims/dayFlow";
import type { TodayMaxHeld } from "../../shared/claims/todayMaxHeld";
import { MAX_RUN, MAX_RUN_BY_ID, MAX_RUN_IDS } from "../../shared/words/maxRun";
import { sayOneOf } from "../../shared/words/rule";

const B = "2026-12-14";
const CTX = { baseDate: B };
const day = (n: number) => new Date(Date.parse(B + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
type Mk = { past: (number | null)[]; soFar?: number | null; todayFc?: number | null; tomorrowFc?: number | null; held?: TodayMaxHeld };
const inp = (m: Mk): FlowSayInput => ({
  item: "max",
  baseDate: B,
  past: m.past.map((d, k): FlowEdge => ({ from: day(k - m.past.length - 1), to: day(k - m.past.length), d, basis: "observed" })),
  ...(m.soFar !== undefined ? { soFar: { from: day(-1), to: B, d: m.soFar, bound: "atLeast" as const, basis: "soFar" as const } } : {}),
  ...(m.todayFc !== undefined ? { todayFc: { from: day(-1), to: B, d: m.todayFc, basis: "forecast" as const } } : {}),
  ...(m.tomorrowFc !== undefined ? { tomorrowFc: { from: B, to: day(1), d: m.tomorrowFc, basis: "forecast" as const } } : {}),
  todayHeld: m.held ?? "held",
});
const text = (s: FlowSay) => {
  const r = sayOneOf(MAX_RUN_IDS, MAX_RUN_BY_ID, s, CTX);
  return r.kind === "accepted" ? r.text : null;
};
const say = (m: Mk) => text(flowSayOf(inp(m)));

describe("最高気温の続き：文", () => {
  it("渡辺さんの例：今日ここまでも上がった日は今日まで数え、明日の見込み", () => {
    expect(say({ past: [-2, 1.5, 2], soFar: 1.2, tomorrowFc: 3 })).toBe("4日間連続で最高気温が上がりました。明日も上がる見込みです。");
    expect(say({ past: [-2, 1.5], soFar: 1.2, tomorrowFc: 3 })).toBe("3日間連続で最高気温が上がりました。明日も上がる見込みです。");
    expect(say({ past: [-2, 1.5], soFar: 1.2, tomorrowFc: -2 })).toBe("3日間連続で最高気温が上がりました。明日は下がる見込みです。");
  });
  it("朝（今日がまだ確かめられない）：昨日までで切り、今日の見込み（12/24 0:09 渡辺さん）", () => {
    expect(say({ past: [-2, 1.5, 2, 1.2], soFar: -3, todayFc: 2, tomorrowFc: 3 })).toBe("昨日まで4日間連続で最高気温が上がりました。今日も上がる見込みです。");
    expect(say({ past: [-2, 1.5, 2], todayFc: -2 })).toBe("昨日まで3日間連続で最高気温が上がりました。今日は下がる見込みです。");
    // 下がりは日が締まるまで今日を確かめられないので、いつもこの形
    expect(say({ past: [2, -1.5, -2], soFar: -3, todayFc: -1, tomorrowFc: -2 })).toBe("昨日まで3日間連続で最高気温が下がりました。今日も下がる見込みです。");
  });
  it("予報の差が 1℃ 未満：予報を主語にする（12/24 0:09 渡辺さん）", () => {
    expect(say({ past: [-2, 1.5], soFar: 1.2, tomorrowFc: 0 })).toBe("3日間連続で最高気温が上がりました。明日の予報は今日と同じくらいです。");
    expect(say({ past: [-2, 1.5, 2], todayFc: 0.4 })).toBe("昨日まで3日間連続で最高気温が上がりました。今日の予報は昨日と同じくらいです。");
  });
  it("予報が無い・読めない・予報を越えた日：観測の部品だけ", () => {
    expect(say({ past: [-2, 1.5, 2] })).toBe("昨日まで3日間連続で最高気温が上がりました。");
    expect(say({ past: [-2, 1.5, 2], todayFc: null })).toBe("昨日まで3日間連続で最高気温が上がりました。");
    // 昨日 12℃、今日ここまで 15℃、今日の予報 12℃、明日の予報 14℃：明日を言わない（外部レビュー 1 必須 4 の 2 行目）
    expect(say({ past: [-2, 1.5, 2], soFar: 3, todayFc: 0, tomorrowFc: 2, held: "exceeded" })).toBe("4日間連続で最高気温が上がりました。");
  });
  it("さかのぼって止まった：日数は下限で「少なくとも」", () => {
    expect(say({ past: [null, 1.5, 2], todayFc: 3 })).toBe("昨日まで少なくとも3日間連続で最高気温が上がりました。今日も上がる見込みです。");
  });
  it("言い切りの強さ（線の確かさと値の質、12/24 0:09 渡辺さん）：観測は仮置きでも言い切る。速報値は文に添えず根拠の行の印（12/24 札）。予報が確定前なら予報の部品を言わない", () => {
    const s = flowSayOf(inp({ past: [-2, 1.5, 2], todayFc: 3 }));
    expect(text({ ...s, grounds: { ...s.grounds, seen: "checked" } })).toBe(text({ ...s, grounds: { ...s.grounds, seen: "provisional" } }));
    const p = sayOneOf(MAX_RUN_IDS, MAX_RUN_BY_ID, { ...s, seen: { ...s.seen!, provisional: true } }, { baseDate: s.baseDate });
    expect(p).toMatchObject({ kind: "accepted", form: "observedProvisional", text: "昨日まで3日間連続で最高気温が上がりました。今日も上がる見込みです。" });
    expect(p.kind === "accepted" && p.evidence).toContain("quality:provisional");
    const q = sayOneOf(MAX_RUN_IDS, MAX_RUN_BY_ID, s, { baseDate: s.baseDate });
    expect(q.kind === "accepted" && q.evidence).not.toContain("quality:provisional");
    expect(text({ ...s, ahead: { ...(s.ahead as Extract<FlowSay["ahead"], { status: "ok" }>), provisional: true } })).toBe("昨日まで3日間連続で最高気温が上がりました。");
  });
});

describe("最高気温の続き：言わない", () => {
  it("観測の続きが 1 回だけ・1℃ 未満で切れた", () => {
    expect(say({ past: [-2, 2], todayFc: 3 })).toBeNull();
    expect(say({ past: [2, 2, 0.4], todayFc: 3 })).toBeNull();
  });
  it("観測の確かさが無い・分からない：何も言わない。予報の確かさが無い：予報の部品だけ言わない", () => {
    const s = flowSayOf(inp({ past: [-2, 1.5, 2], todayFc: 3 }));
    expect(text({ ...s, grounds: { ...s.grounds, seen: "none" } })).toBeNull();
    expect(text({ ...s, grounds: { ...s.grounds, seen: "unknown" } })).toBeNull();
    expect(text({ ...s, grounds: { ...s.grounds, ahead: "none" } })).toBe("昨日まで3日間連続で最高気温が上がりました。");
  });
  it("入口で断られた並び（日がずれた・先週の並び）", () => {
    const s = flowSayOf({ ...inp({ past: [-2, 1.5, 2], todayFc: 3 }), baseDate: "2026-12-21" });
    expect(s.status).toBe("refused");
    expect(text(s)).toBeNull();
  });
  it("条件を 1 つずつ外すと、別の材料で間違った文が出る（どの条件も効いている）", () => {
    const s = flowSayOf(inp({ past: [-2, 1.5, 2], todayFc: 3 }));
    const r = MAX_RUN_BY_ID.get("temp.max.run.up.yesterday.same")!;
    const wrong: FlowSay[] = [
      { ...s, status: "refused" },
      { ...s, item: "min" },
      { ...s, seen: { ...s.seen!, dir: "down" } },
      { ...s, seen: { ...s.seen!, through: "today" } },
      { ...s, relation: "opposite" },
      { ...s, seen: { ...s.seen!, exact: false } },
    ];
    for (const w of wrong) expect(sayOneOf([r.id], MAX_RUN_BY_ID, w, CTX).kind).toBe("suppressed");
    for (let k = 0; k < r.conditions.length; k++) {
      const loose = { ...r, conditions: r.conditions.filter((_, j) => j !== k) };
      const m = new Map(MAX_RUN_BY_ID).set(r.id, loose);
      expect(wrong.some((w) => sayOneOf([r.id], m, w, CTX).kind === "accepted"), r.conditions[k]!.id).toBe(true);
    }
  });
  it("言葉は 32 通り（向き 2 × 今日まで・昨日まで × 予報の部品 4 × 日数が確か・下限）", () => {
    expect(MAX_RUN).toHaveLength(32);
  });
});
