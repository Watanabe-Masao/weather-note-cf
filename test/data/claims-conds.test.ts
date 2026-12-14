// 答えの条件を計算の正本から（12/14 意味の鍵の独立審査 計画 B2、MK-02・MK-08）。鍵（選んだ集まり、何を問うか）と、
// 答えの条件（実際に使った組・数えた組・確定前の日）を分けて持つ。同じ問いでも欠けた日が違えば使った組が違い、答えも違う。
// 入力は月の実例（test/support/stage2Examples.ts）：2025/11 は 1・8・15・22・29 日に 12.5mm、前年同曜日（2024/11/2〜12/1）は
// 1・6・11・16・21・26 番目の日に 8.0mm。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { claimKeyText, monthRainClaims, setOf } from "../../shared/claims/period";
import { planOf } from "../../shared/claims/plan";
import type { Claim } from "../../shared/claims/types";
import { sameWeekdayBack } from "../../shared/prevYear";
import type { WeatherRow } from "../../shared/types";
import { claimDiffText } from "../../src/claimPeriodWords";
import { pairsOf, statsOf } from "../../src/ui/MonthReview";
import { FIXED, storeWith, VARIABLE } from "../support/store";
import { MONTH_DAYS, monthRows, STATION } from "../support/stage2Examples";

type Spec = typeof FIXED | typeof VARIABLE;
/** 月の 3 つの主張を、画面と同じ道（statsOf・pairsOf・planOf）で作る。 */
function claims(rows: Record<string, WeatherRow>, sel: string[] = MONTH_DAYS, o: { spec?: Spec; parts?: Set<"morning">; hoursComing?: boolean } = {}) {
  const store = storeWith(o.spec ?? FIXED, rows, {}, { hoursComing: o.hoursComing });
  const selB = sel.map(sameWeekdayBack);
  const plan = planOf({ partner: "sameWeekday", a: sel, b: selB, bands: o.parts ?? null });
  const pr = pairsOf(store, STATION, plan.a, plan.b, o.parts ?? null);
  return monthRainClaims({ place: STATION, grain: "month", plan, a: statsOf(store, STATION, sel, o.parts ?? null), b: statsOf(store, STATION, selB, o.parts ?? null), pair: pr.rain, short: pr.short?.rain });
}
const diffOf = (cs: Claim[]) => cs.find((c) => c.key.side === "diff")!;
const valueA = (cs: Claim[]) => cs.find((c) => c.role?.side === "a")!;
const used = (c: Claim) => JSON.stringify(c.conds.used);
const withoutRain = (days: string[]) => {
  const rows = monthRows(null);
  for (const d of days) rows[d] = { ...rows[d]!, rain: null as never };
  return rows;
};

describe("同じ問いで、使った組が違う（MK-02・T11）", () => {
  const head = diffOf(claims(monthRows("2025-11-01")));
  const tail = diffOf(claims(monthRows("2025-11-30")));
  it("鍵は同じ（同じ選び方）", () => expect(claimKeyText(head.key)).toBe(claimKeyText(tail.key)));
  it("組の数は同じ 29 でも、使った組は別（先頭が欠けた月と、末尾が欠けた月）", () => {
    expect([head.conds.pairs, tail.conds.pairs]).toEqual([29, 29]);
    expect(used(head)).toBe(JSON.stringify({ from: "2025-11-02", to: "2025-11-30" }));
    expect(used(tail)).toBe(JSON.stringify({ from: "2025-11-01", to: "2025-11-29" }));
  });
  it("答えも別：先頭が欠けると 50.0−40.0＝+10.0、末尾が欠けると 62.5−48.0＝+14.5", () => expect([claimDiffText(head, 1), claimDiffText(tail, 1)]).toEqual(["+10.0（29日で）", "+14.5（29日で）"]));
});

describe("違う問いで、使った組が同じ（T12）", () => {
  const gap = diffOf(claims(monthRows("2025-11-01")));
  const picked = diffOf(claims(monthRows(null), MONTH_DAYS.slice(1)));
  it("欠けた日を選びから外すと鍵は別（選んだ集まりが違う）", () => expect(claimKeyText(gap.key)).not.toBe(claimKeyText(picked.key)));
  it("使った組は同じ 11/2〜30。予定の組は 30 と 29 で別", () => {
    expect([used(gap), used(picked)]).toEqual([JSON.stringify({ from: "2025-11-02", to: "2025-11-30" }), JSON.stringify({ from: "2025-11-02", to: "2025-11-30" })]);
    expect([gap.conds.expectedPairs, picked.conds.expectedPairs]).toEqual([30, 29]);
  });
});

describe("組が足りないとき、数えた組を残す（MK-08）", () => {
  // 今年の側の 4 日に雨の値が無い：30 組のうち 26 組。10%（3 組）を超えて欠けるので差は出さない。
  const d = diffOf(claims(withoutRain(["2025-11-02", "2025-11-03", "2025-11-04", "2025-11-05"])));
  it("値は不明（組が足りない）、文字は「—」", () => expect([d.value.why, claimDiffText(d, 1)]).toEqual(["short", "—"]));
  it("条件に、数えた組 26 と予定の組 30 が残る（前は空だった）", () => expect([d.conds.pairs, d.conds.expectedPairs]).toEqual([26, 30]));
});

describe("時間帯で絞って、時間の記録がまだ届かない間は、値も差も読み込み中（MK-08）", () => {
  const cs = claims(monthRows(null), MONTH_DAYS, { parts: new Set(["morning"]), hoursComing: true });
  it("単独の値と差のわけが同じ（前は差だけ「組が足りない」）", () => expect([valueA(cs).value.why, diffOf(cs).value.why]).toEqual(["loading", "loading"]));
});

describe("確定前の日を印に残す（C14・T27）", () => {
  const fixed = claims(monthRows(null));
  const prov = claims(monthRows(null), MONTH_DAYS, { spec: VARIABLE });
  it("鍵は同じ（同じ問い）", () => expect(claimKeyText(diffOf(prov).key)).toBe(claimKeyText(diffOf(fixed).key)));
  it("確定前の日を使った値と差に、確定前の印。確定した日だけなら印は無い", () => {
    expect([valueA(prov).marks, diffOf(prov).marks]).toEqual([{ provisional: true }, { provisional: true }]);
    expect([valueA(fixed).marks, diffOf(fixed).marks]).toEqual([{}, {}]);
  });
  it("差の条件に、使った組の確定前の日（両側 60 日）", () => {
    expect(diffOf(prov).conds.provisional?.length).toBe(60);
    expect(diffOf(fixed).conds.provisional).toBeUndefined();
  });
  it("使った組は選んだ集まりと同じ形で持つ（全部使えば期間だけ）", () => expect(used(diffOf(fixed))).toBe(JSON.stringify(setOf(MONTH_DAYS))));
});
