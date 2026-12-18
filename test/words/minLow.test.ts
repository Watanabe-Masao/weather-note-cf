// 言葉：今冬のいちばん低い最低気温との比べ（言葉の成立条件の共通仕様 第 3 版 10.4）。
// 主張は正本（dayValueClaim・aggregateOf("period.lowestMin")・periodLowDiffClaim）から作る。反証の試験 WT-09・17・18・20・22。
import { describe, expect, it } from "vitest";
import { dayValueClaim } from "../../shared/claims/day";
import { periodLowDiffClaim, seasonLowFrame } from "../../shared/claims/periodLow";
import type { Claim } from "../../shared/claims/types";
import type { WeatherRow } from "../../shared/types";
import { fallbackErrors } from "../../shared/words/fallback";
import { MIN_LOW, MIN_LOW_BY_ID, type MinLowInput } from "../../shared/words/minLow";
import { type FormKey, type WordContext, type WordRule, sayOneOf } from "../../shared/words/rule";
import { type AggDay, aggregateOf } from "../../shared/wpe/publicPeriod";

const P = "47893";
const TODAY = "2026-12-18";
const BASE: WordContext = { baseDate: TODAY };
const FETCHED = Date.parse("2026-12-18T00:00:00Z");
const row = (date: string, min: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 8, max: min + 10, min, rain: 0, sun: 5, ...o });
const dateOf = (d: number) => `2026-12-${String(d).padStart(2, "0")}`;
const period = (mins: (number | null)[], o: (d: string) => Partial<WeatherRow> = () => ({})): AggDay[] =>
  mins.map((m, i) => ({ date: dateOf(i + 1), row: m == null ? null : row(dateOf(i + 1), m, o(dateOf(i + 1))), fixed: true, fetchedAt: FETCHED }));
/** 12/1〜12/16 の最低（いちばん低いのは 12/9 の 1.2）。 */
const WINTER = [5, 4.1, 3, 6, 2.5, 3.3, 4, 2, 1.2, 3, 4, 5, 2.2, 3.1, 1.9, 2.4];
const GAP = WINTER.map((v, i) => (i === 3 ? null : v));
const mk = (target: WeatherRow, days: AggDay[]): MinLowInput => {
  const frame = seasonLowFrame(target.date);
  return { claim: periodLowDiffClaim({ target: dayValueClaim(target, P, "min"), place: P, frame, lowest: aggregateOf("period.lowestMin", P, days, frame) }) };
};
/** 今日ここまでの観測の最低。期間は 12/1〜12/17（12/17 は 3.0）。 */
const soFar = (v: number, mins: (number | null)[] = [...WINTER, 3]) => mk({ ...row(TODAY, v), type: "forecast", observed: { upTo: 6, min: { n: 5 } } } as unknown as WeatherRow, period(mins));
const yday = (v: number, mins: (number | null)[] = WINTER, o: Partial<WeatherRow> = {}) => mk(row("2026-12-17", v, o), period(mins));

