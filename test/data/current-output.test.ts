// @vitest-environment jsdom
// 段2 の工程 0：移す前の今の出力の記録（設計 第5版 8 章、正しさの板 SA-13）。主張の正本へ移すとき、同じ入力で同じ出力が出ることを確かめる。
// **これは移し間違いを見つけるための記録で、正しさの証拠ではない**（正しさは台帳の固定の答えと壊し方が守る。docs/test-quality.md 5 章の 8）。
// 記録を書き直すのは、意味を変える PR で、渡辺さんの OK のあとだけ（CURRENT_OUTPUT_WRITE=1。break-check はこの合図を外す）。
// 実例は 2 つ：今日の最高・最低・雨（1 日の画面・ひと目・今日の分け方・まとめの札）と、月の雨の合計（月・年の概要のタイル・表・試しの文）。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readReviewWire, reviewFacts } from "../../shared/reviewText";
import { reviewWireOf } from "../../src/monthWire";
import { DayDetail } from "../../src/ui/DayDetail";
import { DayGlance } from "../../src/ui/DayGlance";
import { DaySummaryCard } from "../../src/ui/DaySummaryCard";
import { MonthReview, pairsOf, statsOf } from "../../src/ui/MonthReview";
import { TodaySplit } from "../../src/ui/TodaySplit";
import { YearReview } from "../../src/ui/YearReview";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { DAY_SCENES, MONTH_DAYS, MONTH_DAYS_B, MONTH_SCENES, monthRows, yearRows } from "../support/stage2Examples";

const FILE = "test/data/current-output.json";
const noop = () => undefined;
const pickOut = (t: string, re: RegExp) => t.match(re)?.[0] ?? "（無い）";

/** 実例 1：今日の最高・最低・雨。場面ごとに、部品が出す文字の所を取り出す。 */
function example1(): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const [name, row, today, hours] of DAY_SCENES) {
    const store = storeWith(FIXED, { [row.date]: row }, { [row.date]: hours });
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
  for (const [name, gap] of MONTH_SCENES) {
    const store = storeWith(FIXED, monthRows(gap));
    const month = renderPart(MonthReview, { store, station: "47893", month: "2025-11", today: "2026-12-13", onClose: noop });
    const days = MONTH_DAYS;
    const daysB = MONTH_DAYS_B;
    const a = statsOf(store, "47893", days);
    const b = statsOf(store, "47893", daysB);
    const wire = reviewWireOf({ month: "2025-11", sel: days, a, b, pr: pairsOf(store, "47893", days, daysB), standouts: [] } as never);
    out[name] = {
      タイルの雨: pickOut(month, /雨 (少なくとも )?[\d.—]+mm (少なくとも )?\S+・前年 \S+/),
      月のレポートの中旬: pickOut(month, /中旬 .*?(?= 下旬)/),
      試しの文の雨: wire ? (reviewFacts(readReviewWire(wire)).find((x) => x.startsWith("雨の量")) ?? "（無い）") : "（渡さない）",
    };
  }
  out["年（2/29 のある年）"] = { タイルの雨: pickOut(renderPart(YearReview, { store: storeWith(FIXED, yearRows()), station: "47893", year: "2024", today: "2026-12-13", onClose: noop, onMonth: noop }), /雨 [\d.]+mm \S+・前年 \S+/) };
  return out;
}

describe("段2 の工程 0：移す前の今の出力（移設確認用。正しさの証拠ではない）", () => {
  // 時計を記録した日（2026-12-13 12:00 日本時間）に止める。部品は「今日」を時計からも読む（レーダーの言葉・このあとの予報）ので、
  // 止めないと日付が変わった時点で記録と食い違う（12/14 0 時に落ちた。移し間違いではない）。
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-13T03:00:00Z"));
  });
  afterAll(() => vi.useRealTimers());
  it("記録と同じ出力が出る", () => {
    const now = { 今日の最高最低雨: example1(), 月の雨の合計: example2() };
    if (process.env.CURRENT_OUTPUT_WRITE === "1" || !existsSync(FILE)) writeFileSync(FILE, JSON.stringify(now, null, 1) + "\n");
    expect(now).toEqual(JSON.parse(readFileSync(FILE, "utf8")));
  });
});
