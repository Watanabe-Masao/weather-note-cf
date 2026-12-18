// 期間のいちばん低い値との比べの主張（shared/claims/periodLow.ts、12/18 渡辺さん「主張に比べの相手を 1 つ足す」）。
// 言葉の成立条件の共通仕様 第 3 版 10.4 の入力の例（今日 12/18、今冬 12/1〜）を、日の主張（dayValueClaim）から作って確かめる。期間の答えは
// 主張の側が WPE の入口を呼んで作る（外部審査 R5-01）。R5-T01〜T17 の反例もここで確かめる。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { dayValueClaim } from "../../shared/claims/day";
import { claimKeyText } from "../../shared/claims/period";
import { lowestFindingWhy, periodLowDiffClaim, seasonLowFrame } from "../../shared/claims/periodLow";
import type { WeatherRow } from "../../shared/types";
import { addDays, daysBetween } from "../../shared/dates";
import { type AggDay, aggregateOf } from "../../shared/wpe/publicPeriod";
import type { Finding } from "../../shared/wpe/types";
import { diffKind, shownDiff } from "../../shared/x1/question";
import { formatLower, roundJma } from "../../shared/numbers";

const P = "47893";
const FETCHED = Date.parse("2028-03-02T00:00:00Z"); // 期間の日より後に取った
const row = (date: string, min: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 8, max: min + 10, min, rain: 0, sun: 5, ...o });
const dateOf = (d: number) => `2026-12-${String(d).padStart(2, "0")}`;
/** 12/1 から、渡した数だけの日（null は行が無い日）。 */
const period = (mins: (number | null)[], o: (d: string) => Partial<WeatherRow> = () => ({})): AggDay[] =>
  mins.map((m, i) => ({ date: dateOf(i + 1), row: m == null ? null : row(dateOf(i + 1), m, o(dateOf(i + 1))), fixed: true, fetchedAt: FETCHED }));
/** 対象の日の前の日までの今冬の日々を、毎日同じ値で。 */
const flat = (target: string, v: number): AggDay[] => {
  const f = seasonLowFrame(target);
  return f.from >= f.to ? [] : daysBetween(f.from, addDays(f.to, -1)).map((d) => ({ date: d, row: row(d, v), fixed: true, fetchedAt: FETCHED }));
};
/** 12/1〜12/16 の最低（いちばん低いのは 12/9 の 1.2）。 */
const WINTER = [5, 4.1, 3, 6, 2.5, 3.3, 4, 2, 1.2, 3, 4, 5, 2.2, 3.1, 1.9, 2.4];
const cmp = (target: WeatherRow, days: AggDay[], place = P) => periodLowDiffClaim({ target: dayValueClaim(target, P, "min"), place, days, now: "2028-03-02T09:00" });
/** 今日（12/18）ここまでの観測の最低（予報 2.0 を下回った）。 */
const soFar = (v: number): WeatherRow => ({ ...row("2026-12-18", v), type: "forecast", observed: { upTo: 6, min: { n: 5 } } }) as unknown as WeatherRow;
const brief = (c: ReturnType<typeof cmp>) => [c.value.kind, c.conds.lowest?.shown?.d, c.answer?.dir];

describe("今冬の期間（seasonOf から）", () => {
  it("季節の初めの日から、対象の日の前の日まで（to は含まない）", () => {
    expect(seasonLowFrame("2026-12-18")).toEqual({ from: "2026-12-01", to: "2026-12-18" });
    expect(seasonLowFrame("2027-02-03")).toEqual({ from: "2026-12-01", to: "2027-02-03" });
    expect(seasonLowFrame("2027-03-01")).toEqual({ from: "2027-03-01", to: "2027-03-01" });
  });
  it("R5-T13 12/2 は 12/1 だけと比べる", () => {
    const c = cmp(row("2026-12-02", 1.8), flat("2026-12-02", 1.2));
    expect([c.key.side === "diff" && c.key.against, c.conds.lowest?.expected, c.value.kind]).toEqual([{ from: "2026-12-01", to: "2026-12-01" }, 1, "fixed"]);
  });
  it("R5-T14 1/1 は前の年の 12/1 から（31 日）", () => {
    const c = cmp(row("2027-01-01", 1.8), flat("2027-01-01", 1.2));
    expect([c.key.side === "diff" && c.key.against.from, c.conds.lowest?.expected]).toEqual(["2026-12-01", 31]);
  });
  it("R5-T15 2028/2/29 は 2027/12/1〜2028/2/28（90 日）", () => {
    const c = cmp(row("2028-02-29", 1.8), flat("2028-02-29", 1.2));
    expect([c.key.side === "diff" && c.key.against, c.conds.lowest?.expected, c.value.kind]).toEqual([{ from: "2027-12-01", to: "2028-02-28" }, 90, "fixed"]);
  });
});