const ALL = MIN_LOW.map((r) => r.id);
type Case = { name: string; in: () => MinLowInput; ctx?: WordContext; want: string | null; text?: string; not?: string };
const POS: Record<string, { in: () => MinLowInput; text: string }> = {
  "temp.min.today.toRecord": { in: () => soFar(1.8), text: "今日ここまでの最低気温は、今冬（12/1 から 17 日間）のいちばん低い最低気温まで、あと 0.6℃" },
  "temp.min.yesterday.toRecord": { in: () => yday(1.8), text: "昨日の最低気温は、今冬のいちばん低い最低気温まであと 0.6℃ でした" },
  "temp.min.yesterday.tie": { in: () => yday(1.2), text: "昨日の最低気温は、今冬のいちばん低い最低気温に並びました" },
  "temp.min.yesterday.record": { in: () => yday(0.8), text: "昨日の最低気温は、今冬でいちばん低くなりました" },
  "temp.min.yesterday.toRecord.atLeast": { in: () => yday(1.8, GAP), text: "昨日の最低気温は、今冬のいちばん低い最低気温まで少なくとも 0.6℃ ありました" },
  "temp.min.yesterday.lowestOfChecked": { in: () => yday(0.8, GAP), text: "昨日の最低気温は、今冬の確かめられた日の中でいちばん低い値でした" },
};
const tamper = (i: MinLowInput, f: (c: Claim) => Claim): MinLowInput => ({ claim: f(i.claim) });
const key = (i: MinLowInput, k: Record<string, unknown>) => tamper(i, (c) => ({ ...c, key: { ...c.key, ...k } as Claim["key"] }));
const CASES: Case[] = Object.entries(POS).flatMap(([id, p]): Case[] => [
  { name: `${id}：成り立つ`, in: p.in, want: id, text: p.text },
  { name: `${id}：基準日が 1 日ずれる（W2-01）`, in: p.in, ctx: { baseDate: "2026-12-19" }, want: null, not: id },
  { name: `${id}：相手が期間のいちばん低い値でない`, in: () => key(p.in(), { partner: "near" }), want: null, not: id },
  { name: `${id}：期間の初めが季節の初めでない（WT-22・K17）`, in: () => key(p.in(), { against: { from: "2026-12-02", to: (p.in().claim.key as { against: { to: string } }).against.to } }), want: null, not: id },
  { name: `${id}：期間の終わりが対象の日の前の日でない`, in: () => key(p.in(), { against: { from: "2026-12-01", to: "2026-12-10" } }), want: null, not: id },
  { name: `${id}：予報の保証（WT-20）`, in: () => tamper(p.in(), (c) => ({ ...c, guarantee: "forecast" })), want: null, not: id },
  { name: `${id}：今日ここまでの印が合わない`, in: () => tamper(p.in(), (c) => ({ ...c, marks: c.marks.soFar ? {} : { soFar: true } })), want: null, not: id },
  { name: `${id}：見せる差が無い`, in: () => tamper(p.in(), (c) => ({ ...c, conds: { ...c.conds, lowest: { ...c.conds.lowest!, shown: undefined } } })), want: null, not: id },
  ...Object.keys(POS).filter((o) => o !== id).map((o): Case => ({ name: `${id}：ほかの言葉の入力（${o}）`, in: POS[o]!.in, want: null, not: id })),
]);
CASES.push(
  { name: "今日ここまでで並んだ（差 0）→ 出さない（W2-08、渡辺さんの確認まで）", in: () => soFar(1.2), want: null },
  { name: "今日ここまでで下回った（差 < 0）→ 出さない（W2-08）", in: () => soFar(0.8), want: null },
  { name: "今日ここまで・期間に欠け（上限どうし、不明）→ 出さない", in: () => soFar(1.8, [...GAP, 3]), want: null },
  { name: "今日の最低が予報 → 出さない（W2-04・WT-20）", in: () => mk({ ...row(TODAY, 2), type: "forecast" }, period([...WINTER, 3])), want: null },
  { name: "昨日が締めの前の速報（上限）→ 出さない（昨日の言葉は確定の対象だけ）", in: () => yday(1.8, WINTER, { provider: "JMA-recent", quality: { min: "partial" } }), want: null },
  { name: "期間に欠け・差 0 → 出さない（仕様 10.4）", in: () => yday(1.2, GAP), want: null },
  { name: "WT-09 期間に欠け・差が負は「いちばん低くなりました」と言わない（WT-17）", in: () => yday(0.8, GAP), want: "temp.min.yesterday.lowestOfChecked" },
  { name: "見せる差は両側を丸めてから：1.84 と 1.2 → 0.6", in: () => yday(1.84), want: "temp.min.yesterday.toRecord", text: "昨日の最低気温は、今冬のいちばん低い最低気温まであと 0.6℃ でした" },
  { name: "1.25 と 1.2 は 1.3 − 1.2 = 0.1（丸める前の 0.05 を丸めた 0.1 と同じだが、四捨五入は両側で）", in: () => yday(1.25), want: "temp.min.yesterday.toRecord", text: "昨日の最低気温は、今冬のいちばん低い最低気温まであと 0.1℃ でした" },
  { name: "1.24 と 1.2 は見せる差 0 → 並んだ", in: () => yday(1.24), want: "temp.min.yesterday.tie" },
);

const outcome = (rules: ReadonlyMap<string, WordRule<MinLowInput>>, c: Case) => sayOneOf(c.not != null ? [c.not] : ALL, rules, c.in(), c.ctx ?? BASE);
const ok = (rules: ReadonlyMap<string, WordRule<MinLowInput>>, c: Case) => {
  const r = outcome(rules, c);
  const id = r.kind === "accepted" ? r.wordId : null;
  if (c.not != null) return id !== c.not;
  return id === c.want && (c.text == null || (r.kind === "accepted" && r.text === c.text));
};

describe("今冬のいちばん低い最低気温との比べの言葉（10.4）", () => {
  for (const c of CASES)
    it(c.name, () => {
      const r = outcome(MIN_LOW_BY_ID, c);
      const id = r.kind === "accepted" ? r.wordId : null;
      if (c.not != null) expect(id).not.toBe(c.not);
      else expect(id).toBe(c.want);
      if (c.text && r.kind === "accepted") expect(r.text).toBe(c.text);
    });
  it("台帳の縮退：無い ID も循環も無い", () => {
    expect(fallbackErrors(MIN_LOW)).toEqual([]);
  });
});

describe("WT-18：条件を 1 つずつ外すと、どれかの例が落ちる", () => {
  for (const r of MIN_LOW)
    for (const c of [...r.conditions.map((x) => x.id), "form"])
      it(`${r.id} の ${c}`, () => {
        const broken: WordRule<MinLowInput> =
          c === "form" ? { ...r, formOf: () => Object.keys(r.forms)[0] as FormKey } : { ...r, conditions: r.conditions.map((x) => (x.id === c ? { ...x, evaluate: () => "satisfied" as const } : x)) };
        const rules = new Map(MIN_LOW_BY_ID);
        rules.set(r.id, broken);
        expect(CASES.every((k) => ok(MIN_LOW_BY_ID, k))).toBe(true);
        expect(CASES.some((k) => !ok(rules, k))).toBe(true);
      });
});
