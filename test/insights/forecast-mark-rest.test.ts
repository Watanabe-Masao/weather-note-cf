// 予報を含む文の「見込み」の残り（12/14 段2 の完了審査）。答えは手で書いた。
// - 前後 1 か月の順位：見ている日が実績でも、集まりに先の 7 日の予報が入れば「見込み」（渡辺さん a、審査 A の SA-C-03。#1017 と同じ決まり）。
// - 1 日のまとめの雨・空・光の行：予報の日は「見込み」（12/13 渡辺さん a、審査 B 4 章の 1。おすすめで処理）。
import { describe, it } from "vitest";
import { addDays } from "../../shared/dates";
import { dayInsights } from "../../shared/insights";
import type { WeatherRow } from "../../shared/types";
import { dayInputOf } from "../../src/data/insightInput";
import { summaryLines } from "../../src/daySummaryLines";
import { FIXED, storeWith } from "../support/store";

const ST = "47893";
const TODAY = "2026-12-13";
const R = (date: string, type: "actual" | "forecast", o: Record<string, unknown> = {}) =>
  ({ date, n: +date.slice(8), type, provider: "JMA", raw: {}, quality: {}, max: 20.04, min: 12.06, temp: 16.04, rain: 0, sun: 4.04, ...o }) as unknown as WeatherRow;
function rows(over: Record<string, Record<string, unknown>> = {}, today = TODAY): Record<string, WeatherRow> {
  const out: Record<string, WeatherRow> = {};
  for (let i = 0; i < 100; i++) {
    const d = addDays("2026-10-20", i);
    out[d] = R(d, d > today ? "forecast" : "actual", over[d] ?? {});
  }
  return out;
}
const rank = (date: string, over: Record<string, Record<string, unknown>>, today = TODAY) => {
  const i = dayInsights(dayInputOf(storeWith(FIXED, rows(over, today)) as never, ST, date, today, null)).find((q) => q.kind === "day.monthRank.max");
  return i ? `${i.text}／${i.head}／${i.rows?.[0]?.fc}` : "（順位の文が出ない）";
};
/** 文は長いので、外れたら出た文をそのまま知らせる（expect の比べは途中で切られる）。 */
function same(got: string, want: string) {
  if (got !== want) throw new Error(`出た：${got}\n要る：${want}`);
}
const lines = (row: WeatherRow) =>
  summaryLines({ row, hours: [], feelWord: null, nextMin: null, daytime: { from: 516, to: 1045 }, sun: { rise: "6:45", set: "16:59" }, past: row.type !== "forecast" })
    .filter((l) => l.label === "雨" || l.label === "空・光")
    .map((l) => l.text)
    .join("／");

describe("前後 1 か月の順位：集まりに予報が入れば「見込み」（SA-C-03）", () => {
  it("昨日（12/12・実績）の最高 5.0：先の 7 日の予報が集まりに入るので、文・見出し・短い形の印とも見込み", () => {
    same(rank("2026-12-12", { "2026-12-12": { max: 5.04 } }), "最高気温5.0℃は、前後1か月（39日分、先は7日先の予報まで）でいちばん低い見込み。／最高気温5.0℃は、前後1か月でいちばん低い見込み。／true",
    );
  });
  it("対照：集まりが全部実績（今日を 1 月 20 日にずらす）なら、言い切る", () => {
    same(rank("2026-12-12", { "2026-12-12": { max: 5.04 } }, "2027-01-20"), "最高気温5.0℃は、前後1か月（61日分）でいちばん低い。／最高気温5.0℃は、前後1か月でいちばん低い。／false",
    );
  });
});

describe("1 日のまとめの雨・空・光の行：予報の日は「見込み」（審査 B 4 章の 1）", () => {
  it("予報の日（雨 12.6・日照 9.0）", () => {
    same(lines(R("2026-12-16", "forecast", { rain: 12.6, sun: 9.04 })), "雨 12.6mmの見込み／日照 9.0時間の見込み。日の出 6:45・日の入り 16:59");
  });
  it("予報の日（日照 0.4）：日差しはほとんどない見込み", () => {
    same(lines(R("2026-12-16", "forecast", { rain: 0, sun: 0.4 })), "雨の見込みはありません／日差しはほとんどない見込み。日の出 6:45・日の入り 16:59");
  });
  it("対照：過ぎた日は言い切る", () => {
    same(lines(R("2026-12-10", "actual", { rain: 12.6, sun: 9.04 })), "雨 12.6mm／日照 9.0時間。日の出 6:45・日の入り 16:59");
  });
});
