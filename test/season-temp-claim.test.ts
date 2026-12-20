// 季節の中の暖かさの主張（shared/claims/seasonTemp.ts、外部設計レビュー STP-01〜09・T-ST01〜20）：平年の最高気温の線の上で今日の値を逆に引く。
// 平年は高知の本物（research/standing-normal/data/kochi_normals_1991-2020.csv）と、反例のために作った線の 2 つで確かめる。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addDays } from "../shared/dates";
import { NORMAL_SPREAD } from "../shared/normalSpread";
import { SEARCH_DAYS, type SeasonNormals, seasonNormalsOf, seasonTempClaimOf } from "../shared/claims/seasonTemp";
import type { Claim } from "../shared/claims/types";
import { normalStep, spreadAt } from "../shared/wpe/ops/standing";

const ST = "47893";
const kochi: SeasonNormals = seasonNormalsOf(
  ST,
  "1991〜2020",
  readFileSync("research/standing-normal/data/kochi_normals_1991-2020.csv", "utf8")
    .trim()
    .split("\n")
    .slice(1)
    .map((l) => l.split(","))
    .map(([md, , max]) => ({ md: md!, max: Number(max) })),
)!;
const claimOf = (v: number | null, kind: "fixed" | "lower" | "upper" = "fixed", guarantee: "observed" | "forecast" = "observed", place = ST, date = "2026-12-19") =>
  ({ key: { place, item: "max", grain: "day", side: "value", span: { from: date, to: date } }, value: { kind: v == null ? "unknown" : kind, v, unit: "℃" }, marks: {}, conds: {}, guarantee, source: "" }) as unknown as Claim;
const ok = (today: string, v: number, o: { kind?: "fixed" | "lower"; g?: "observed" | "forecast"; normals?: SeasonNormals; table?: typeof NORMAL_SPREAD } = {}) => {
  const c = seasonTempClaimOf(today, claimOf(v, o.kind, o.g, ST, today), o.normals ?? kochi, o.table ?? NORMAL_SPREAD);
  if (c.kind !== "ok") throw new Error(JSON.stringify(c));
  return c;
};
/** 1 年の月日（2/29 を含む 366 日）の平年の線を関数から作る。 */
const ALL_MD = Array.from({ length: 366 }, (_, i) => addDays("2024-01-01", i).slice(5));
const made = (f: (md: string, i: number) => number | null, station = ST): SeasonNormals => seasonNormalsOf(station, "test", ALL_MD.map((md, i) => ({ md, max: f(md, i) })))!;
/** どの日も同じ境目の表（段を決めやすく）。 */
const flatTable = [{ station: ST, period: { max: "t", min: "t", temp: "t" }, p: { max: ALL_MD.map(() => [1, 2, 3] as const), min: [], temp: [] } }] as unknown as typeof NORMAL_SPREAD;

describe("A 主張：高知の本物の平年", () => {
  it("12/19 の 18.0℃ は 11/23（今日から −26 日）、平年 13.8℃、差 +4.2℃、段 +2", () => {
    const c = ok("2026-12-19", 18.0);
    expect([c.normal, c.gap, c.step]).toEqual([13.8, 4.2, normalStep(4.2, spreadAt(NORMAL_SPREAD, ST, "max", "2026-12-19")!)]);
    expect(c.step).toBe(2);
    expect([c.chosen?.rep, c.chosen?.repDays, c.chosen?.repNormal]).toEqual(["2026-11-23", -26, 18.0]);
    expect(c.beyond).toBeNull();
  });
  it("17.2℃ は 11/29、9.6℃ は 1 年の最低（1/24 ごろ 11.8℃）より低く交点が無い", () => {
    expect(ok("2026-12-19", 17.2).chosen?.rep).toBe("2026-11-29");
    const c = ok("2026-12-19", 9.6);
    expect([c.chosen, c.beyond, c.min.v]).toEqual([null, "belowMin", 11.8]);
    expect(c.min.dates.every((d) => kochi.max.get(d.slice(5)) === 11.8)).toBe(true);
  });
  it("T-ST03 春と秋に交点があれば暦日の近い方（3/10 の暖かい日は 4 月の側）", () => {
    const c = ok("2027-03-10", 20.0);
    expect(c.candidates.length).toBeGreaterThanOrEqual(2);
    expect(c.chosen!.repDays).toBeGreaterThan(0);
    expect(c.chosen!.rep.slice(5, 7)).toBe("04");
  });
  it("T-ST06 年をまたぐ：1/5 の暖かい日は前の年の 12 月", () => {
    const c = ok("2027-01-05", 15.0);
    expect(c.chosen!.rep.startsWith("2026-12")).toBe(true);
  });
  it("T-ST07 探す窓は 367 日で、うるう年でも 1 年の月日を全部覆う", () => {
    for (const today of ["2027-12-19", "2028-02-29", "2028-08-30"]) {
      const c = ok(today, 20);
      expect(c.series.length).toBe(2 * SEARCH_DAYS + 1);
      expect(new Set(c.series.map((s) => s.date.slice(5))).size).toBeGreaterThanOrEqual(365);
    }
  });
});

