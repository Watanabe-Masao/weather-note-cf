// @vitest-environment jsdom
// 状態の見せ方を部品が正しく渡すか（状態の台帳 S2b・S9、段2 の受け口 R2-S）。部品の側だけを壊して、狙った誤答で落ちる。答えは手で書いた。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { DayDetail } from "../../src/ui/DayDetail";
import { DayGlance } from "../../src/ui/DayGlance";
import { HourCompare } from "../../src/ui/HourCompare";
import { Column, rowsOf } from "../../src/ui/CompareBoard";
import { metricById } from "../../src/metrics";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";

const DATE = "2025-11-10";
const TODAY = "2026-12-13";
const noop = () => undefined;
const row = { date: DATE, n: 10, type: "actual", provider: "JMA", raw: {}, quality: {}, max: 19.7, min: 9.8, rain: 0, sun: 5.2, humidity: 62 } as unknown as WeatherRow;
const hour = (n: number, extra: Record<string, unknown>) => ({ date: DATE, n, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, ...extra }) as unknown as WeatherRow;
const detail = (store: unknown) => renderPart(DayDetail, { store: store as never, station: "47893", date: DATE, today: TODAY, metric: "temp" as never, summary: true, onPickItem: noop, onPickSummary: noop, onPickAirq: noop, onOpenFeel: noop, onToggleSun: noop });
const glance = (store: unknown) => renderPart(DayGlance, { store: store as never, station: "47893", date: DATE, kind: "fixed" });

describe("行の無い日の文は、取得の状態から言う（S2b）", () => {
  it("1 日の画面の文字のまとめ：開いている間に日の値を取れなくなったら「取れませんでした」（RS06：状態を見ずに「ありません」と言い切らない）", () => {
    // 文字のまとめのシートは、行のある日にひと目から開く。開いたまま取り直しが失敗した場面を描く。
    const props = (store: unknown) => ({ store: store as never, station: "47893", date: DATE, today: TODAY, metric: "temp" as never, summary: true, onPickItem: noop, onPickSummary: noop, onPickAirq: noop, onOpenFeel: noop, onToggleSun: noop });
    const t = renderPart(DayDetail, props(storeWith(FIXED, { [DATE]: row })), (b, rerender) => {
      (b.querySelector(".dg-lead-btn") as HTMLElement | null)?.click();
      rerender(props(storeWith(FIXED, {}, {}, { days: { [DATE]: "error" } })));
    });
    expect(t.match(/のまとめ (この日の記録[^。 ]*)/)?.[1]).toBe("この日の記録を取れませんでした");
  });
  it("ひと目：日の値を取れなかった日は「取れませんでした」（RS07）", () => {
    expect(glance(storeWith(FIXED, {}, {}, { days: { [DATE]: "error" } })).match(/この日の記録[^。 ]*/)?.[0]).toBe("この日の記録を取れませんでした");
  });
});

describe("時間ごとの値の無いわけ（S9）", () => {
  it("ひと目のグラフ：時間ごとの値を取れなかったら、そう言う（RS20）", () => {
    expect(glance(storeWith(FIXED, { [DATE]: row }, {}, { hourStates: { [DATE]: "error" } })).match(/時間ごとの値[^。 ]*/)?.[0]).toBe("時間ごとの値を取れませんでした");
  });
  it("ひと目の見通しの札：気圧はあっても視程が無ければ、視程の無いわけを言う（RS08：項目の取り違え）", () => {
    const hours = [1, 2, 3].map((n) => hour(n, { pressure: 1012 + n, visibility: null }));
    expect(glance(storeWith(FIXED, { [DATE]: row }, { [DATE]: hours })).match(/見通しの最小 (\S+)/)?.[1]).toBe("欠測");
  });
});

describe("時刻ごとの比べの、値の無い時刻の印（S9、HourCompare）", () => {
  const OTHER = "2025-11-03";
  const temps = Array.from({ length: 24 }, (_, i) => hour(i + 1, { temp: 10 + i / 2 }));
  // 読み取りの表の 1 行目（その項目）の、対象の日と比べる日の欄：無いわけの印（data-why）か、印が無ければ文字。
  const cells = (b: HTMLElement) => {
    const card = b.querySelector(".hour-compare .readout-card");
    const vs = card ? [...card.querySelectorAll(".ro-v:not(.ro-diff)")].slice(0, 2) : [];
    return vs.map((e) => e.querySelector("[data-why]")?.getAttribute("data-why") ?? (e.textContent ?? "").trim()).join("/") || "読み取りなし";
  };
  const hc = (store: unknown, other: string | null) =>
    renderPart(HourCompare, { store: store as never, station: "47893", date: DATE, other, metricId: "temp" as never, today: TODAY }, null, cells).split("/");
  it("時間ごとの値を取れなかった日は、取得失敗の印（RS09：「—」に戻さない／RS10：いつも読めたことにしない）", () => {
    expect(hc(storeWith(FIXED, { [DATE]: row }, {}, { hourStates: { [DATE]: "error" } }), null)[0]).toBe("failed");
  });
  it("比べる日の側の印は、比べる日の時間の値から（RS19：対象の日の行を渡さない）", () => {
    expect(hc(storeWith(FIXED, { [DATE]: row, [OTHER]: { ...row, date: OTHER } as WeatherRow }, { [DATE]: temps }, { hourStates: { [OTHER]: "error" } }), OTHER)[1]).toBe("failed");
  });
});

describe("比べる表の欄の無いわけ（S1・S2、CompareBoard の Column）", () => {
  it("気圧の欄：日の値はあるが時間ごとの値を取れなかった日は、取得失敗の印（N23：時間ごとの記録を cellWhy に渡す）", () => {
    const metric = metricById("pressure");
    const why = renderPart(Column, { store: storeWith(FIXED, { [DATE]: row }, {}, { hourStates: { [DATE]: "error" } }), station: "47893", today: TODAY, date: DATE, metric, rows: rowsOf(metric), feelRow: false }, null, (b) =>
      [...b.querySelectorAll(".cell-value [data-why]")].map((e) => e.getAttribute("data-why")).join("/") || "印なし",
    );
    expect(why.split("/")[0]).toBe("failed");
  });
});
