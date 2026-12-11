// 比べの決まり 18（外の審査 R-05、12/12 渡辺さん）：対象日と比較日の値の種類（実績・予報）が違えば、
// どちらの向きでも「比べる条件」に言う。同じ種類なら言わない。期待値は固定の答え（関数から作らない）。
// 前は、対象日が予報・比較日が実績のときだけ言い、比較日が予報・対象日が実績のときは黙っていた。
import { describe, expect, it } from "vitest";
import { pairInsights, type PairInput } from "../../shared/insights";
import type { Kind } from "../support/weather";
import { row } from "../support/weather";

const input = (target: Kind, compare: Kind): PairInput => {
  const week = (date: string, type: Kind) => Array.from({ length: 7 }, (_, i) => (i === 3 ? row({ date, n: 1, type, provider: type === "actual" ? "JMA" : "Open-Meteo", max: 15, min: 5 }) : null));
  return { target: "2026-12-12", compare: "2026-12-13", targetName: "今日", compareLabel: "12/13（日）", targetWeek: week("2026-12-12", target), compareWeek: week("2026-12-13", compare), targetSky: null, compareSky: null };
};
const kindNote = (t: Kind, c: Kind) => {
  const i = pairInsights(input(t, c)).find((x) => x.kind === "pair.quality");
  return i ? `${i.text}｜${i.rows?.map((r) => `${r.k}:${r.v}`).join(",")}` : "なし";
};

describe("値の種類が違えば、どちらの向きでも言う（決まり 18）", () => {
  it("今日が予報・比較日が実績", () => {
    expect(kindNote("forecast", "actual")).toBe("比較日は実績、今日は予報です。｜値の種類:今日 予報／比較日 実績");
  });
  it("今日が実績・比較日が予報（前は黙っていた）", () => {
    expect(kindNote("actual", "forecast")).toBe("比較日は予報、今日は実績です。｜値の種類:今日 実績／比較日 予報");
  });
  it("同じ種類なら言わない（実績どうし・予報どうし）", () => {
    expect([kindNote("actual", "actual"), kindNote("forecast", "forecast")].join(" / ")).toBe("なし / なし");
  });
});