describe("過ぎた日（昨日 12/17）：対象は確定", () => {
  const days = period(WINTER);
  it("鍵：相手は期間のいちばん低い値、against は 12/1〜12/16、定義に両側の定義と版と演算（R5-03）", () => {
    const c = cmp(row("2026-12-17", 1.8), days);
    expect(c.key).toMatchObject({ place: P, item: "min", side: "diff", span: { from: "2026-12-17", to: "2026-12-17" }, against: { from: "2026-12-01", to: "2026-12-16" }, partner: "periodLowest", def: "day.min@1~period.lowestMin@1:agg.extreme@2", rev: 2, rules: "day.target@3" });
    expect(c.conds.lowest).toMatchObject({ op: "agg.extreme@2", v: 1.2, t: "2026-12-09", same: 1, expected: 16, used: 16, unknownDays: 0, limited: 0, checked: "higher", shown: { target: 1.8, low: 1.2, d: 0.6 } });
    expect(c.conds.lowest?.request).toEqual({ meaning: "period.lowestMin", place: P, from: "2026-12-01", to: "2026-12-17", target: claimKeyText(dayValueClaim(row("2026-12-17", 1.8), P, "min").key) });
    expect(c.guarantee).toBe("observed");
  });
  it("R5-T05 対象の定義（1 日の観測と今日ここまで）が違えば鍵が違う", () => {
    expect(cmp(soFar(1.8), period([...WINTER, 3])).key.def).toBe("day.min.soFar@1~period.lowestMin@1:agg.extreme@2");
  });
  it("期間がそろっていれば確定の差：あと 0.6・並んだ・下回った", () => {
    expect(brief(cmp(row("2026-12-17", 1.8), days))).toEqual(["fixed", 0.6, ">"]);
    expect(brief(cmp(row("2026-12-17", 1.2), days))).toEqual(["fixed", 0, "="]);
    expect(brief(cmp(row("2026-12-17", 0.8), days))).toEqual(["fixed", -0.4, "<"]);
    expect(cmp(row("2026-12-17", 0.8), days).conds.lowest?.checked).toBe("lower");
  });
  it("R5-T09 負の気温：−3.1 と −2.9 は差 −0.2", () => {
    const c = cmp(row("2026-12-17", -3.1), period(WINTER.map((v) => roundJma(v - 4.1, 1))));
    expect([brief(c), c.conds.lowest?.v]).toEqual([["fixed", -0.2, "<"], -2.9]);
  });
  it("R5-T10 期間に欠けがあれば下限の差。確かめた日との関係は言える（欠けた日は確かめた日に入らない）", () => {
    const gap = period(WINTER.map((v, i) => (i === 3 ? null : v)));
    expect(cmp(row("2026-12-17", 1.8), gap).conds.lowest).toMatchObject({ unknownDays: 1, used: 15, checked: "higher" });
    expect(brief(cmp(row("2026-12-17", 1.8), gap))).toEqual(["lower", 0.6, ">"]);
    expect(brief(cmp(row("2026-12-17", 1.2), gap))).toEqual(["lower", 0, ">="]);
    expect(brief(cmp(row("2026-12-17", 0.8), gap))).toEqual(["lower", -0.4, "unknown"]);
    expect(cmp(row("2026-12-17", 0.8), gap).conds.lowest?.checked).toBe("lower");
  });
  it("R5-05 期間の候補に締めの前の速報の日があれば、確かめた日との関係は分からない（差は下限のまま）", () => {
    const early = period(WINTER, (d) => (d === "2026-12-09" ? { provider: "JMA-recent", quality: { min: "partial" } } : {}));
    const c = cmp(row("2026-12-17", 0.8), early);
    expect([c.value.kind, c.conds.lowest?.limited, c.conds.lowest?.checked]).toEqual(["lower", 1, "unknown"]);
  });
});

describe("今日（12/18）：今日ここまでの観測は上限", () => {
  const days = period([...WINTER, 3]); // 12/17 は 3.0
  it("期間が確定：差は上限。正の差は向きが分からない（このあと下がりうる）、0 は「<=」、負は「<」", () => {
    expect(dayValueClaim(soFar(1.8), P, "min").value.kind).toBe("upper");
    expect(brief(cmp(soFar(1.8), days))).toEqual(["upper", 0.6, "unknown"]);
    expect(brief(cmp(soFar(1.2), days))).toEqual(["upper", 0, "<="]);
    expect(brief(cmp(soFar(0.8), days))).toEqual(["upper", -0.4, "<"]);
    expect([cmp(soFar(1.2), days).conds.lowest?.checked, cmp(soFar(0.8), days).conds.lowest?.checked]).toEqual(["equal", "lower"]);
  });
  it("R5-T17 期間にも欠けがあれば、上限どうしで差は不明", () => {
    const c = cmp(soFar(1.8), period([...WINTER, null]));
    expect([c.value.kind, c.value.v, c.answer?.dir]).toEqual(["unknown", null, "unknown"]);
  });
  it("R5-T18 今日の最低が予報なら断る（予報の値とは比べない）", () => {
    const c = cmp({ ...row("2026-12-18", 2), type: "forecast" }, days);
    expect([c.value.kind, c.value.why, c.conds.refused?.code]).toEqual(["unknown", "refused", "guarantee"]);
  });
});

