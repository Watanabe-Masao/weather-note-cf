// 値の意味の契約（外部レビュー 12/1 ER-02・03・04・07・12）：変数の登録・打ち切りの区間・実効パラメータ・品質の条件。
import { describe, expect, it } from "vitest";
import { detailMetric, type DetailMetricId } from "../../src/dayDetail";
import { fromClaim, intervalMean, intervalMedian, intervalShape, toClaim, type CPoint } from "../../shared/wpe/censored";
import { defineOp, run, validDay, validTime } from "../../shared/wpe/op";
import { hourMean, hourMedian } from "../../shared/wpe/ops/hour";
import { standingStats } from "../../shared/wpe/ops/standing";
import type { Series, Val } from "../../shared/wpe/types";
import { censorOf, sourcesOf, VARS } from "../../shared/wpe/vars";

const n = (v: number): CPoint => ({ v });
const ge = (v: number): CPoint => ({ v, bound: "atLeast" });
const lt = (v: number): CPoint => ({ v, bound: "below" });
const le = (v: number): CPoint => ({ v, bound: "atMost" });
const gt = (v: number): CPoint => ({ v, bound: "above" });

const lo = (v: number, closed = true) => ({ lo: { v, closed } });
const hi = (v: number, closed = true) => ({ hi: { v, closed } });

describe("打ち切りの中央値（ER-03：レビュー 6章の表、R2-03 で端に「含むか」）", () => {
  it.each([
    ["5・10・20以上（奇数）", [n(5), n(10), ge(20)], { state: "exact", v: 10 }],
    ["5・20以上・20以上", [n(5), ge(20), ge(20)], { state: "lower", ...lo(20) }],
    ["5・10・20以上・20以上（偶数）", [n(5), n(10), ge(20), ge(20)], { state: "lower", ...lo(15) }],
    ["20未満・25・30", [lt(20), n(25), n(30)], { state: "exact", v: 25 }],
    ["10未満・20以上（分からない）", [lt(10), ge(20)], { state: "unbounded" }],
    ["打ち切りなし（偶数）", [n(4), n(6), n(8), n(10)], { state: "exact", v: 7 }],
    ["下の側の打ち切りで上の端だけ（未満は含まない）", [lt(3), lt(3), n(5)], { state: "upper", ...hi(3, false) }],
    ["以下は含む", [le(3), le(3), n(5)], { state: "upper", ...hi(3) }],
    ["より上は含まない", [n(5), gt(20), gt(20)], { state: "lower", ...lo(20, false) }],
  ])("%s", (_, ps, want) => {
    expect(intervalMedian(ps as CPoint[])).toEqual(want);
  });

  it("物理的な範囲で端を切る（湿度 0〜100：90以上・95以上・80 → 90〜100、未満なら 0 から）", () => {
    expect(intervalMedian([ge(90), ge(95), n(80)], { min: 0, max: 100 })).toEqual({ state: "range", lo: { v: 90, closed: true }, hi: { v: 100, closed: true } });
    expect(intervalMedian([lt(1), lt(1), n(5)], { min: 0 })).toEqual({ state: "range", lo: { v: 0, closed: true }, hi: { v: 1, closed: false } });
    expect(intervalShape(intervalMedian([ge(90), ge(95), n(80)], { min: 0, max: 100 }))).toBe("range");
  });

  it("JSON で往復しても境界が失われない（無限は持たない。主張の平らな形とも往復する）", () => {
    for (const ps of [[n(5), ge(20), ge(20)], [lt(3), lt(3), n(5)], [ge(90), ge(95), n(80)], [lt(10), ge(20)], [n(1), n(2)]] as CPoint[][]) {
      const x = intervalMedian(ps, { min: 0, max: 100 });
      const text = JSON.stringify(x);
      expect(text).not.toMatch(/null|Infinity/);
      expect(JSON.parse(text)).toEqual(x);
      expect(fromClaim(JSON.parse(JSON.stringify(toClaim(x))))).toEqual(x);
    }
  });
});

