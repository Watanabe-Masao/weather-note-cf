// 月の報告（上旬・中旬・下旬、気温・雨と日差しの文）は、資料不足の値を外す（WPE M6 Phase 7 P5b、DS-10。月の集計 statsOf と同じ扱い）。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { MonthReport } from "../../src/ui/MonthReview";

const days = Array.from({ length: 10 }, (_, i) => `2026-08-${String(i + 1).padStart(2, "0")}`);
const row = (d: string, o: Partial<WeatherRow> = {}) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 25, max: 29, min: 22, rain: 2, sun: 7, ...o }) as WeatherRow;
const text = (rows: (WeatherRow | null)[]) =>
  renderToStaticMarkup(createElement(MonthReport, { station: "47893", days, rows, rowsB: days.map(() => null), picked: false, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown: null }))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

describe("月の報告と資料不足（P5b）", () => {
  // 8/5 は最高 40℃・雨 99 mm・日照 0 時間だが、どれも資料不足。
  const rows = days.map((d) => (d === "2026-08-05" ? row(d, { max: 40, min: 20, rain: 99, sun: 0, quality: { max: "insufficient", rain: "insufficient", sun: "insufficient" } }) : row(d)));
  const t = text(rows);
  it("旬の平均・合計は資料不足の値を外す（最高の平均 29.0℃、雨 18 mm、日照 63 時間。最低は資料不足でないので入る）", () => {
    expect(t).toContain("上旬 29.0 — 21.8 — 18 — 63 —");
  });
  it("日数（夏日・晴れの日）は資料不足の日を数えない。資料不足の日があるので「少なくとも」（P5c-1）。前年同曜日の行が無いので前年の日数は言わない（0 日と言わない）", () => {
    expect(t).toContain("夏日（25℃以上）は 少なくとも 9日。");
    expect(t).toContain("晴れの日は 少なくとも 9日");
    expect(t).not.toContain("前年同曜日は 0日");
    expect(t).not.toContain("前年同曜日 0日");
  });
  it("いちばん続いた雨の日・晴れの日は、資料不足の日で切れる（値の無い日と同じ。「少なくとも」と言うのは P5c）", () => {
    expect(t).toContain("雨（1mm以上）がいちばん続いたのは 5日（8/6〜8/10）");
    expect(t).toContain("いちばん続いたのは 5日（8/6〜8/10）");
  });
  it("資料不足が無ければ今のまま（全部の日）", () => {
    const all = text(days.map((d) => row(d)));
    expect(all).toContain("上旬 29.0 — 22.0 — 20 — 70 —");
    expect(all).toContain("夏日（25℃以上）は 10日。");
    expect(all).toContain("いちばん続いたのは 10日（8/1〜8/10）");
  });
});
