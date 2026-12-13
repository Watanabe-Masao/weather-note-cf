// 比較日のまとめの「雨」の行：見込みの印は予報の側の値に付ける（12/13 段2 の審査 SA-03・SB-10、本番の誤り）。
// 前は印が行の終わりに 1 つだけで、「今日 雨なし／比較日 5.1mm 見込み」と比較日の実績に付いて見えた。
// 1mm 未満は「雨なし」と言わない（0.5mm を雨なしと言っていた）。答えは手で書いた（実装から写さない）。
import { describe, expect, it } from "vitest";
import { pairInsights } from "../../shared/insights/pair";
import type { WeatherRow } from "../../shared/types";

const row = (date: string, type: "actual" | "forecast", rain: number) => ({ date, n: 10, type, provider: "JMA", raw: {}, quality: {}, max: 20, min: 10, rain }) as unknown as WeatherRow;
const week = (r: WeatherRow) => [null, null, null, r, null, null, null];
const rainOf = (a: WeatherRow, b: WeatherRow) =>
  pairInsights({ target: a.date, compare: b.date, targetName: "今日", compareLabel: "'25/11/10（月）", targetWeek: week(a), compareWeek: week(b), targetSky: null, compareSky: null }).find((i) => i.kind === "pair.rain");

describe("比較日のまとめの雨の行（見込みの印の置き場所）", () => {
  it("今日が予報・比較日が実績：見込みは今日の値に付く（前は比較日の実績の後ろに付いて見えた）", () => {
    const i = rainOf(row("2026-11-10", "forecast", 0), row("2025-11-10", "actual", 5.1));
    expect(i?.rows?.[0].v).toBe("今日 雨なし（見込み）／比較日 5.1mm");
    expect(i?.rows?.[0].fc).toBeUndefined();
    expect(i?.text).toBe("比較日は雨が5.1mm降り、今日は雨なしの見込みです。");
  });
  it("比較日だけ予報：見込みは比較日の値に付き、比較日を「降り」と言わない", () => {
    const i = rainOf(row("2026-11-10", "actual", 0), row("2026-11-17", "forecast", 5.1));
    expect(i?.rows?.[0].v).toBe("今日 雨なし／比較日 5.1mm（見込み）");
    expect(i?.text).toBe("比較日は雨が5.1mmの見込み、今日は雨なしです。");
  });
  it("1mm 未満は雨なしと言わない（0 のときだけ雨なし）", () => {
    const i = rainOf(row("2026-11-10", "actual", 0.5), row("2025-11-10", "actual", 5.1));
    expect(i?.rows?.[0].v).toBe("今日 0.5mm／比較日 5.1mm");
    expect(i?.text).toBe("比較日は雨が5.1mm降り、今日は雨が0.5mmです。");
  });
});
