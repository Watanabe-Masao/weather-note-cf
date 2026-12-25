// 1 日の画面で同じ日量を言う所（再審査 2 回目 4 章「1 日の雨が T35 にない」、実装計画 1f）と、帯の日の主張の出どころ（MK-03 の残り）。
// 資料不足の日の量は、ひと目・日のカード・まとめの雨の行のどこでも、値に「]」を添えて見せる（12/15 渡辺さん (a)。DS-10：差と文の比べには使わない）。
// 答えは手で書いた。
import type { BandMiss } from "../../shared/claims/bandMiss";
import { describe, expect, it } from "vitest";
import { dayValueClaim } from "../../shared/claims/day";
import { claimWhyName } from "../../shared/claims/why";
import type { WeatherRow } from "../../shared/types";
import { claimCardRow } from "../../src/claimPeriodWords";
import { claimValueText } from "../../src/claimWords";
import { summaryLines } from "../support/daySummaryText";

const ST = "47893";
const DAY = "2026-12-10";
const row = (o: Record<string, unknown> = {}) => ({ date: DAY, n: 10, type: "actual", provider: "JMA", raw: {}, quality: {}, max: 15, min: 5, temp: 10, rain: 7.5, sun: 3, ...o }) as unknown as WeatherRow;
const hour = (n: number, rain: number) => ({ date: DAY, n, type: "actual", provider: "JMA", raw: {}, quality: {}, rain }) as unknown as WeatherRow;
const INS = row({ quality: { rain: "insufficient" } });
const rainLine = (r: WeatherRow, hours: WeatherRow[] = []) =>
  summaryLines({ row: r, hours, feelWord: null, nextMin: null, daytime: { from: 516, to: 1045 }, sun: { rise: "6:45", set: "16:59" }, past: true, rainDay: dayValueClaim(r, ST, "rain") }).find((l) => l.label === "雨")!.text;

describe("資料不足の日の量は、どこでも値に「]」を添える（12/15 (a)）", () => {
  it("ひと目・日のカードの欄は 7.5]、まとめの雨の行は「雨 7.5]mm（資料不足）」（同じ主張の同じ数）", () => {
    const c = dayValueClaim(INS, ST, "rain");
    expect(claimValueText(c, 1)).toBe("7.5]");
    expect(rainLine(INS)).toBe("雨 7.5]mm（資料不足）");
  });
  it("どの 1 時間も 0.5mm に届かなくても、日の量が資料不足なら「無し」と言わない", () => {
    const hours = Array.from({ length: 24 }, (_, i) => hour(i + 1, 0));
    expect(rainLine(INS, hours)).toBe("雨 7.5]mm（資料不足）");
    expect(rainLine(row({ rain: 0 }), hours)).toBe("0.5mm 以上の雨は無し"); // 対照：資料不足でない 0.0 の日
  });
  it("雨の時間があるときは、時間の数のあとに資料不足の量を添える", () => {
    const hours = Array.from({ length: 24 }, (_, i) => hour(i + 1, i === 8 ? 3 : 0));
    expect(rainLine(INS, hours)).toBe("雨は1時間・7.5]mm（資料不足）。多いのは8時台");
  });
  it("資料不足でない日は、今までどおり印なし", () => expect(rainLine(row())).toBe("雨 7.5mm"));
});

describe("帯の日の主張：出どころと、値にしなかったわけ（MK-03 の残り）", () => {
  it("帯で絞った主張は「時間ごとの記録から」と言う。1 日まるごとは日の行", () => {
    expect(dayValueClaim(row(), ST, "rain", ["morning"]).source.startsWith("時間ごとの記録から（選んだ時間帯の和")).toBe(true); // 雨
    expect(dayValueClaim(row(), ST, "max", ["morning"]).source.startsWith("時間ごとの記録から（選んだ時間帯の最高")).toBe(true);
    expect(dayValueClaim(row(), ST, "rain").source).toBe("日の行の雨（WeatherRow.rain）");
  });
  it("帯の入口が値にしなかった日は、そのわけを持ち、日の行の無いわけを名乗らない", () => {
    const miss: BandMiss = { why: "gap", hours: [{ hour: 7, why: "insufficient" }] };
    const c = dayValueClaim(row({ rain: null }), ST, "rain", ["morning"], miss);
    expect(c.value.why === "bandGap").toBe(true);
    expect([c.value.kind, claimWhyName(c.value.why!)]).toEqual(["unknown", "選んだ時間帯の時刻が欠けた"]);
    expect(c.conds.bandMiss).toEqual(miss);
  });
  it("日のカードは、親から受けた両側のわけを、それぞれの日の主張に渡す（a のわけを b に付けない）", () => {
    const missA: { rain: BandMiss } = { rain: { why: "gap", hours: [{ hour: 7, why: "noValue" }] } };
    const r = claimCardRow({ key: "rain", a: "", b: "" }, row({ rain: null }), row({ date: "2025-12-11", rain: null }), { place: ST, bands: ["morning"], missing: { a: missA } });
    expect([r.claims!.a!.value.why, r.claims!.a!.conds.bandMiss?.hours?.[0]?.why]).toEqual(["bandGap", "noValue"]);
    expect(r.claims!.b!.value.why === "bandGap").toBe(false);
  });
});