describe("断る・出さない", () => {
  const days = period(WINTER);
  it("R5-T01 日々が今冬の期間を 1 日ずつ持たない（日が足りない・多い・並びが違う）", () => {
    expect(cmp(row("2026-12-17", 1.8), days.slice(8)).conds.refused?.code).toBe("days");
    expect(cmp(row("2026-12-17", 1.8), period([...WINTER, 1.8])).conds.refused?.code).toBe("days");
    expect(cmp(row("2026-12-17", 1.8), [...days].reverse()).conds.refused?.code).toBe("days");
  });
  it("R5-T12 季節の初めの日は期間が空", () => {
    expect(cmp(row("2026-12-01", 1.8), []).conds.refused?.code).toBe("frame");
  });
  it("R5-T02 地点が違う", () => {
    expect(cmp(row("2026-12-17", 1.8), days, "44132").conds.refused?.code).toBe("target");
  });
  it("最低でない主張は断る", () => {
    expect(periodLowDiffClaim({ target: dayValueClaim(row("2026-12-17", 1.8), P, "max"), place: P, days }).conds.refused?.code).toBe("target");
  });
  it("R5-04 0.1℃ の刻みでない値は断る（丸めると差の保証が強まる：上限 1.80 と確定 1.26）", () => {
    expect(cmp(row("2026-12-17", 1.84), days).conds.refused?.code).toBe("grid");
    expect(cmp(soFar(1.8), period([...WINTER.map((v) => (v === 1.2 ? 1.26 : v)), 3])).conds.refused?.code).toBe("grid");
  });
  it("R5-T03・T04 答えの形：許した演算・観測・確定か上限・有限の値だけ受ける", () => {
    const f = aggregateOf("period.lowestMin", P, days, seasonLowFrame("2026-12-17")).result as { finding: Finding };
    const why = (o: Partial<Finding>) => lowestFindingWhy({ ...f.finding, ...o }, "agg.extreme@2", "2026-12-17");
    expect(why({})).toBeNull();
    expect(why({ op: "agg.extreme@99" })).toMatch(/演算/);
    expect(lowestFindingWhy({ ...f.finding, op: "agg.extreme@99" }, "agg.extreme@99", "2026-12-17")).toMatch(/演算/);
    expect(why({ estimated: ["v"] })).toMatch(/推定か下限/);
    expect(why({ lower: ["v"] })).toMatch(/推定か下限/);
    expect(why({ claim: { ...f.finding.claim, v: Number.NaN } })).toMatch(/数でない/);
    expect(why({ var: { ...f.finding.var, origin: "fc" } })).toMatch(/観測でない/);
    expect(why({ subject: { ...f.finding.subject, key: "max" } })).toMatch(/最低でない/);
    expect(why({ params: { lowest: 0 } })).toMatch(/いちばん低い値でない/);
    expect(why({ subject: { ...f.finding.subject, to: "2026-12-17" } })).toMatch(/より前でない/);
  });
  it("期間に使える日が無ければ short、行が 1 つも無ければ WPE の入口の断り、対象の日が無ければそのわけ", () => {
    expect(cmp(row("2026-12-17", 1.8), period(WINTER, () => ({ quality: { min: "insufficient" } }))).value.why).toBe("short");
    expect(cmp(row("2026-12-17", 1.8), period(WINTER.map(() => null))).conds.refused?.code).toBe("data-use");
    const none = cmp(row("2026-12-17", 1.8, { min: null as unknown as number }), days);
    expect([none.value.kind, none.answer?.dir]).toEqual(["unknown", "unknown"]);
  });
});

