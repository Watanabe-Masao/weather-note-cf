// 気づきの文の言葉の境目は、見せる桁（小数 1 桁）の数で決める（12/13 段2 に足した 7 つの 5、日の台帳 D7。外部の探り P9・P10、本番の誤り）。
// 前は丸める前の数で決めていたので、表が「1.0」の日に「日差しはほとんどなし」と言い、雨 0.96 と 1.04 を違いとして言っていた。
// 答えは手で書いた（実装から写さない）。境目ちょうど・すぐ下・すぐ上を置く。
import { describe, expect, it } from "vitest";
import { dayOwn } from "../../shared/insights/day";
import { pairInsights } from "../../shared/insights/pair";
import type { DayInput } from "../../shared/insights/types";
import type { WeatherRow } from "../../shared/types";

const row = (o: Record<string, unknown>) => ({ date: "2026-11-10", n: 10, type: "actual", provider: "JMA", raw: {}, quality: {}, max: 20, min: 15, rain: 0, sun: 4, ...o }) as unknown as WeatherRow;
const own = (o: Record<string, unknown>) =>
  dayOwn({ date: "2026-11-10", today: "2026-12-13", row: row(o), prev: null, next: null, prevWeek: null, nextWeek: null, before: [], after: [] } as unknown as DayInput);
const textOf = (o: Record<string, unknown>, kind: string) => own(o).find((i) => i.kind === kind)?.text ?? "（無い）";

describe("1 日の気づき：言葉の境目は見せる桁の数で（D7）", () => {
  it("日照 0.96 時間（表は 1.0）は「ほとんどなし」と言わない。0.94（表は 0.9）なら言う", () => {
    expect(textOf({ sun: 0.96 }, "day.sunshine")).toBe("（無い）");
    expect(textOf({ sun: 0.94 }, "day.sunshine")).toBe("日差しはほとんどなし。");
  });
  it("日照 7.96 時間（表は 8.0）は「たっぷり」、7.94 は言わない", () => {
    expect(textOf({ sun: 7.96 }, "day.sunshine")).toBe("日差しがたっぷり（日照8.0時間）。");
    expect(textOf({ sun: 7.94 }, "day.sunshine")).toBe("（無い）");
  });
  it("雨 0.96mm（表は 1.0）は雨の文を言う。0.94 は言わない", () => {
    expect(textOf({ rain: 0.96 }, "day.rain")).toBe("雨が1.0mm。");
    expect(textOf({ rain: 0.94 }, "day.rain")).toBe("（無い）");
  });
  it("寒暖差は見せる最高と最低の差：19.96 と 9.96（表は 20.0・10.0）は 10.0℃ で言う。20.04 と 10.06（20.0・10.1）は 9.9 で言わない", () => {
    expect(textOf({ max: 19.96, min: 9.96 }, "day.diurnal")).toBe("寒暖差が10.0℃と大きめ。");
    expect(textOf({ max: 20.04, min: 10.06 }, "day.diurnal")).toBe("（無い）");
  });
});

describe("比較日の気づき：雨の有無・日照の差も見せる桁で（D7）", () => {
  const pr = (a: Record<string, unknown>, b: Record<string, unknown>) => {
    const ra = row({ ...a, date: "2026-11-10" });
    const rb = row({ ...b, date: "2025-11-10" });
    const week = (r: WeatherRow) => [null, null, null, r, null, null, null];
    return pairInsights({ target: ra.date, compare: rb.date, targetName: "今日", compareLabel: "'25/11/10（月）", targetWeek: week(ra), compareWeek: week(rb), targetSky: null, compareSky: null });
  };
  it("雨 0.96 と 1.04（どちらも表は 1.0）は、雨の有無の違いを言わない", () => {
    expect(pr({ rain: 0.96 }, { rain: 1.04 }).find((i) => i.kind === "pair.rain")?.text ?? "（無い）").toBe("（無い）");
  });
  it("雨 0.94 と 1.04（表は 0.9 と 1.0）は違いを言う", () => {
    expect(pr({ rain: 0.94 }, { rain: 1.04 }).find((i) => i.kind === "pair.rain")?.text).toBe("比較日は雨が1.0mm降り、今日は雨が0.9mmです。");
  });
  it("日照 4.04 と 0.06（表は 4.0 と 0.1、差 3.9）は差を言わない。4.06 と 0.04（4.1 と 0.0、差 4.1）は言う", () => {
    expect(pr({ sun: 0.06 }, { sun: 4.04 }).find((i) => i.kind === "pair.sun")?.text ?? "（無い）").toBe("（無い）");
    expect(pr({ sun: 0.04 }, { sun: 4.06 }).find((i) => i.kind === "pair.sun")?.text).toBe("日照は比較日が4.1時間、今日は0.0時間です。");
  });
});
