// @vitest-environment jsdom
// 段2 の工程 0：移す前の今の出力の記録（設計 第5版 8 章、正しさの板 SA-13）。主張の正本へ移すとき、同じ入力で同じ出力が出ることを確かめる。
// **これは移し間違いを見つけるための記録で、正しさの証拠ではない**（正しさは台帳の固定の答えと壊し方が守る。docs/test-quality.md 5 章の 8）。
// 記録を書き直すのは、意味を変える PR で、渡辺さんの OK のあとだけ（CURRENT_OUTPUT_WRITE=1。break-check はこの合図を外す）。
// 実例は 2 つ：今日の最高・最低・雨（1 日の画面・ひと目・今日の分け方・まとめの札）と、月の雨の合計（月・年の概要のタイル・表・試しの文）。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { readReviewWire, reviewFacts } from "../../shared/reviewText";
import type { WeatherRow } from "../../shared/types";
import { reviewWireOf } from "../../src/monthWire";
import { DayDetail } from "../../src/ui/DayDetail";
import { DayGlance } from "../../src/ui/DayGlance";
import { DaySummaryCard } from "../../src/ui/DaySummaryCard";
import { MonthReview, pairsOf, statsOf } from "../../src/ui/MonthReview";
import { TodaySplit } from "../../src/ui/TodaySplit";
import { YearReview } from "../../src/ui/YearReview";
import { fakeStore, renderPart } from "../support/renderPart";

const FILE = "test/data/current-output.json";
const noop = () => undefined;
const day = (d: string, type: "actual" | "forecast", max: number, min: number, rain: number, extra: Record<string, unknown> = {}) =>
  ({ date: d, n: +d.slice(8), type, provider: "JMA", raw: {}, quality: {}, max, min, temp: (max + min) / 2, rain, sun: 5.2, humidity: 62, ...extra }) as unknown as WeatherRow;
const pickOut = (t: string, re: RegExp) => t.match(re)?.[0] ?? "（無い）";

/** 実例 1：今日の最高・最低・雨。場面ごとに、部品が出す文字の所を取り出す。 */
function example1(): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  const scenes: [string, WeatherRow, string, WeatherRow[]][] = [
    ["過ぎた日・そろった", day("2025-11-10", "actual", 19.7, 9.8, 4.5), "2026-12-13", []],
    ["過ぎた日・雨 0.0（品質 none でない）", day("2025-11-11", "actual", 18.2, 8.1, 0, { quality: { rain: "normal" } }), "2026-12-13", []],
    ["今日・予報を含む", day("2026-12-13", "forecast", 15.4, 6.2, 1.5), "2026-12-13", [14, 15, 16, 15].map((temp, i) => ({ ...day("2026-12-13", i < 2 ? "actual" : "forecast", 0, 0, 0), n: i + 1, temp }) as unknown as WeatherRow)],
  ];
  for (const [name, row, today, hours] of scenes) {
    const store = fakeStore({ [row.date]: row }, { [row.date]: hours });
    const glance = renderPart(DayGlance, { store, station: "47893", date: row.date, kind: "確定" });
    const card = renderPart(DaySummaryCard, { store, station: "47893", ask: { date: row.date, other: null }, typhoons: [] as never, onClose: noop });
    const detail = renderPart(DayDetail, { store, station: "47893", date: row.date, today, metric: "temp" as never, summary: true, onPickItem: noop, onPickSummary: noop, onPickAirq: noop, onOpenFeel: noop, onToggleSun: noop }, (b) => (b.querySelector(".dg-lead-btn") as HTMLElement | null)?.click());
    out[name] = {
      ひと目の最高最低: pickOut(glance, /最高 [\d.]+℃ 最低 [\d.]+℃/),
      ひと目の降水: pickOut(glance, /降水 \S+( [\d.]+mm)?/),
      まとめの札: pickOut(card, /最高 [\d.]+℃ 最低 [\d.]+℃/),
      文字のまとめの雨: pickOut(detail, /雨 [^気風湿黄]*?(?= 風| 湿度| 黄砂|$)/),
      ...(hours.length ? { 今日の分け方: pickOut(renderPart(TodaySplit, { rows: hours, station: "47893", day: { max: row.max as number, min: row.min as number }, group: "temp", nextMin: null }), /観測 .*?の見込み。/) } : {}),
    };
  }
  return out;
}

/** 実例 2：月の雨の合計。そろった月と、1 日欠けた月。 */
function example2(): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  const scenes: [string, string | null][] = [
    ["そろった月", null],
    ["11/14 の雨が欠けた月", "2025-11-14"],
  ];
  for (const [name, gap] of scenes) {
    const rows: Record<string, WeatherRow> = {};
    for (let i = 0; i < 30; i++) {
      const d = addDays("2025-11-01", i);
      rows[d] = day(d, "actual", 18, 10, d === gap ? (null as never) : i % 7 === 0 ? 12.5 : 0);
    }
    for (let i = 0; i < 30; i++) {
      const d = addDays("2024-11-02", i);
      rows[d] = day(d, "actual", 17.5, 9.5, i % 5 === 0 ? 8.0 : 0);
    }
    const store = fakeStore(rows);
    const month = renderPart(MonthReview, { store, station: "47893", month: "2025-11", today: "2026-12-13", onClose: noop });
    const days = Array.from({ length: 30 }, (_, i) => addDays("2025-11-01", i));
    const daysB = days.map((d) => addDays(d, -364));
    const a = statsOf(store, "47893", days);
    const b = statsOf(store, "47893", daysB);
    const wire = reviewWireOf({ month: "2025-11", sel: days, a, b, pr: pairsOf(store, "47893", days, daysB), standouts: [] } as never);
    out[name] = {
      タイルの雨: pickOut(month, /雨 (少なくとも )?[\d.—]+mm (少なくとも )?\S+・前年 \S+/),
      月のレポートの中旬: pickOut(month, /中旬 .*?(?= 下旬)/),
      試しの文の雨: wire ? (reviewFacts(readReviewWire(wire)).find((x) => x.startsWith("雨の量")) ?? "（無い）") : "（渡さない）",
    };
  }
  const yearRows: Record<string, WeatherRow> = {};
  for (let d = "2023-01-01"; d <= "2024-12-31"; d = addDays(d, 1)) yearRows[d] = day(d, "actual", 20, 12, d === "2024-02-29" ? 20 : d === "2023-01-01" ? 10 : 0);
  out["年（2/29 のある年）"] = { タイルの雨: pickOut(renderPart(YearReview, { store: fakeStore(yearRows), station: "47893", year: "2024", today: "2026-12-13", onClose: noop, onMonth: noop }), /雨 [\d.]+mm \S+・前年 \S+/) };
  return out;
}

describe("段2 の工程 0：移す前の今の出力（移設確認用。正しさの証拠ではない）", () => {
  const now = { 今日の最高最低雨: example1(), 月の雨の合計: example2() };
  it("記録と同じ出力が出る", () => {
    if (process.env.CURRENT_OUTPUT_WRITE === "1" || !existsSync(FILE)) writeFileSync(FILE, JSON.stringify(now, null, 1) + "\n");
    expect(now).toEqual(JSON.parse(readFileSync(FILE, "utf8")));
  });
});