describe("第3回 R3-01：同じ数の開いた端・閉じた端、空の区間、状態", () => {
  it("T01 10・10・10より上 → 10（確定。より上の値がどれほど大きくても）、10・10・10未満 → 10（確定）", () => {
    expect(intervalMedian([n(10), n(10), gt(10)])).toEqual({ state: "exact", v: 10 });
    expect(intervalMedian([n(10), n(10), lt(10)])).toEqual({ state: "exact", v: 10 });
    // 10未満・10・10より上 → 10（確定）。10・10より上（偶数）→ 10 より上ではない：下の端 10（含む）
    expect(intervalMedian([lt(10), n(10), gt(10)])).toEqual({ state: "exact", v: 10 });
    expect(intervalMedian([n(10), gt(10), gt(10)])).toEqual({ state: "lower", ...lo(10, false) });
    expect(intervalMedian([n(10), le(10), le(10)])).toEqual({ state: "upper", ...hi(10) });
  });
  it("T02 物理的な範囲の端と空の区間：湿度 100 以上は 100（確定）、100 より上・0 未満は空", () => {
    expect(intervalMedian([ge(100), ge(100), n(90)], { min: 0, max: 100 })).toEqual({ state: "exact", v: 100 });
    expect(intervalMedian([gt(100), n(90), n(95)], { min: 0, max: 100 })).toEqual({ state: "empty" });
    expect(intervalMean([lt(0), n(5)], { min: 0 })).toEqual({ state: "empty" });
  });
  it("空の {} は無い：点が無い（none）と、限りが無い（unbounded）を分ける", () => {
    expect(intervalMedian([])).toEqual({ state: "none" });
    expect(intervalMedian([lt(10), ge(20)])).toEqual({ state: "unbounded" });
    expect(fromClaim(toClaim({ state: "none" }))).toEqual({ state: "none" });
  });
});

describe("打ち切りの平均（ER-04）", () => {
  it("確定値と、下の端・打ち切りの無い値だけの平均を分ける（5・10・20以上・20以上 → 13.75 以上、部分平均 7.5）", () => {
    expect(intervalMean([n(5), n(10), ge(20), ge(20)])).toEqual({ state: "lower", ...lo(13.75), uncensored: 7.5 });
    expect(intervalMean([n(5), n(10)])).toEqual({ state: "exact", v: 7.5 });
    expect(intervalMean([lt(10), ge(20)])).toEqual({ state: "unbounded" });
    expect(intervalMean([])).toEqual({ state: "none" });
    // 開いた端がまざれば、平均の端も開く
    expect(intervalMean([n(10), gt(20)])).toEqual({ state: "lower", ...lo(15, false), uncensored: 10 });
  });
});

