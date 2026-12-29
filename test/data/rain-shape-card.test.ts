// 雨の降り方の札（shared/claims/rainShapeCard.ts → shared/weight/rainShapeCard.ts → shared/words/rainShapeCard.ts）。
// 期待の文と印は手で書いた。今日は 12/29、話すのは 12/28。はじめの 3 つは、渡辺さんに見せた見本（12/29）と同じ雨。
import { describe, expect, it } from "vitest";
import { clockOf, dayOf, type PastDay, stationIdOf } from "../../shared/facts";
import { readPlotted } from "../../shared/plotted";
import { readSaid } from "../../shared/said";
import type { WeatherRow } from "../../shared/types";
import type { SaidCard } from "../../worker/src/cards/card";
import { rainShape } from "../../worker/src/cards/rainShape";

const row = (date: string, n: number, rain: number | null): WeatherRow => ({ date, n, type: "actual", provider: "JMA-recent", provisional: true, raw: {}, quality: { rain: rain == null ? "missing" : "normal" }, rain });
/** 0 時台から並べた 1 時間の量。足りない分は 0。 */
const day = (date: string, vs: readonly (number | null)[]) => Array.from({ length: 24 }, (_, i) => row(date, i + 1, i < vs.length ? vs[i]! : 0));
interface Scene {
  before?: number[];
  /** 今日の 0 時台の量（無ければ、まだ届いていない）。 */
  next?: number;
  daily?: number | null;
}
const card = (vs: readonly (number | null)[], { before = [], next = 0, daily }: Scene = {}) => {
  const past: PastDay[] = daily === undefined ? [] : [{ date: "2026-12-28", max: 15, min: 5, rain: daily, sun: null, from: "table" }];
  return rainShape({ today: dayOf("2026-12-29"), station: stationIdOf("47893")!, now: clockOf(Date.parse("2026-12-29T09:00:00+09:00")), recent: [], hours: [...day("2026-12-27", before), ...day("2026-12-28", vs), row("2026-12-29", 1, next)], nights: [], ten: [], ahead: [], past });
};
const main = (c: SaidCard | null) => c && readSaid(c.main) + c.more.map(readSaid).join("");
const basis = (c: SaidCard | null) => c?.basis.map(readSaid);
/** 印の付いた棒：何時までの 1 時間か・量・印。 */
const marks = (c: SaidCard | null) => readPlotted(c!.figure!).points.flatMap((p) => (p.mark ? [`${p.upTo} ${p.v} ${p.mark}`] : []));

const PEAK = [0, 0.5, 1.5, 3, 5, 6.5, 5.5, 2, 2.5, 1.5, 0, 0.5];
const BAR = "棒＝1時間ごとの雨の量";

describe("雨の降り方の札", () => {
  it("RC1 ピーク：文・根拠・棒 24 本と、色を付ける 3 本", () => {
    const c = card(PEAK);
    expect(main(c)).toBe("昨日の雨28.5mmは、4時から7時がピーク");
    expect(basis(c)).toEqual(["1時から12時まで雨で、10時台にいったん弱まった（速報値を含む）", BAR]);
    expect(readPlotted(c!.figure!).points).toHaveLength(24);
    expect(marks(c)).toEqual(["5 5 part", "6 6.5 top", "7 5.5 part"]);
  });
  it("RC2 1 時間に集中・2 回強まった", () => {
    const hour = card([0, 0, 0, 2.5, 8, 23.5, 1]);
    expect(main(hour)).toBe("昨日の雨35.0mmは、5時台に集中");
    expect(marks(hour)).toEqual(["6 23.5 only"]);
    const two = card([0, 0, 0.5, 0, 0, 0, 0, 0, 0.5, 4, 1, 2, 3.5, 3.5, 3, 2, 1, 0, 0.5]);
    expect(main(two)).toBe("昨日の雨21.5mmは、9時台と12時から15時の2回強まった");
    expect(marks(two)).toEqual(["10 4 top", "13 3.5 part", "14 3.5 part", "15 3 part"]);
  });
  it("RC3 ほかの寄り方：3 時間に集中・同じ強さ・だんだん強まる・だんだん弱まる", () => {
    expect(main(card([0, 1, 1, 7, 9, 8, 1]))).toBe("昨日の雨27.0mmは、3時から6時に集中");
    expect(main(card([0, 5, 5, 5, 5]))).toBe("昨日の雨20.0mmは、1時間に5.0mm前後で降り続いた");
    expect(main(card([0, 1, 2, 4, 6, 8]))).toBe("昨日の雨21.0mmは、だんだん強まり、5時台がいちばん強かった");
    expect(main(card([0, 8, 6, 4, 2, 1]))).toBe("昨日の雨21.0mmは、1時台がいちばん強く、だんだん弱まった");
  });
  it("RC4 出さない日：10mm に届かない・いつ強まったと言えない・1 時間でも値が無い", () => {
    expect(main(card([0, 1, 4.5, 4.5]))).toBeNull();
    expect(main(card([0, 0, 1, 8, 1])), "10.0mm はちょうど線の上").toBe("昨日の雨10.0mmは、3時台に集中");
    expect(main(card([0, 0, 1, 7.5, 1])), "9.5mm").toBeNull();
    expect(main(card([0, 2, 2.5, 1, 2.5, 1, 2, 1])), "12mm でも、強い所が無い").toBeNull();
    expect(main(card([...PEAK, ...Array<number>(11).fill(0), null])), "24 時の観測がまだ").toBeNull();
  });
  it("RC5 日ごとの値と 1 時間ごとの合計が違う日は出さない。日ごとの値が無いときは、1 時間ごとの合計で言う", () => {
    expect(main(card(PEAK, { daily: 28.5 }))).toBe("昨日の雨28.5mmは、4時から7時がピーク");
    expect(main(card(PEAK, { daily: 29 }))).toBeNull();
    expect(main(card(PEAK, { daily: null }))).toBe("昨日の雨28.5mmは、4時から7時がピーク");
  });
  it("RC6 前の日から・日付が変わっても続く雨は、昨日の 0 時・24 時を降り始め・やみと言わない。端で強い雨は、外がもっと強ければ言わない", () => {
    const from = card([2, 3, 5, 8, 3, 1], { before: [...Array<number>(23).fill(0), 2] });
    expect(basis(from)![0]).toBe("前の日から6時まで、降り続いた（速報値を含む）");
    const late = [...Array<number>(20).fill(0), 1, 1, 8, 1];
    expect(basis(card(late, { next: 1 }))![0]).toBe("20時から日付が変わっても、雨が続いた（速報値を含む）");
    const edge = [...Array<number>(21).fill(0), 1, 1, 12];
    expect(main(card(edge, { next: 1 }))).toBe("昨日の雨14.0mmは、23時台に集中");
    expect(main(card(edge, { next: 20 }))).toBeNull();
  });
});