describe("R6-01 差の値は見せる差と同じ数（浮動小数の誤差を残さない）", () => {
  it("R6-T01 0.3 − 0.2 は 0.1（0.09999999999999998 にしない）。確定・下限・上限で値と見せる差が等しい", () => {
    const at = (mins: (number | null)[]) => period([...mins, ...WINTER.slice(mins.length)].map((v, i) => (i === 8 ? 0.2 : v)));
    const fixed = cmp(row("2026-12-17", 0.3), at([]));
    const lower = cmp(row("2026-12-17", 0.3), at([null]));
    const upper = cmp(soFar(0.3), period([...WINTER.map((v, i) => (i === 8 ? 0.2 : v)), 3]));
    expect([fixed.value, lower.value.kind, upper.value.kind]).toEqual([{ kind: "fixed", v: 0.1, unit: "℃" }, "lower", "upper"]);
    for (const c of [fixed, lower, upper]) expect(c.value.v).toBe(c.conds.lowest?.shown?.d);
  });
  it("R6-T02 負の気温どうし：−0.3 − (−0.2) は −0.1、−1.1 − (−1.2) は 0.1", () => {
    const neg = (t: number, low: number) => cmp(row("2026-12-17", t), period(WINTER.map((v, i) => (i === 8 ? low : 3))));
    expect([neg(-0.3, -0.2).value.v, neg(-1.1, -1.2).value.v, neg(-1.2, -1.2).value.v]).toEqual([-0.1, 0.1, 0]);
  });
});

describe("R6-02 入れ物の日と中の行の日", () => {
  it("R6-T03 12/9 の入れ物に 12/8 の行（−0.5）→ 断る", () => {
    const ds = period(WINTER);
    ds[8] = { ...ds[8]!, row: row("2026-12-08", -0.5) };
    expect(cmp(row("2026-12-17", 1.8), ds).conds.refused).toMatchObject({ code: "days", why: expect.stringMatching(/2026-12-09 の入れ物に 2026-12-08 の行/) });
  });
  it("R6-T04 同じ行を別の日にも渡す → 断る", () => {
    const ds = period(WINTER);
    ds[10] = { ...ds[10]!, row: ds[8]!.row };
    expect(cmp(row("2026-12-17", 1.8), ds).conds.refused?.code).toBe("days");
  });
  it("行の無い日は欠けとして受ける", () => {
    expect(cmp(row("2026-12-17", 1.8), period(WINTER.map((v, i) => (i === 2 ? null : v)))).conds.lowest?.unknownDays).toBe(1);
  });
});

describe("R5-03・R6 鍵：どれか 1 つの定義・版が変われば、鍵の文字が変わる", () => {
  it("対象の定義・対象の版・期間の意味の版・期間の演算・比べの版", () => {
    const k = cmp(row("2026-12-17", 1.8), period(WINTER)).key;
    const text = claimKeyText(k);
    expect(k.def).toBe("day.min@1~period.lowestMin@1:agg.extreme@2");
    const variants = ["day.min.soFar@1~period.lowestMin@1:agg.extreme@2", "day.min@2~period.lowestMin@1:agg.extreme@2", "day.min@1~period.lowestMin@2:agg.extreme@2", "day.min@1~period.lowestMin@1:agg.extreme@3"];
    for (const def of variants) expect(claimKeyText({ ...k, def })).not.toBe(text);
    expect(claimKeyText({ ...k, rev: 3 })).not.toBe(text);
  });
});

describe("X1 の見せる差は変わらない（shownSide に分けた前と後を同じ入力で比べる）", () => {
  // 分ける前の shownDiff（12/18 c591556 の前）
  const before = (later: { v: number; kind: "fixed" | "lower"; digits: 0 | 1 }, earlier: { v: number; kind: "fixed" | "lower"; digits: 0 | 1 }) => {
    const digits = Math.min(later.digits, earlier.digits) as 0 | 1;
    const side = (x: typeof later) => (x.kind === "lower" ? Number(formatLower(x.v, digits)) : roundJma(x.v, digits));
    return { d: roundJma(side(later) - side(earlier), digits), kind: diffKind(later.kind, earlier.kind), digits };
  };
  it("幅なし・下限、正・負・0、桁 0・1、丸めの境目の組み合わせで、差・程度・桁が全部同じ", () => {
    const vs = [-3.15, -1.05, -0.05, 0, 0.04, 0.05, 0.15, 1.25, 1.249, 19.25, 22.14, 22.15];
    let n = 0;
    for (const a of vs) for (const b of vs) for (const ka of ["fixed", "lower"] as const) for (const kb of ["fixed", "lower"] as const) for (const da of [0, 1] as const) for (const db of [0, 1] as const) {
      const L = { v: a, kind: ka, digits: da };
      const E = { v: b, kind: kb, digits: db };
      const x = (o: typeof L) => ({ knowing: { v: o.v, digits: o.digits, kind: o.kind, how: "observed" as const } }) as never;
      expect(shownDiff(x(L), x(E))).toEqual(before(L, E));
      n++;
    }
    expect(n).toBe(vs.length * vs.length * 16);
  });
});
