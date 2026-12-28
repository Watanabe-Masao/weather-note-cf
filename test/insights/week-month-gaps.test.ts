// 保守 12/20 の意味のずれ（⚠3・⚠4）。答えは手で書いた。
// ⚠3 比較の「前後7日」（shared/insights/pair.ts week.trend）：資料不足（「]」、DS-10）と 0 時の締めの前の速報（S2）の日は数えない
//    （この先 3 日の答え shared/claims/ahead.ts と同じ）。前は値があれば高い・低いに数えていた。
// ⚠4 前後1か月（shared/insights/month.ts）：差の列は暦で隣り合う 2 日だけ（12/12 D-05）、流れの直線は日付からの日数で引く。
//    前は欠けた日を詰めた並びで、2 日分の差を「1日前からの下がり幅」の順位に入れ、流れの時間も詰まっていた。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { dayInsights } from "../../shared/insightText";
import { type DayInput, pairInsights, type PairInput } from "../../shared/insights";
import { observedRows } from "../../shared/facts";
import { fitLine, fitLineAt, trendOf } from "../../shared/insights/month";
import type { WeatherRow } from "../../shared/types";

const R = (date: string, max: number, o: Partial<WeatherRow> = {}) => ({ date, n: +date.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, max, min: max - 8, ...o }) as unknown as WeatherRow;

describe("⚠3 前後7日の向き：資料不足と締めの前の速報の日は数えない", () => {
  const T = "2026-11-10";
  const C = "2025-11-10";
  // 7 日とも比較日の週が 2℃ 高い。
  const tw = (k: number, o: Partial<WeatherRow> = {}) => R(addDays(T, k - 3), 15, o);
  const cw = (k: number) => R(addDays(C, k - 3), 17);
  const input = (twOf: (k: number) => WeatherRow): PairInput => ({ target: T, compare: C, targetName: "今日", compareLabel: "’25/11/10（月）", targetWeek: [0, 1, 2, 3, 4, 5, 6].map(twOf), compareWeek: [0, 1, 2, 3, 4, 5, 6].map(cw), targetSky: null, compareSky: null });
  const week = (x: PairInput) => pairInsights(x).find((i) => i.kind === "week.trend")!;
  it("欠けの無い 7 日：7 日とも数える", () => {
    expect(week(input((k) => tw(k))).text).toBe("最高は7日とも比較日の週が高い。差は平均 2.0℃。");
  });
  it("1 日が資料不足（値は 30℃ で、数えれば低い側）：その日が抜けて「値のある6日」", () => {
    const w = week(input((k) => (k === 1 ? tw(k, { max: 30, quality: { max: "insufficient" } }) : tw(k))));
    expect(w.text).toBe("最高は値のある6日とも比較日の週が高い。差は平均 2.0℃。");
    expect(w.facts.n).toBe(6);
  });
  it("1 日が 0 時の締めの前の速報（下限）：同じく抜けて「値のある6日」", () => {
    const w = week(input((k) => (k === 5 ? tw(k, { max: 30, provider: "JMA-recent", quality: { max: "partial" } }) : tw(k))));
    expect(w.text).toBe("最高は値のある6日とも比較日の週が高い。差は平均 2.0℃。");
  });
  it("比較日の側の資料不足も抜ける。気象庁の表の「)」（JMA-recent でない partial）は抜けない", () => {
    const x = input((k) => tw(k));
    x.compareWeek[0] = R(addDays(C, -3), 10, { quality: { max: "insufficient" } });
    expect(week(x).facts.n).toBe(6);
    expect(week(input((k) => (k === 5 ? tw(k, { quality: { max: "partial" } }) : tw(k)))).facts.n).toBe(7);
  });
});

describe("⚠4 前後1か月：差の列は暦で隣り合う 2 日、流れは日付で", () => {
  const D = "2026-11-29";
  // 前の 30 日はずっと 20℃。ただし 11/14 を欠かし、11/13 が 20℃・11/15 が 10℃（詰めた並びなら −10℃ の「1日前からの下がり幅」になる）。
  const before = Array.from({ length: 30 }, (_, i) => addDays(D, i - 30))
    .filter((d) => d !== "2026-11-14")
    .map((d) => R(d, d === "2026-11-15" ? 10 : 20));
  const x = (max: number): DayInput => ({ date: D, today: addDays(D, 40), row: R(D, max), prev: before.at(-1)!, next: null, prevWeek: null, nextWeek: null, before, after: [], rest: null, x1: null });
  const step = (max: number) => dayInsights(x(max)).find((i) => i.kind === "day.monthStep");
  it("前の日から −6℃：欠けをまたいだ −10℃ は順位に入らず「いちばん大きい」", () => {
    expect(step(14)?.text).toBe("1日前からの下がり幅（6.0℃）は、この1か月でいちばん大きい。");
  });
  it("欠けの無い 30 日なら −10℃ の日が数えられて 2 番目（欠けの無い日は前と同じ答え）", () => {
    const full = Array.from({ length: 30 }, (_, i) => addDays(D, i - 30)).map((d) => R(d, d === "2026-11-14" ? 20 : d === "2026-11-15" ? 10 : 20));
    expect(dayInsights({ ...x(14), before: full }).find((i) => i.kind === "day.monthStep")?.text).toBe("1日前からの下がり幅（6.0℃）は、この1か月で2番目に大きい。");
  });

  // 流れ：1 日 0.5℃ ずつ上がる 30 日のうち、真ん中の 5 日を欠かす。日付で引けば傾きは 0.5℃/日（1 週間に 3.5℃）のまま。
  const lineDays = Array.from({ length: 30 }, (_, i) => i - 30).filter((k) => k < -18 || k > -14);
  const rising = lineDays.map((k) => R(addDays(D, k), 20 + 0.5 * k));
  it("欠けがあっても、流れの傾きと線からのずれは日付で引いた値", () => {
    const t = trendOf(observedRows(rising), 20, D);
    const ref = fitLineAt(lineDays, lineDays.map((k) => 20 + 0.5 * k), 0);
    expect(t.perWeek).toBe(3.5);
    expect(t.perWeek).toBe(+(ref.slope * 7).toFixed(1));
    expect(t.off).toBe(+(20 - ref.next).toFixed(1));
    expect(t.off).toBe(0);
  });
  it("欠けの無い入力では、並びの番号で引いた前の答えと同じ", () => {
    const all = Array.from({ length: 30 }, (_, i) => R(addDays(D, i - 30), 20 + 0.3 * i + (i % 3)));
    const t = trendOf(observedRows(all), 25, D);
    const ys = all.map((r) => r.max as number);
    const byIndex = fitLine(ys); // 前の引き方（並びの番号、次の点はその日）
    expect(t.perWeek).toBe(+(byIndex.slope * 7).toFixed(1));
    expect(t.off).toBe(+(25 - byIndex.next).toFixed(1));
  });
});