describe("内部の入力の検証（R2-11）", () => {
  it("知らないパラメータ・有限でない数・範囲の外・整数でない数を断る", () => {
    const s = vis([km(10), km(12)]);
    expect(() => run(hourMedian, s, { window: 3 } as never)).toThrow(/無い/);
    expect(() => run(hourMedian, s, { expected: Number.NaN })).toThrow(/有限/);
    expect(() => run(hourMedian, s, { expected: Infinity })).toThrow(/有限/);
    expect(() => run(hourMedian, s, { expected: 0 })).toThrow(/以上/);
    expect(() => run(hourMedian, s, { expected: 2.5 })).toThrow(/整数/);
    expect(() => run(hourMedian, s, { expected: 2 })).not.toThrow();
  });
  it("T03 1つずつの値の単位が系列と違う・物理的な範囲の外は断る（湿度 120%・視程 −1km）", () => {
    expect(() => run(hourMedian, vis([km(10), { ...km(12), unit: "m" }]), { expected: 2 })).toThrow(/単位/);
    expect(() => run(hourMedian, vis([km(10), km(-1)]), { expected: 2 })).toThrow(/物理的な範囲/);
    const hum: Series = { var: "hour.humidity", key: "humidity", unit: "%", grain: "1h", points: [{ t: "0", val: { v: 80, unit: "%", q: "normal", src: "JMA" } }, { t: "1", val: { v: 120, unit: "%", q: "normal", src: "JMA" } }] };
    expect(() => run(hourMedian, hum, { expected: 2 })).toThrow(/物理的な範囲/);
  });
  it("T04 正しくない日付・時刻は断る（形が合っていても、暦に無い日・24時・60分）", () => {
    expect(validTime("2026-99-99T99:99")).toBe(false);
    expect(validTime("2026-02-30T10:00")).toBe(false);
    expect(validTime("2026-12-02T24:00")).toBe(false);
    expect(validTime("2026-12-02T23:59")).toBe(true);
    expect(validDay("2026-11-31")).toBe(false);
    expect(() => run(standingStats, { var: "day.max", key: "max", unit: "℃", grain: "1d", points: [{ t: "2026-99-99", val: { v: 10, unit: "℃", q: "normal", src: "JMA" } }] })).toThrow(/正しくない日付/);
  });
  it("値の出どころが取得元と違う・取得元が打ち切らない向きは断る", () => {
    const s = { ...vis([km(10), { ...km(12), src: "Open-Meteo" }]), source: "jma.hourly" };
    expect(() => run(hourMedian, s, { expected: 2 })).toThrow(/出どころ/);
    const b = { ...vis([km(10), { ...km(12), bound: "below" as const }]), source: "jma.hourly" };
    expect(() => run(hourMedian, b, { expected: 2 })).toThrow(/打ち切らない/);
  });
  it("有限でない値は断る（欠測は値の無いわけで渡す）", () => {
    expect(() => run(hourMedian, vis([km(10), km(Number.NaN)]), { expected: 2 })).toThrow(/有限でない/);
    expect(() => run(hourMedian, vis([km(10), km(Infinity)]), { expected: 2 })).toThrow(/有限でない/);
  });
  it("値の性質と時間の意味は別の軸（R2-02）：風向は円周量・瞬間", () => {
    expect(VARS.find((v) => v.id === "hour.direction")).toMatchObject({ nature: "circular", time: "instant" });
    for (const v of VARS) expect(["instant", "sum", "mean", "max", "min"]).toContain(v.time);
  });
  it("打ち切りは取得元の仕様（R2-01）：視程の 20km は気象庁の表・アメダス・Open-Meteo の項目が持ち、変数は持たない", () => {
    expect(censorOf("hour.visibility", "jma.hourly")).toEqual({ bound: "atLeast", at: 20 });
    expect(censorOf("hour.temp")).toBeUndefined();
    expect("censoredAt" in (VARS.find((v) => v.id === "hour.visibility") as object)).toBe(false);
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
    // 取得元：登録に無い・その変数を出さない取得元は断る（R2-01）
    expect(() => run(hourMedian, { ...s, source: "nowhere" })).toThrow(/取得元/);
    expect(() => run(hourMedian, { ...s, source: "jma.daily" })).toThrow(/出さない/);
    // 気温の立ち位置の演算は、日の気温だけ
    expect(() => run(standingStats, { var: "hour.temp", key: "temp", unit: "℃", grain: "1d", points: [] })).toThrow();
    expect(() => run(standingStats, { var: "day.max", key: "max", unit: "℃", grain: "1d", points: [] })).not.toThrow();
  });
  it("変数の単位は、画面の物差し（src/dayDetail.ts）と同じ", () => {
    for (const v of VARS.filter((x) => x.id.startsWith("hour.") && x.id !== "hour.direction")) expect(detailMetric(v.id.slice(5) as DetailMetricId)?.unit, v.id).toBe(v.unit);
    // どの変数も、出す取得元が少なくとも1つある（R2-01）。
    for (const v of VARS) expect(sourcesOf(v.id).length, v.id).toBeGreaterThan(0);
  });
});

describe("結果に実効の条件を残す（ER-07・ER-12）", () => {
  it("実際に使ったパラメータ・変数の版・品質ごとの数", () => {
    const out = run(hourMedian, vis([km(10), km(12, "partial"), km(20, "normal", "atLeast")]), { expected: 4 });
    expect("finding" in out).toBe(true);
    if (!("finding" in out)) return;
    expect(out.finding.params).toEqual({ expected: 4 });
    expect(out.finding.var).toEqual({ id: "hour.visibility" });
    const withSrc = run(hourMedian, { ...vis([km(10), km(12)]), source: "jma.hourly", origin: "obs" }, { expected: 2 });
    expect("finding" in withSrc && withSrc.finding.var).toEqual({ id: "hour.visibility", source: { id: "jma.hourly", spec: 1 }, origin: "obs" });
    expect(out.finding.quality).toEqual({ normal: 2, partial: 1 });
    const dflt = run(hourMedian, vis([km(10), km(12), km(13), km(14)]));
    expect("finding" in dflt && dflt.finding.params).toEqual({ expected: 7 });
  });
  it("演算ごとの品質の条件：正常だけの演算は、準正常を外して理由を残す（資料不足は書いても使わない）", () => {
    const strict = defineOp({ ...hourMedian, id: "t.strict", quality: ["normal", "insufficient"] });
    const out = run(strict, vis([km(10), km(12, "partial"), km(14)]), { expected: 2 });
    expect("finding" in out && out.finding.excluded).toEqual([{ t: "1", why: "quality:partial" }]);
    expect("finding" in out && out.finding.claim).toEqual({ state: "exact", v: 12, n: 2, censored: 0 });
  });
});