describe("A 主張：作った線での反例", () => {
  const vee = made((_, i) => 10 + (i < 183 ? 183 - i : i - 183) * 0.1); // 7/2 ごろが底の V（365 の窓で両側に交点）
  it("T-ST02 同じ値が 5 日続く所は 1 つの一致区間、代表日は今日に近い端", () => {
    const flatRun = made((md) => (md >= "11-20" && md <= "11-24" ? 18 : md < "11-20" && md > "06-30" ? 18.5 : 17.5));
    const c = ok("2026-12-19", 18, { normals: flatRun, table: flatTable });
    const eq = c.candidates.filter((x) => x.kind === "equal");
    expect(eq.map((x) => [x.from, x.to, x.rep])).toContainEqual(["2026-11-20", "2026-11-24", "2026-11-24"]);
  });
  it("T-ST04 局所の上下で 4 つの交点があれば全部を候補にして比べる", () => {
    const wavy = made((md) => (["12-01", "12-10"].includes(md) ? 20 : ["11-20", "12-29"].includes(md) ? 16 : 18.4));
    const c = ok("2026-12-19", 19, { normals: wavy, table: flatTable });
    expect(c.candidates.filter((x) => x.kind === "cross").length).toBe(4);
    expect([c.chosen!.from, c.chosen!.rep]).toEqual(["2026-12-10", "2026-12-11"]); // 12/10〜11 の間（位置は 12/10 から 0.625 日）
  });
  it("T-ST05 過去と未来が同じ近さなら過ぎた側", () => {
    const sym = made((md) => (md === "12-09" || md === "12-29" ? 20 : 15));
    const c = ok("2026-12-19", 20, { normals: sym, table: flatTable });
    expect(c.chosen!.rep).toBe("2026-12-09");
  });
  it("T-ST08 交点が 2 日の中ほど：位置は補間、代表日の平年値と今日の値の差を持つ", () => {
    const lin = made((md) => (md === "11-23" ? 18.1 : md === "11-24" ? 17.8 : md < "11-23" && md > "06-30" ? 18.5 : 17.5));
    const c = ok("2026-12-19", 18.0, { normals: lin, table: flatTable });
    const x = c.candidates.find((y) => y.from === "2026-11-23")!;
    expect(x.kind).toBe("cross");
    expect(x.pos).toBeCloseTo(-26 + 1 / 3, 6);
    expect([x.rep, x.repNormal, x.repGap]).toEqual(["2026-11-23", 18.1, -0.1]);
  });
  it("T-ST10・T-ST11 1 年の最低が何日も続けば全部の日を返し、ちょうどは交点（超えたと言わない）", () => {
    const c = ok("2026-12-19", 10, { normals: made((md) => (md >= "01-23" && md <= "01-25" ? 10 : 12)), table: flatTable });
    expect(c.min.dates.map((d) => d.slice(5))).toEqual(["01-23", "01-24", "01-25"]);
    expect(c.min.rep).toBe("2027-01-23");
    expect(c.beyond).toBeNull();
    expect(c.chosen?.kind).toBe("equal");
  });
  it("T-ST13 平年値に 1 日だけ欠けがあれば交点も極値も出さない", () => {
    const gap = made((md) => (md === "03-01" ? null : 15));
    expect(seasonTempClaimOf("2026-12-19", claimOf(18), gap, flatTable)).toEqual({ kind: "none", why: "normalGap" });
  });
  it("T-ST15 地点が違う平年値は混ぜない、T-ST20 月日が重なる並びは断る", () => {
    expect(seasonTempClaimOf("2026-12-19", claimOf(18), made(() => 15, "47662"), flatTable)).toEqual({ kind: "none", why: "station" });
    expect(seasonNormalsOf(ST, null, [{ md: "01-01", max: 1 }, { md: "01-01", max: 2 }])).toBeNull();
  });
  it("T-ST19 平年値が 1 年じゅう同じでも壊れない（全部が一致区間 1 つ、極値は全部の日）", () => {
    const c = ok("2026-12-19", 15, { normals: made(() => 15), table: flatTable });
    expect(c.candidates.length).toBe(1);
    expect(c.min.dates.length).toBe(2 * SEARCH_DAYS + 1);
    expect(ok("2026-12-19", 16, { normals: made(() => 15), table: flatTable }).beyond).toBe("aboveMax");
  });
  it("値の種類：ここまで（lower）も作る、上限（upper）や値なしは断る。平年がまだなら loading", () => {
    expect(ok("2026-12-19", 18, { kind: "lower" }).valueKind).toBe("lower");
    expect(seasonTempClaimOf("2026-12-19", claimOf(18, "upper"), kochi)).toEqual({ kind: "none", why: "valueKind" });
    expect(seasonTempClaimOf("2026-12-19", claimOf(null), kochi)).toEqual({ kind: "none", why: "noValue" });
    expect(seasonTempClaimOf("2026-12-19", claimOf(18), null)).toEqual({ kind: "loading" });
    expect(ok("2026-12-19", 18, { g: "forecast" }).guarantee).toBe("forecast");
    expect(vee.max.size).toBeGreaterThan(300);
  });
  it("SW-T05〜T07 入口の契約：資料不足の印・別の日・選んだ時間帯・1〜T 時・差・推定の保証は断る（外部実装レビュー SW-05）", () => {
    const base = claimOf(18) as unknown as { key: Record<string, unknown>; marks: Record<string, unknown>; guarantee: string };
    const with_ = (o: { key?: Record<string, unknown>; marks?: Record<string, unknown>; guarantee?: string }) =>
      seasonTempClaimOf("2026-12-19", { ...base, key: { ...base.key, ...o.key }, marks: { ...base.marks, ...o.marks }, guarantee: o.guarantee ?? base.guarantee } as unknown as Claim, kochi);
    expect(with_({}).kind).toBe("ok");
    expect(with_({ marks: { insufficient: true } })).toEqual({ kind: "none", why: "quality" });
    expect(with_({ key: { span: { from: "2026-12-18", to: "2026-12-18" } } })).toEqual({ kind: "none", why: "target" });
    expect(with_({ key: { span: { from: "2026-12-19", to: "2026-12-19", bands: "morning" } } })).toEqual({ kind: "none", why: "target" });
    expect(with_({ key: { upTo: 12 } })).toEqual({ kind: "none", why: "target" });
    expect(with_({ key: { grain: "month" } })).toEqual({ kind: "none", why: "target" });
    expect(with_({ key: { side: "diff" } })).toEqual({ kind: "none", why: "target" });
    for (const g of ["estimate", "convention", "computed"]) expect(with_({ guarantee: g })).toEqual({ kind: "none", why: "guarantee" });
    expect(ok("2026-12-19", 18).guarantee).toBe("observed");
  });
  it("SW-02 冬の暖かい日：先の側に交点があれば ahead、窓の中に無ければ noAhead（いちばん近い交点）、ほかの季節は nearest", () => {
    expect(ok("2026-01-01", 26).pickRule).toBe("ahead");
    const far = ok("2026-01-01", 30);
    expect(far.pickRule).toBe("noAhead");
    expect(far.picked).toEqual(far.chosen);
    expect(ok("2026-10-20", 29).pickRule).toBe("nearest");
    expect(ok("2026-12-19", 10).pickRule).toBe("nearest"); // 冬でも寒い側は nearest
  });
  it("T-ST12 段は丸めた差で、80% 点ちょうどは段 1、超えると段 2（既にある normalStep と同じ）", () => {
    const n = made(() => 10);
    expect(ok("2026-12-19", 12, { normals: n, table: flatTable }).step).toBe(1);
    expect(ok("2026-12-19", 12.1, { normals: n, table: flatTable }).step).toBe(2);
    expect(ok("2026-12-19", 12.04, { normals: n, table: flatTable }).step).toBe(1);
    expect(ok("2026-12-19", 7.9, { normals: n, table: flatTable }).step).toBe(-2);
  });
});
