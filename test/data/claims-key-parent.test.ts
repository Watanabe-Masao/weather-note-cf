// @vitest-environment jsdom
// 意味の鍵の親の側（12/14 意味の鍵の独立審査 MK-12、Y11 を必須に）：月・年の概要が、雨のタイルに実際に渡した主張の鍵を拾って照らす。
// 鍵だけを別に作り直して画面の代わりに比べない（審査の注意）。タイルが持つ data-claim-* を読む。答えは手で書いた。
// 月：2025/11 の全部と前年同曜日（2024/11/2〜12/1）。「朝」を選ぶと、両側の集まりに morning が入る。年：2024 年と 2023 年、暦の差。
import { describe, expect, it } from "vitest";
import { MonthReview } from "../../src/ui/MonthReview";
import { YearReview } from "../../src/ui/YearReview";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { MONTH, monthRows, STATION, yearRows } from "../support/stage2Examples";

const noop = () => undefined;
const keys = (b: HTMLElement) =>
  [...b.querySelectorAll<HTMLElement>(".month-tile[data-claim-diff]")].map((t) => `${t.dataset.claimValue}｜${t.dataset.claimDiff}`).join("\n");
const monthProps = { store: storeWith(FIXED, monthRows(null)), station: STATION, month: MONTH, today: "2026-12-13", onClose: noop };
const click = (label: string) => (b: HTMLElement) => [...b.querySelectorAll("button")].find((x) => x.textContent?.trim() === label)!.click();

describe("雨のタイルが受け取った鍵（親の側）", () => {
  it("月の全部：今年の集まりと、前年同曜日の相手を持つ差", () =>
    expect(renderPart(MonthReview, monthProps, null, keys)).toBe(
      "v3|47893|rain|month|2025-11-01..2025-11-30|||value|||period.rainTotal@1|pair.weekday@1｜v3|47893|rain|month|2025-11-01..2025-11-30|||diff|2024-11-02..2024-12-01|||sameWeekday|period.rainTotal@1|pair.weekday@1",
    ));
  it("月で「朝」を選ぶと、値の鍵にも差の両側にも時間帯が入る（値の集まり／差の A／差の B の時間帯）", () => {
    // 長い文字は落ちたときの知らせで途中が切られるので、時間帯の欄だけを取り出して比べる。
    const bands = (b: HTMLElement) => {
      const t = b.querySelector<HTMLElement>(".month-tile[data-claim-diff]")!;
      const v = t.dataset.claimValue!.split("|");
      const d = t.dataset.claimDiff!.split("|");
      return `${v[6]}/${d[6]}/${d[10]}`;
    };
    expect(renderPart(MonthReview, monthProps, click("朝"), bands)).toBe("morning/morning/morning");
  });
  it("年：2024 年（2/29 を含む）と 2023 年の暦の差", () =>
    expect(renderPart(YearReview, { store: storeWith(FIXED, yearRows()), station: STATION, year: "2024", today: "2026-12-13", onClose: noop, onMonth: noop }, null, keys)).toBe(
      "v3|47893|rain|year|2024-01-01..2024-12-31|||value|||period.rainTotal@1|pair.calendar@1｜v3|47893|rain|year|2024-01-01..2024-12-31|||diff|2023-01-01..2023-12-31|||calendar|period.rainTotal@1|pair.calendar@1",
    ));
});
