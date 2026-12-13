// 送る物の版 2（段2 工程8b）：日ごとに雨の品質の印（気象庁の表の「--」）を送り、Worker が作り直す文が端末と同じになる。
// 前は品質を送らず、端末は「今日は雨なし」、Worker は「今日は雨が0.0mm」と、同じ組で文が食い違っていた。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { pairInsights } from "../../shared/insights/pair";
import { fromWire, toWirePair, WIRE_V } from "../../shared/insights/wire";
import type { PairInput } from "../../shared/insights/types";
import type { WeatherRow } from "../../shared/types";

const R = (date: string, rain: number, q: Record<string, string> = {}) => ({ date, n: 10, type: "actual", provider: "JMA", raw: {}, quality: q, max: 20, min: 10, rain }) as unknown as WeatherRow;
const week = (r: WeatherRow) => [null, null, null, r, null, null, null];
const input: PairInput = { target: "2026-11-10", compare: "2025-11-10", targetName: "今日", compareLabel: "’25/11/10（月）", targetWeek: week(R("2026-11-10", 0, { rain: "none" })), compareWeek: week(R("2025-11-10", 5.1)), targetSky: null, compareSky: null };
const rainText = (x: PairInput) => pairInsights(x).find((i) => i.kind === "pair.rain")?.text;

describe("送る物の版 2：雨の品質の印（段2 工程8b）", () => {
  it("端末と Worker で、同じ組の雨の文が同じ（「今日は雨なし」）", () => {
    const wire = toWirePair(input, "今日", true);
    expect(wire.v).toBe(WIRE_V);
    const back = fromWire(JSON.parse(JSON.stringify(wire)));
    expect(back.scope).toBe("pair");
    expect(rainText(back.input as PairInput)).toBe(rainText(input)); // 前は Worker の側だけ「…今日は雨が0.0mmです。」
    expect(rainText(input)).toBe("比較日は雨が5.1mm降り、今日は雨なしです。");
  });
  it("版 1（品質の印なし）も受ける。知らない品質の印は断る", () => {
    const wire = { ...toWirePair(input, "今日", true), v: 1 };
    expect(() => fromWire(wire)).not.toThrow();
    const odd = JSON.parse(JSON.stringify(toWirePair(input, "今日", true)));
    odd.tw[3].q = { rain: "insufficient" };
    expect(() => fromWire(odd)).toThrow();
  });
});
