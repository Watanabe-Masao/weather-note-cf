// 予報の日の気づきの文は「見込み」を付け、予報を事実の形で言わない（12/13 段2 に足した 7 つの 1、比べの台帳 C23。22:28 渡辺さん a：付ける）。
// 数のある文は、文の登録の共通の確かめ K1 が予報の場面と観測だけの場面の両側で見る（test/quality/sentences.test.ts。12/14 試験の見直し B・C で、
// ここにあった雨・日照の時間・寒暖差・強風・週の差の文の丸ごと比べは K1 へ移して消した）。ここに残すのは、K1 が見ない数の無い文だけで、
// 文を丸ごと固定せず、言い方（「見込み」を付けるか・「でした」と言い切らないか）だけを見る。答えは手で書いた。
import { describe, it } from "vitest";
import { dayOwn } from "../../shared/insights/day";
import { pairInsights } from "../../shared/insights/pair";
import type { DayInput } from "../../shared/insights/types";
import type { WeatherRow } from "../../shared/types";

const row = (type: "actual" | "forecast", o: Record<string, unknown> = {}, date = "2026-12-14") =>
  ({ date, n: 14, type, provider: "JMA", raw: {}, quality: {}, max: 20, min: 15, rain: 0, sun: 4, ...o }) as unknown as WeatherRow;
const own = (r: WeatherRow) => dayOwn({ date: r.date, today: "2026-12-13", row: r, prev: null, next: null, prevWeek: null, nextWeek: null, before: [], after: [] } as unknown as DayInput);
const t = (r: WeatherRow, kind: string) => own(r).find((i) => i.kind === kind)?.text ?? "（無い）";
/** 言い方だけを見る：予報なら「見込み」があり「でした」が無い、観測なら「見込み」が無い。外れたら出た文をそのまま知らせる。 */
function says(text: string, forecast: boolean) {
  const ok = forecast ? text.includes("見込み") && !text.includes("でした") : !text.includes("見込み");
  if (!ok) throw new Error(`出た：${text}（${forecast ? "予報なのに言い切った" : "観測なのに見込み"}）`);
}

describe("1 日の気づき：予報の日は「見込み」", () => {
  it("日照の少ない日（数の無い文）：予報は見込み、観測は言い切る", () => {
    says(t(row("forecast", { sun: 0.5 }), "day.sunshine"), true);
    says(t(row("actual", { sun: 0.5 }), "day.sunshine"), false);
  });
});

describe("比較日の気づき：予報の側を言い切らない", () => {
  const week = (type: "actual" | "forecast", fcFrom: number, date: string, max: number) =>
    Array.from({ length: 7 }, (_, i) => row(i >= fcFrom ? "forecast" : type, { max }, date));
  const pr = (a: WeatherRow[], b: WeatherRow[], sky = false) =>
    pairInsights({ target: a[3].date, compare: b[3].date, targetName: "今日", compareLabel: "'25/12/14（日）", targetWeek: a, compareWeek: b, targetSky: null, compareSky: sky ? "sun" : null });
  it("比較日が予報なら天気は「…晴れの見込みです。」（「でした」と言わない、x14）", () => {
    const i = pr(week("actual", 7, "2026-12-14", 15), week("forecast", 0, "2026-12-21", 18), true).find((x) => x.kind === "pair.sky");
    says(i?.text ?? "（無い）", true);
  });
});
