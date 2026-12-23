// 最高気温の続き（shared/words/maxRun.ts、12/23 23:12 渡辺さん「観測＋明日＋も（は）＋予報」）：状態の側の材料（flowSayOf）だけを読んで文を選ぶ。
// 渡辺さんの例の文、つなぎの も／は、明日がほぼ同じ、観測だけ、日数が下限、根拠が無い、条件を 1 つずつ外すと落ちる。
import { describe, expect, it } from "vitest";
import { type FlowEdge, type FlowSay, flowSayOf } from "../../shared/claims/dayFlow";
import { MAX_RUN, MAX_RUN_BY_ID, MAX_RUN_IDS } from "../../shared/words/maxRun";
import { sayOneOf } from "../../shared/words/rule";

const CTX = { baseDate: "2026-12-14" };
/** ds の前に 1℃ 以上の逆向きを 1 つ置く（続きの始まりが確か）。最後が予報なら ahead。 */
const say = (ds: (number | null)[], ahead?: number | null, start: number | null = ds[0]! > 0 ? -2 : 2) => {
  const all = [start, ...ds, ...(ahead === undefined ? [] : [ahead])];
  const e: FlowEdge[] = all.map((d, i) => ({
    from: `2026-12-${String(5 + i).padStart(2, "0")}`,
    to: `2026-12-${String(6 + i).padStart(2, "0")}`,
    d,
    basis: ahead !== undefined && i === all.length - 1 ? "forecast" : "observed",
  }));
  return flowSayOf(e);
};
const text = (s: FlowSay) => {
  const r = sayOneOf(MAX_RUN_IDS, MAX_RUN_BY_ID, s, CTX);
  return r.kind === "accepted" ? r.text : null;
};

describe("最高気温の続き：文", () => {
  it("渡辺さんの例：上がり 3 回（4 日間）で明日も上がる", () => {
    // 上がり 3 回＝値の日数 4（12/23 決めたこと 4）。例の「3日間」は上がり 2 回のとき
    expect(text(say([1.5, 2, 1.2], 3))).toBe("4日間連続で最高気温が上がりました。明日も上がる見込みです。");
    expect(text(say([1.5, 2], 3))).toBe("3日間連続で最高気温が上がりました。明日も上がる見込みです。");
  });
  it("つなぎは状態の関係で選ぶ：逆なら「明日は下がる」、1℃ 未満なら「明日はほぼ同じ」", () => {
    expect(text(say([1.5, 2], -2))).toBe("3日間連続で最高気温が上がりました。明日は下がる見込みです。");
    expect(text(say([-1.5, -2], 1))).toBe("3日間連続で最高気温が下がりました。明日は上がる見込みです。");
    expect(text(say([-1.5, -2], -1))).toBe("3日間連続で最高気温が下がりました。明日も下がる見込みです。");
    expect(text(say([1.5, 2], 0.4))).toBe("3日間連続で最高気温が上がりました。明日はほぼ同じ見込みです。");
  });
  it("明日の予報が無い・分からない：観測の部品だけ（見込みと言わない）", () => {
    expect(text(say([1.5, 2]))).toBe("3日間連続で最高気温が上がりました。");
    expect(text(say([1.5, 2], null))).toBe("3日間連続で最高気温が上がりました。");
  });
  it("さかのぼって止まった（前が分からない）：日数は下限で「少なくとも」", () => {
    expect(text(say([1.5, 2], 3, null))).toBe("少なくとも3日間連続で最高気温が上がりました。明日も上がる見込みです。");
  });
});

describe("最高気温の続き：言わない", () => {
  it("観測の続きが 1 回だけ・1℃ 未満で切れた（続きでない）", () => {
    expect(text(say([2], 3))).toBeNull();
    expect(text(say([2, 0.4], 3))).toBeNull();
  });
  it("根拠が無い・分からない（台帳の確かさ）", () => {
    const s = say([1.5, 2], 3);
    expect(text({ ...s, grounds: "none" })).toBeNull();
    expect(text({ ...s, grounds: "unknown" })).toBeNull();
    expect(text({ ...s, grounds: "checked" })).not.toBeNull();
  });
  it("どの材料にも、成り立つ言葉は多くて 1 つ", () => {
    const cases: FlowSay[] = [say([1.5, 2], 3), say([1.5, 2], -2), say([1.5, 2], 0.4), say([1.5, 2]), say([-1.5, -2, -1], 1), say([1.5, 2], 3, null), say([2], 3)];
    for (const s of cases) expect(MAX_RUN.filter((r) => sayOneOf([r.id], MAX_RUN_BY_ID, s, CTX).kind === "accepted").length).toBeLessThanOrEqual(1);
  });
  it("条件を 1 つずつ外すと、別の材料で間違った文が出る（どの条件も効いている）", () => {
    const s = say([1.5, 2], 3);
    const wrong: FlowSay[] = [{ ...s, seen: { ...s.seen!, dir: "down" } }, { ...s, relation: "opposite" }, { ...s, seen: { ...s.seen!, exact: false } }];
    const r = MAX_RUN_BY_ID.get("temp.max.run.up.same")!;
    for (let k = 0; k < r.conditions.length; k++) {
      const loose = { ...r, conditions: r.conditions.filter((_, j) => j !== k) };
      const m = new Map(MAX_RUN_BY_ID).set(r.id, loose);
      expect(wrong.some((w) => sayOneOf([r.id], m, w, CTX).kind === "accepted"), r.conditions[k]!.id).toBe(true);
    }
  });
});
