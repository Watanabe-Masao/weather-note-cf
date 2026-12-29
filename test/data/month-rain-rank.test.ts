// 「今月の雨」の札に添える 1 行（shared/claims/monthRainRankCard.ts → shared/words/monthRainRank.ts）。
// 期待の順位・年の数・文は手で書いた。どの年も 12 月は 2 日と 3 日が雨（雨の日 2 日）で、書いた年だけ別の日数。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { clockOf, dayOf, type PastDay, stationIdOf } from "../../shared/facts";
import { readSaid } from "../../shared/said";
import { monthRainRank } from "../../worker/src/cards/monthRainRank";

/** rainy：年ごとの 12 月の雨の日の数（2 日から続けて降る）。holes：値の無い日。 */
const seen = (today: string, rainy: Record<string, number>, holes: readonly string[] = []) => {
  const past: PastDay[] = [];
  for (let d = "1978-01-01"; d < today; d = addDays(d, 1)) {
    const n = rainy[d.slice(0, 4)] ?? 2;
    const wet = d.slice(5, 7) === "12" && +d.slice(8) >= 2 && +d.slice(8) < 2 + n;
    past.push({ date: d, max: 15, min: 7, rain: holes.includes(d) ? null : wet ? 1 : 0.5, sun: null, from: "table" });
  }
  const c = monthRainRank({ today: dayOf(today), station: stationIdOf("47893")!, now: clockOf(Date.parse(`${today}T09:00:00+09:00`)), recent: [], hours: [], nights: [], ten: [], ahead: [], past });
  return c && [readSaid(c.main), ...c.more.map(readSaid)];
};

describe("今月の雨の札に添える、雨の日の数の順位", () => {
  it("MRR1 いちばん多い・2 番目・3 番目までは言い、4 番目は言わない", () => {
    expect(seen("2026-12-28", { 2026: 10 })).toEqual(["12/1〜27の雨の日の数は、1978年からの49年でいちばん多い"]);
    expect(seen("2026-12-28", { 2026: 10, 1990: 11, 1991: 12 })).toEqual(["12/1〜27の雨の日の数は、1978年からの49年で3番目に多い"]);
    expect(seen("2026-12-28", { 2026: 10, 1990: 11, 1991: 12, 1992: 13 })).toBeNull();
  });
  it("MRR2 少ない側と、同じ日数の年", () => {
    expect(seen("2026-12-28", { 2026: 0, 2001: 0 })).toEqual(["12/1〜27の雨の日の数は、1978年からの49年でいちばん少ない（同じ日数の年がほかに1年）"]);
  });
  it("MRR3 値の無い日のある年は比べず、年の数から外して別の行で言う。今月に値の無い日があれば言わない", () => {
    expect(seen("2026-12-28", { 2026: 10 }, ["1995-12-05", "1996-12-05"])).toEqual(["12/1〜27の雨の日の数は、1978年からの47年でいちばん多い", "値の無い日がある2年は比べていない"]);
    expect(seen("2026-12-28", { 2026: 10 }, ["2026-12-20"])).toBeNull();
  });
  it("MRR4 10 日目から言う。1 日は、昨日が前の月なので言わない", () => {
    expect(seen("2026-12-10", { 2026: 8 })).toBeNull();
    expect(seen("2026-12-11", { 2026: 8 })).toEqual(["12/1〜10の雨の日の数は、1978年からの49年でいちばん多い"]);
    expect(seen("2027-01-01", { 2026: 20 })).toBeNull();
  });
});
