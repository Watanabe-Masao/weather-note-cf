// 予報の日の気づきの文は「見込み」を付け、予報を事実の形で言わない（12/13 段2 に足した 7 つの 1、比べの台帳 C23。22:28 渡辺さん a：付ける）。
// 探り P1（予報の日の雨・日照・寒暖差に見込みが無い）・P3（予報を含む週を言い切る）は本番の誤り。x13（強風の見込み）・x14（比較日の天気の「でした」）は
// 今は正しいが壊しても落ちなかった所。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { dayOwn } from "../../shared/insights/day";
import { pairInsights } from "../../shared/insights/pair";
import type { DayInput } from "../../shared/insights/types";
import type { WeatherRow } from "../../shared/types";

const row = (type: "actual" | "forecast", o: Record<string, unknown> = {}, date = "2026-12-14") =>
  ({ date, n: 14, type, provider: "JMA", raw: {}, quality: {}, max: 20, min: 15, rain: 0, sun: 4, ...o }) as unknown as WeatherRow;
const own = (r: WeatherRow) => dayOwn({ date: r.date, today: "2026-12-13", row: r, prev: null, next: null, prevWeek: null, nextWeek: null, before: [], after: [] } as unknown as DayInput);
const t = (r: WeatherRow, kind: string) => own(r).find((i) => i.kind === kind)?.text ?? "（無い）";

describe("1 日の気づき：予報の日は「見込み」", () => {
  it("雨：予報は「まとまった雨（35.0mm）の見込み。」「雨が5.0mmの見込み。」、実績は付けない", () => {
    expect(t(row("forecast", { rain: 35 }), "day.rain")).toBe("まとまった雨（35.0mm）の見込み。");
    expect(t(row("forecast", { rain: 5 }), "day.rain")).toBe("雨が5.0mmの見込み。");
    expect(t(row("actual", { rain: 35 }), "day.rain")).toBe("まとまった雨（35.0mm）。");
  });
  it("日照：予報は「日差しがたっぷりの見込み（日照9.0時間）。」「日差しはほとんど無い見込み。」", () => {
    expect(t(row("forecast", { sun: 9 }), "day.sunshine")).toBe("日差しがたっぷりの見込み（日照9.0時間）。");
    expect(t(row("forecast", { sun: 0.5 }), "day.sunshine")).toBe("日差しはほとんど無い見込み。");
    expect(t(row("actual", { sun: 0.5 }), "day.sunshine")).toBe("日差しはほとんどなし。");
  });
  it("寒暖差：予報は「寒暖差が15.0℃と大きめの見込み。」", () => {
    expect(t(row("forecast", { max: 25, min: 10 }), "day.diurnal")).toBe("寒暖差が15.0℃と大きめの見込み。");
  });
  it("強風：予報は「…の見込み。」（x13）", () => {
    expect(t(row("forecast", { windMax: 20, gust: 30 }), "day.wind")).toBe("暴風（最大瞬間30.0m/s）の見込み。");
  });
});

describe("比較日の気づき：予報の側を言い切らない", () => {
  const week = (type: "actual" | "forecast", fcFrom: number, date: string, max: number) =>
    Array.from({ length: 7 }, (_, i) => row(i >= fcFrom ? "forecast" : type, { max }, date));
  const pr = (a: WeatherRow[], b: WeatherRow[], sky = false) =>
    pairInsights({ target: a[3].date, compare: b[3].date, targetName: "今日", compareLabel: "'25/12/14（日）", targetWeek: a, compareWeek: b, targetSky: null, compareSky: sky ? "sun" : null });
  it("前後 7 日に予報の日があれば、週の差は「…の見込みです。」（P3）", () => {
    const i = pr(week("actual", 4, "2026-12-14", 15), week("actual", 7, "2025-12-14", 18)).find((x) => x.kind === "week.trend");
    expect(i?.text?.startsWith("前後7日で見ても、7日すべて比較日の週のほうが高く、")).toBe(true);
    expect(i?.text?.match(/差は平均.*$/)?.[0]).toBe("差は平均3.0℃の見込みです。");
  });
  it("7 日とも実績なら言い切る", () => {
    const i = pr(week("actual", 7, "2026-12-14", 15), week("actual", 7, "2025-12-14", 18)).find((x) => x.kind === "week.trend");
    expect(i?.text?.match(/差は平均.*$/)?.[0]).toBe("差は平均3.0℃です。");
  });
  it("比較日が予報なら天気は「…晴れの見込みです。」（「でした」と言わない、x14）", () => {
    const i = pr(week("actual", 7, "2026-12-14", 15), week("forecast", 0, "2026-12-21", 18), true).find((x) => x.kind === "pair.sky");
    expect(i?.text?.match(/は、(.*)$/)?.[1]).toBe("晴れの見込みです。");
  });
});
