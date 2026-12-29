// 1978 年からの順位の札（shared/claims/sinceRankCard.ts → shared/weight/sinceRank.ts → shared/words/sinceRank.ts）。
// 期待の順位・年の数・点・文は手で書いた。ふだんの日は最高 20℃・最低 10℃・雨 0 mm で、書いた日だけ別の値。昨日は 6/15、比べる月日は 6/8〜6/22。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { clockOf, dayOf, type PastDay, stationIdOf } from "../../shared/facts";
import { readPlotted } from "../../shared/plotted";
import { readSaid } from "../../shared/said";
import type { SaidCard } from "../../worker/src/cards/card";
import { sinceMax } from "../../worker/src/cards/sinceMax";
import { sinceMin } from "../../worker/src/cards/sinceMin";
import { sinceRain } from "../../worker/src/cards/sinceRain";

type Over = Record<string, Partial<PastDay>>;
const past = (over: Over): PastDay[] => {
  const out: PastDay[] = [];
  for (let d = "1978-01-01"; d <= "2026-06-15"; d = addDays(d, 1)) out.push({ date: d, max: 20, min: 10, rain: 0, sun: null, from: "table", ...over[d] });
  return out;
};
const facts = (over: Over) => ({ today: dayOf("2026-06-16"), station: stationIdOf("47893")!, now: clockOf(Date.parse("2026-06-16T09:00:00+09:00")), recent: [], hours: [], nights: [], ten: [], ahead: [], past: past(over) });
const main = (c: SaidCard | null) => c && readSaid(c.main) + c.more.map(readSaid).join("");
const basis = (c: SaidCard | null) => c?.basis.map(readSaid);
const points = (c: SaidCard | null) => readPlotted(c!.figure!).points.map((p) => `${p.date} ${p.v}`);

describe("1978 年からの順位の札", () => {
  it("SR1 いちばん高い：文・根拠・点（年ごとの 48 と、今年の昨日の前までの 1 つと、最後に昨日）", () => {
    const c = sinceMax(facts({ "2026-06-15": { max: 33 }, "1990-06-08": { max: 32.9 }, "1991-06-07": { max: 40 } }));
    expect(main(c)).toBe("昨日の33.0℃は、6/8〜6/22では1978年からいちばん高い");
    expect(basis(c)).toEqual(["点＝年ごとの、6/8〜6/22でいちばん高い最高気温（今年は昨日の前まで）"]);
    const p = points(c);
    expect(p).toHaveLength(50);
    expect(p.at(-1)).toBe("2026-06-15 33");
    expect(p.at(-2)).toBe("2026-06-08 20");
    expect(p.filter((x) => x.endsWith(" 32.9")), "比べる月日の端の日は入る").toHaveLength(1);
    expect(p.some((x) => x.endsWith(" 40")), "1 日外の日は入らない").toBe(false);
  });
  it("SR2 3 番目までは出し、4 番目は出さない。上の日が同じ年に 2 日なら、年の数は 1", () => {
    const two = { "2026-06-15": { max: 30 }, "1990-06-10": { max: 31 }, "1990-06-11": { max: 32 } };
    const c = sinceMax(facts(two));
    expect(main(c)).toBe("昨日の30.0℃は、6/8〜6/22では1978年から3番目に高い");
    expect(basis(c)![1]).toBe("もっと高い日があった年は1年");
    expect(sinceMax(facts({ ...two, "2001-06-22": { max: 30.1 } }))).toBeNull();
  });
  it("SR3 今年の前の日が上にあるときも、年の数と点に入る", () => {
    const c = sinceMax(facts({ "2026-06-15": { max: 30 }, "2026-06-12": { max: 31 } }));
    expect(main(c)).toBe("昨日の30.0℃は、6/8〜6/22では1978年から2番目に高い");
    expect(basis(c)![1]).toBe("もっと高い日があった年は1年");
    expect(points(c).at(-2)).toBe("2026-06-12 31");
  });
  it("SR4 低い側と、同じ値の日があるとき", () => {
    const c = sinceMin(facts({ "2026-06-15": { min: 5 }, "1985-06-20": { min: 5 } }));
    expect(main(c)).toBe("昨日の5.0℃は、6/8〜6/22では1978年からいちばん低い値に並んだ");
    expect(basis(c)![0]).toContain("いちばん低い最低気温");
  });
  it("SR5 雨は雨の日（1 mm 以上）の中の多い側だけ。雨の日の無い年は点にせず、数で言う", () => {
    const rainy: Over = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`${1980 + i}-06-10`, { rain: 5 + i }]));
    const c = sinceRain(facts({ ...rainy, "2026-06-15": { rain: 85 }, "2026-06-14": { rain: 0.5 } }));
    expect(main(c)).toBe("昨日の雨85.0mmは、6/8〜6/22では1978年からいちばん多い");
    // 1978〜2025 年の 48 年のうち、雨の日があったのは 40 年。今年の 6/14 は雨の日でないので点にしない
    expect(basis(c)).toEqual(["点＝年ごとの、6/8〜6/22でいちばん多い一日の雨（今年は昨日の前まで）。雨の日の無い年が8年"]);
    expect(points(c)).toHaveLength(41);
    expect(sinceRain(facts({ ...rainy, "2026-06-15": { rain: 1 } })), "いちばん少ない側は言わない").toBeNull();
    expect(sinceRain(facts({ ...rainy })), "雨の無い日は出さない").toBeNull();
  });
  it("SR6 値の無い日と、昨日の速報は、根拠の行に書く。昨日の値が無い日は出さない", () => {
    const hot: Over = { "2026-06-15": { max: 33 } };
    const gap: Over = { "1999-06-10": { max: null }, "1999-06-11": { max: null } };
    const missing = "値の無い日が2日あり、順位はその分下がるかもしれない";
    expect(basis(sinceMax(facts({ ...hot, ...gap })))!.at(-1)).toBe(missing);
    expect(basis(sinceMax(facts({ "2026-06-15": { max: 33, from: "quick" } })))!.at(-1)).toBe("昨日の値は速報値");
    expect(basis(sinceMax(facts({ ...gap, "2026-06-15": { max: 33, from: "quick" } })))!.at(-1)).toBe(`${missing}・昨日の値は速報値`);
    expect(sinceMax(facts({ "2026-06-15": { max: null } }))).toBeNull();
  });
});
