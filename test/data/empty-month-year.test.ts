// @vitest-environment jsdom
// 月初・元日の概要（12/15 意味の鍵の再審査 K2-01、#1060 の回帰）。毎月 1 日の当月と元日の当年は、終わった日がまだ無い。
// 空の集まりは鍵にしない（setOf は断る。それは保つ）ので、親が先に「まだ終わった日がありません」を返す。数のタイルは出さない。
// 前は、主張を作る所で空の集まりを断る例外が出て、案内まで届かなかった。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { flushSync } from "react-dom";
import type { WeatherRow } from "../../shared/types";
import { MonthReview } from "../../src/ui/MonthReview";
import { YearReview } from "../../src/ui/YearReview";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { day, STATION } from "../support/stage2Examples";

const noop = () => undefined;
const rows = (ds: [string, number][]): Record<string, WeatherRow> => Object.fromEntries(ds.map(([d, rain]) => [d, day(d, "actual", 10, 2, rain)]));
const month = (m: string, today: string, data: Record<string, WeatherRow> = {}) => renderPart(MonthReview, { store: storeWith(FIXED, data), station: STATION, month: m, today, onClose: noop });
const year = (y: string, today: string, data: Record<string, WeatherRow> = {}) => renderPart(YearReview, { store: storeWith(FIXED, data), station: STATION, year: y, today, onClose: noop, onMonth: noop });
const tile = (t: string) => t.match(/雨 ((?:少なくとも )?[\d.—]+)mm \S+・前年 (\S+)/)?.slice(1, 3) ?? null;

describe("終わった日が無いときは案内だけ（数のタイルを出さない）", () => {
  it("12/1 に 12 月を開く", () => {
    const t = month("2026-12", "2026-12-01");
    expect([t.includes("2026年12月は、まだ終わった日がありません。"), tile(t)]).toEqual([true, null]);
  });
  it("1/1 に 1 月を開く：案内だけで、数のタイルも出ない", () => {
    const t = month("2026-01", "2026-01-01");
    expect([t.includes("2026年1月は、まだ終わった日がありません。"), tile(t)]).toEqual([true, null]);
  });
  it("1/1 に今年を開く", () => {
    const t = year("2026", "2026-01-01");
    expect([t.includes("2026年は、まだ終わった日がありません。"), tile(t)]).toEqual([true, null]);
  });
});

describe("終わった日があれば、今までどおり", () => {
  it("1/1 に前の月（12 月）と前の年（2025 年）を開くと案内は出ない", () => {
    expect(month("2025-12", "2026-01-01").includes("まだ終わった日がありません")).toBe(false);
    expect(year("2025", "2026-01-01").includes("まだ終わった日がありません")).toBe(false);
  });
  it("1/3 に 1 月を開き、両年とも 2 日そろえば差が出る：今年 3.0＋1.0、前年同曜日（2025/1/2・1/3）1.0＋1.0 で +2.0", () => {
    const t = month("2026-01", "2026-01-03", rows([["2026-01-01", 3], ["2026-01-02", 1], ["2025-01-02", 1], ["2025-01-03", 1]]));
    expect(tile(t)).toEqual(["4.0", "+2.0"]);
  });
  it("1/1 に開いたまま 1/2 へ日付が変わると、同じ画面で案内から数へ戻る（描き直し）", () => {
    const store = storeWith(FIXED, rows([["2026-01-01", 3], ["2025-01-02", 1]]));
    const props = { store, station: STATION, month: "2026-01", today: "2026-01-01", onClose: noop };
    const seen: string[] = [];
    const t = renderPart(MonthReview, props, (body, rerender) => {
      seen.push(body.textContent ?? "");
      rerender({ ...props, today: "2026-01-02" });
    });
    expect([seen[0]!.includes("まだ終わった日がありません"), t.includes("まだ終わった日がありません"), tile(t)]).toEqual([true, false, ["3.0", "—"]]);
  });
  it("1/1 に開いたまま 1/2 へ変わったあと、日ごとのカードも開ける（見ている日が 1/1 に収まる。前は 0 日のときの -1 のままで落ちた）", () => {
    const store = storeWith(FIXED, rows([["2026-01-01", 3], ["2025-01-02", 1]]));
    const props = { store, station: STATION, month: "2026-01", today: "2026-01-01", onClose: noop };
    // 描く途中で落ちたら、そう返す（落ちたわけの文字でなく、落ちたこと自体を比べる）。
    const draw = () => renderPart(
      MonthReview,
      props,
      (body, rerender) => {
        flushSync(() => rerender({ ...props, today: "2026-01-02" }));
        flushSync(() => [...body.querySelectorAll("button")].find((x) => x.textContent?.trim() === "日ごと")!.click());
      },
      (b) => b.querySelector("[data-claim-day]")?.getAttribute("data-claim-day")?.split(" ")[0] ?? "カードが無い",
    );
    let t: string;
    try {
      t = draw();
    } catch {
      t = "画面が落ちた";
    }
    expect(t).toBe("v3|47893|max|day|2026-01-01..2026-01-01|||value|||day.max@1|day.target@3");
  });
  it("1/2 に 1 月を開くと 1 日分：今年の雨 3.0mm、前年の差は組が足りず「—」（0 mm と言わない）", () => {
    const t = month("2026-01", "2026-01-02", rows([["2026-01-01", 3], ["2025-01-02", 1]]));
    expect([t.includes("まだ終わった日がありません"), tile(t)]).toEqual([false, ["3.0", "—"]]);
  });
});
