// 期間のいちばん低い値との比べの主張（shared/claims/periodLow.ts、12/18 渡辺さん「主張に比べの相手を 1 つ足す」）。
// 言葉の成立条件の共通仕様 第 3 版 10.4 の入力の例（今日 12/18、今冬 12/1〜）を、日の主張（dayValueClaim）と WPE の入口（aggregateOf）から作って確かめる。
// 答えは手で書いた（差の程度は X1 の言い直しの表、見せる差は両側を見せる桁に丸めてから引く）。
import { describe, expect, it } from "vitest";
import { dayValueClaim } from "../../shared/claims/day";
import { periodLowDiffClaim, seasonLowFrame } from "../../shared/claims/periodLow";
import type { WeatherRow } from "../../shared/types";
import { type AggDay, aggregateOf } from "../../shared/wpe/publicPeriod";
import { shownDiff } from "../../shared/x1/question";

const P = "47893";
const FETCHED = Date.parse("2026-12-18T00:00:00Z"); // 12/18 9 時（日本時間）
const row = (date: string, min: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 8, max: min + 10, min, rain: 0, sun: 5, ...o });
const dateOf = (d: number) => `2026-12-${String(d).padStart(2, "0")}`;
/** 12/1 から、渡した数だけの日（null は行が無い日）。 */
const period = (mins: (number | null)[], o: (d: string) => Partial<WeatherRow> = () => ({})): AggDay[] =>
  mins.map((m, i) => ({ date: dateOf(i + 1), row: m == null ? null : row(dateOf(i + 1), m, o(dateOf(i + 1))), fixed: true, fetchedAt: FETCHED }));
/** 12/1〜12/16 の最低（いちばん低いのは 12/9 の 1.2）。 */
const WINTER = [5, 4.1, 3, 6, 2.5, 3.3, 4, 2, 1.2, 3, 4, 5, 2.2, 3.1, 1.9, 2.4];
const cmp = (target: WeatherRow, days: AggDay[], frame = seasonLowFrame(target.date), place = P) =>
  periodLowDiffClaim({ target: dayValueClaim(target, P, "min"), place, frame, lowest: aggregateOf("period.lowestMin", place, days, frame) });
/** 今日（12/18）ここまでの観測の最低（予報 2.0 を下回った）。 */
const soFar = (v: number): WeatherRow => ({ ...row("2026-12-18", v), type: "forecast", observed: { upTo: 6, min: { n: 5 } } }) as unknown as WeatherRow;
const brief = (c: ReturnType<typeof cmp>) => [c.value.kind, c.conds.lowest?.shown?.d, c.answer?.dir];

describe("今冬の期間（seasonOf から）", () => {
  it("季節の初めの日から、対象の日の前の日まで（to は含まない）", () => {
    expect(seasonLowFrame("2026-12-18")).toEqual({ from: "2026-12-01", to: "2026-12-18" });
    expect(seasonLowFrame("2027-02-03")).toEqual({ from: "2026-12-01", to: "2027-02-03" });
    expect(seasonLowFrame("2027-03-01")).toEqual({ from: "2027-03-01", to: "2027-03-01" });
  });
});

describe("過ぎた日（昨日 12/17）：対象は確定", () => {
  const days = period(WINTER);
  it("鍵：相手は期間のいちばん低い値、against は 12/1〜12/16、定義は対象の定義から", () => {
    const c = cmp(row("2026-12-17", 1.8), days);
    expect(c.key).toMatchObject({ place: P, item: "min", side: "diff", span: { from: "2026-12-17", to: "2026-12-17" }, against: { from: "2026-12-01", to: "2026-12-16" }, partner: "periodLowest", def: "day.min.vsPeriodLowest", rev: 1, rules: "day.target@3" });
    expect(c.conds.lowest).toMatchObject({ op: "agg.extreme@2", v: 1.2, t: "2026-12-09", same: 1, expected: 16, used: 16, unknownDays: 0, limited: 0, shown: { target: 1.8, low: 1.2, d: 0.6 } });
    expect(c.guarantee).toBe("observed");
  });
  it("期間がそろっていれば確定の差：あと 0.6・並んだ・下回った", () => {
    expect(brief(cmp(row("2026-12-17", 1.8), days))).toEqual(["fixed", 0.6, ">"]);
    expect(brief(cmp(row("2026-12-17", 1.2), days))).toEqual(["fixed", 0, "="]);
    expect(brief(cmp(row("2026-12-17", 0.8), days))).toEqual(["fixed", -0.4, "<"]);
  });
  it("差の値は丸めない、見せる差は両側を丸めてから引く", () => {
    const c = cmp(row("2026-12-17", 1.84), days);
    expect(c.value.v).toBeCloseTo(0.64, 10);
    expect(c.conds.lowest?.shown).toEqual({ target: 1.8, low: 1.2, d: 0.6, digits: 1 });
  });
  it("期間に欠けがあれば下限の差：正なら「>」、負なら向きは分からない（確かめた日の中でいちばん低い、だけ）", () => {
    const gap = period(WINTER.map((v, i) => (i === 3 ? null : v)));
    expect(cmp(row("2026-12-17", 1.8), gap).conds.lowest).toMatchObject({ unknownDays: 1, used: 15 });
    expect(brief(cmp(row("2026-12-17", 1.8), gap))).toEqual(["lower", 0.6, ">"]);
    expect(brief(cmp(row("2026-12-17", 1.2), gap))).toEqual(["lower", 0, ">="]);
    expect(brief(cmp(row("2026-12-17", 0.8), gap))).toEqual(["lower", -0.4, "unknown"]);
  });
  it("期間の締めの前の速報の日も上限（欠けと同じ向き）", () => {
    const early = period(WINTER, (d) => (d === "2026-12-09" ? { provider: "JMA-recent", quality: { min: "partial" } } : {}));
    const c = cmp(row("2026-12-17", 1.8), early);
    expect([c.value.kind, c.conds.lowest?.limited]).toEqual(["lower", 1]);
  });
});

