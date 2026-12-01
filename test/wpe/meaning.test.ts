// 値の意味の契約（外部レビュー 12/1 ER-02・03・04・07・12）：変数の登録・打ち切りの区間・実効パラメータ・品質の条件。
import { describe, expect, it } from "vitest";
import { detailMetric, type DetailMetricId } from "../../src/dayDetail";
import { intervalMean, intervalMedian, type CPoint } from "../../shared/wpe/censored";
import { defineOp, run } from "../../shared/wpe/op";
import { hourMean, hourMedian } from "../../shared/wpe/ops/hour";
import { standingStats } from "../../shared/wpe/ops/standing";
import type { Series, Val } from "../../shared/wpe/types";
import { VARS } from "../../shared/wpe/vars";

const n = (v: number): CPoint => ({ v });
const ge = (v: number): CPoint => ({ v, bound: "atLeast" });
const lt = (v: number): CPoint => ({ v, bound: "below" });

describe("打ち切りの中央値（ER-03：レビュー 6章の表）", () => {
  it.each([
    ["5・10・20以上（奇数）", [n(5), n(10), ge(20)], { v: 10 }],
    ["5・20以上・20以上", [n(5), ge(20), ge(20)], { lo: 20 }],
    ["5・10・20以上・20以上（偶数）", [n(5), n(10), ge(20), ge(20)], { lo: 15 }],
    ["20以下・25・30", [lt(20), n(25), n(30)], { v: 25 }],
    ["10以下・20以上（分からない）", [lt(10), ge(20)], {}],
    ["打ち切りなし（偶数）", [n(4), n(6), n(8), n(10)], { v: 7 }],
    ["下の側の打ち切りで上の端だけ", [lt(3), lt(3), n(5)], { hi: 3 }],
  ])("%s", (_, ps, want) => {
    expect(intervalMedian(ps as CPoint[])).toEqual(want);
  });
});

describe("打ち切りの平均（ER-04）", () => {
  it("確定値と、下の端・打ち切りの無い値だけの平均を分ける（5・10・20以上・20以上 → 13.75 以上、部分平均 7.5）", () => {
    expect(intervalMean([n(5), n(10), ge(20), ge(20)])).toEqual({ lo: 13.75, uncensored: 7.5 });
    expect(intervalMean([n(5), n(10)])).toEqual({ v: 7.5 });
    expect(intervalMean([lt(10), ge(20)])).toEqual({});
    expect(intervalMean([])).toEqual({});
  });
});

const vis = (vals: Val[]): Series => ({ var: "hour.visibility", key: "visibility", unit: "km", grain: "1h", points: vals.map((val, i) => ({ t: String(i), val })) });
const km = (v: number, q: "normal" | "partial" = "normal", bound?: "atLeast"): Val => ({ v, unit: "km", q, src: "JMA", ...(bound ? { bound } : {}) });

describe("系列の意味が演算に合うか（ER-02）", () => {
  it("登録に無い変数・単位の違い・細かさの違い・時間の意味の違い・材料に無い変数は断る", () => {
    const s = vis([km(10), km(12)]);
    expect(() => run(hourMedian, { ...s, var: "hour.cloud" })).toThrow(/登録に無い変数/);
    expect(() => run(hourMedian, { ...s, unit: "m" })).toThrow(/単位/);
    expect(() => run(hourMedian, { ...s, var: "day.max", unit: "℃" })).toThrow(/1h/);
    // 風向（円周量）は平均・中央値に渡せない
    expect(() => run(hourMean, { ...s, var: "hour.direction", unit: "°" })).toThrow(/circular/);
    // 気温の立ち位置の演算は、日の気温だけ
    expect(() => run(standingStats, { var: "hour.temp", key: "temp", unit: "℃", grain: "1d", points: [] })).toThrow();
    expect(() => run(standingStats, { var: "day.max", key: "max", unit: "℃", grain: "1d", points: [] })).not.toThrow();
  });
  it("変数の単位は、画面の物差し（src/dayDetail.ts）と同じ", () => {
    for (const v of VARS.filter((x) => x.id.startsWith("hour.") && x.id !== "hour.direction")) expect(detailMetric(v.id.slice(5) as DetailMetricId)?.unit, v.id).toBe(v.unit);
    for (const v of VARS) expect(v.from.length, v.id).toBeGreaterThan(0);
  });
});

describe("結果に実効の条件を残す（ER-07・ER-12）", () => {
  it("実際に使ったパラメータ・変数の版・品質ごとの数", () => {
    const out = run(hourMedian, vis([km(10), km(12, "partial"), km(20, "normal", "atLeast")]), { expected: 4 });
    expect("finding" in out).toBe(true);
    if (!("finding" in out)) return;
    expect(out.finding.params).toEqual({ expected: 4 });
    expect(out.finding.var).toEqual({ id: "hour.visibility", spec: 1 });
    expect(out.finding.quality).toEqual({ normal: 2, partial: 1 });
    const dflt = run(hourMedian, vis([km(10), km(12), km(13), km(14)]));
    expect("finding" in dflt && dflt.finding.params).toEqual({ expected: 7 });
  });
  it("演算ごとの品質の条件：正常だけの演算は、準正常を外して理由を残す（資料不足は書いても使わない）", () => {
    const strict = defineOp({ ...hourMedian, id: "t.strict", quality: ["normal", "insufficient"] });
    const out = run(strict, vis([km(10), km(12, "partial"), km(14)]), { expected: 2 });
    expect("finding" in out && out.finding.excluded).toEqual([{ t: "1", why: "quality:partial" }]);
    expect("finding" in out && out.finding.claim).toEqual({ v: 12, n: 2, censored: 0 });
  });
});
