// 重さの層：最低（今冬の記録との差）と、雨が無い日の続きの札に出す線。2026-12-24 に言葉の層から移した（移すだけ）。
// 移す前の条件（選ばれた言葉の名前と、文に差し込んだ数を読む式）をここに書き、正本の主張を作って、札に出す・出さないが同じになることを見る。
import { describe, expect, it } from "vitest";
import { dayValueClaim } from "../../shared/claims/day";
import { minLowOf } from "../../shared/claims/minLow";
import { periodLowDiffClaim } from "../../shared/claims/periodLow";
import { rainDryOf } from "../../shared/claims/rainDry";
import type { WeatherRow } from "../../shared/types";
import { minLowWeightOf } from "../../shared/weight/minLow";
import { rainDryWeightOf } from "../../shared/weight/rainDry";
import { MIN_LOW, MIN_LOW_BY_ID, type MinLowInput } from "../../shared/words/minLow";
import { RAIN_DRY_BY_ID, RAIN_DRY_STREAK } from "../../shared/words/rainDry";
import { sayOneOf, type WordResult } from "../../shared/words/rule";
import type { AggDay } from "../../shared/wpe/publicPeriod";

const P = "47893";
const TODAY = "2026-12-18";
const FETCHED = Date.parse("2027-08-01T00:00:00Z");
const row = (date: string, o: Partial<WeatherRow>): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 8, max: 20, min: 5, rain: 0, sun: 5, ...o });
const dec = (d: number) => `2026-12-${String(d).padStart(2, "0")}`;
const agg = (date: string, o: Partial<WeatherRow> | null, fixed = true): AggDay => ({ date, row: o && row(date, o), fixed, fetchedAt: FETCHED });

describe("最低：あと 2℃ 以内・並んだ・下回った日だけ札に", () => {
  const before = (r: WordResult): boolean => {
    if (r.kind !== "accepted") return false;
    if (r.wordId.endsWith(".toRecord.atLeast")) return false;
    if (r.wordId.endsWith(".toRecord")) return Number(r.bindings.x) <= 2;
    return true;
  };
  /** 記録は 12/5 の 1.0。gap は 12/9 を欠けに、prov は 12/9 を速報の日に。 */
  const winter = (to: number, how: "full" | "gap" | "prov"): AggDay[] =>
    Array.from({ length: to }, (_, k) => k + 1).map((d) => (d === 9 && how === "gap" ? agg(dec(d), null) : agg(dec(d), { min: d === 5 ? 1 : 6 }, !(d === 9 && how === "prov"))));
  const claim = (target: WeatherRow, days: AggDay[]): MinLowInput => minLowOf(periodLowDiffClaim({ target: dayValueClaim(target, P, "min"), place: P, days, now: "2027-08-01T09:00" }));
  const make = {
    今日ここまで: (min: number, how: "full" | "gap" | "prov") => claim({ ...row(TODAY, { min }), type: "forecast", observed: { upTo: 6, min: { n: 5 } } } as unknown as WeatherRow, winter(17, how)),
    昨日: (min: number, how: "full" | "gap" | "prov") => claim(row(dec(17), { min }), winter(16, how)),
  };
  it("記録との差 −3.0〜＋5.0℃ を 0.1℃ ずつ、欠け・速報の日の有無も変えて、前と同じ", () => {
    const words = new Set<string>();
    const cards = { true: 0, false: 0 };
    for (const [day, mk] of Object.entries(make))
      for (const how of ["full", "gap", "prov"] as const)
        for (let k = -30; k <= 50; k++) {
          const i = mk((10 + k) / 10, how);
          const r = sayOneOf(MIN_LOW.map((x) => x.id), MIN_LOW_BY_ID, i, { baseDate: TODAY });
          const now = r.kind === "accepted" && minLowWeightOf(i).card;
          expect([day, how, k, now]).toEqual([day, how, k, before(r)]);
          if (r.kind === "accepted") words.add(r.wordId);
          cards[`${now}`]++;
        }
    // 言葉が 8 つとも出る組で比べた（1 つでも出なければ、その言葉は比べていない）
    expect([...words].sort()).toEqual(MIN_LOW.map((x) => x.id).sort());
    expect(cards.true).toBeGreaterThan(0);
    expect(cards.false).toBeGreaterThan(0);
  });
  it("線の両側：2.0 は出し、2.1 は出さない", () => {
    expect([3, 3.1].map((min) => minLowWeightOf(make.昨日(min, "full")).card)).toEqual([true, false]);
  });
});

describe("雨：続きが 3 日からだけ札に", () => {
  const before = (r: WordResult): boolean => r.kind === "accepted" && typeof r.bindings.n === "number" && r.bindings.n >= 3;
  it("6 日の、降った・降らない・欠けの全部の並び（729 通り）で、前と同じ", () => {
    const words = new Set<string>();
    for (let c = 0; c < 3 ** 6; c++) {
      const days = Array.from({ length: 6 }, (_, k) => agg(dec(12 + k), [{ rain: 0 }, { rain: 3 }, null][Math.floor(c / 3 ** k) % 3]!));
      const i = rainDryOf(P, TODAY, days);
      if (!i) continue;
      const r = sayOneOf(RAIN_DRY_STREAK, RAIN_DRY_BY_ID, i, { baseDate: TODAY });
      expect([c, r.kind === "accepted" && rainDryWeightOf(i).card]).toEqual([c, before(r)]);
      if (r.kind === "accepted") words.add(`${r.wordId}:${rainDryWeightOf(i).card}`);
    }
    expect([...words].sort()).toEqual(RAIN_DRY_STREAK.flatMap((id) => [`${id}:false`, `${id}:true`]).sort());
  });
});