describe("今日（12/18）：今日ここまでの観測は上限", () => {
  const days = period([...WINTER, 3]); // 12/17 は 3.0
  it("期間が確定：差は上限。正の差は向きが分からない（このあと下がりうる）、0 は「<=」、負は「<」", () => {
    expect(dayValueClaim(soFar(1.8), P, "min").value.kind).toBe("upper");
    expect(brief(cmp(soFar(1.8), days))).toEqual(["upper", 0.6, "unknown"]);
    expect(brief(cmp(soFar(1.2), days))).toEqual(["upper", 0, "<="]);
    expect(brief(cmp(soFar(0.8), days))).toEqual(["upper", -0.4, "<"]);
    expect(cmp(soFar(1.8), days).key.def).toBe("day.min.soFar.vsPeriodLowest");
  });
  it("上限の側は切り上げて見せる（保証を強めない。shownSide）", () => {
    expect(cmp(soFar(1.84), days).conds.lowest?.shown).toMatchObject({ target: 1.9, d: 0.7 });
  });
  it("期間にも欠けがあれば、上限どうしで差は不明", () => {
    const gap = period([...WINTER, null]);
    const c = cmp(soFar(1.8), gap);
    expect([c.value.kind, c.value.v, c.answer?.dir]).toEqual(["unknown", null, "unknown"]);
  });
  it("今日の最低が予報なら断る（予報の値とは比べない）", () => {
    const c = cmp({ ...row("2026-12-18", 2), type: "forecast" }, days);
    expect([c.value.kind, c.value.why, c.conds.refused?.code]).toEqual(["unknown", "refused", "forecast"]);
  });
});

describe("断る・出さない", () => {
  const days = period(WINTER);
  it("期間の終わりが対象の日でない（対象の日を含める・間が空く）", () => {
    expect(cmp(row("2026-12-17", 1.8), period([...WINTER, 1.8]), { from: "2026-12-01", to: "2026-12-18" }).conds.refused?.code).toBe("frame");
    expect(cmp(row("2026-12-17", 1.8), period(WINTER.slice(0, 15)), { from: "2026-12-01", to: "2026-12-16" }).conds.refused?.code).toBe("frame");
  });
  it("季節の初めの日は期間が空（入口を呼ぶ前に断る。空の frame は WPE の入口が受けない）", () => {
    const lowest = { answer: { ok: true, asset: "agg.extreme@2", verification: "verified", effective: "verified", notes: [] } } as never;
    expect(periodLowDiffClaim({ target: dayValueClaim(row("2026-12-01", 1.8), P, "min"), place: P, frame: seasonLowFrame("2026-12-01"), lowest }).conds.refused?.code).toBe("frame");
  });
  it("地点が違う", () => {
    expect(cmp(row("2026-12-17", 1.8), days, undefined, "44132").conds.refused?.code).toBe("target");
  });
  it("最低でない主張・ほかの意味の答えは断る", () => {
    const frame = seasonLowFrame("2026-12-17");
    const max = periodLowDiffClaim({ target: dayValueClaim(row("2026-12-17", 1.8), P, "max"), place: P, frame, lowest: aggregateOf("period.lowestMin", P, days, frame) });
    expect(max.conds.refused?.code).toBe("target");
    const mean = periodLowDiffClaim({ target: dayValueClaim(row("2026-12-17", 1.8), P, "min"), place: P, frame, lowest: aggregateOf("period.minMean", P, days, frame) });
    expect(mean.conds.refused).toMatchObject({ code: "finding" });
  });
  it("期間に使える日が無ければ short、対象の日が無ければそのわけ", () => {
    expect(cmp(row("2026-12-17", 1.8), period(WINTER, () => ({ quality: { min: "insufficient" } }))).value.why).toBe("short");
    // 行が 1 つも無い期間は、WPE の入口が出どころの分からない系列として断る（そのわけを持つ）
    expect(cmp(row("2026-12-17", 1.8), period(WINTER.map(() => null))).conds.refused?.code).toBe("data-use");
    const none = cmp(row("2026-12-17", 1.8, { min: null as unknown as number }), days);
    expect([none.value.kind, none.answer?.dir]).toEqual(["unknown", "unknown"]);
  });
});

describe("X1 の見せる差は変わらない（shownSide に分けただけ）", () => {
  it("幅なしと下限の側（X1 の値は上限を持たない）", () => {
    const v = (kind: "fixed" | "lower", x: number) => ({ knowing: { v: x, digits: 1 as const, kind, how: "observed" as const } }) as never;
    expect(shownDiff(v("lower", 22.19), v("fixed", 19.25))).toMatchObject({ d: 2.8, kind: "lower" });
    expect(shownDiff(v("fixed", 22.15), v("fixed", 19.3))).toMatchObject({ d: 2.9, kind: "fixed" });
  });
});
