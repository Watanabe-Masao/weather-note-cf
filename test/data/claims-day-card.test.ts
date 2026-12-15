// @vitest-environment jsdom
// 月の日ごとのカードが実際に使った日の主張の鍵（12/14 意味の鍵の独立審査 MK-04・T32）。前は地点が空で、帯の行も 1 日まるごとと同じ鍵だった。
// カードは見ている日（既定は月の最後の日 11/30）と、その前年同曜日（2024/12/1）の 2 つの主張を持つ。鍵は data-claim-day から拾う（画面には出さない）。
// 入力：日の行は 2025/11 の実例（stage2Examples）。11/30 の日の行の雨は 0、時間ごとの行は 8 時だけ 6mm（朝の帯の中）、ほかの時間は 0。
// 答えは手で書いた。
import { describe, expect, it } from "vitest";
import { flushSync } from "react-dom";
import type { WeatherRow } from "../../shared/types";
import { MonthReview } from "../../src/ui/MonthReview";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { MONTH, monthRows, STATION } from "../support/stage2Examples";

const noop = () => undefined;
const hourRows = (date: string, rainAt8: number) =>
  Array.from({ length: 24 }, (_, i) => ({ date, n: i + 1, type: "actual", provider: "JMA-amedas", raw: {}, quality: {}, temp: 12, rain: i + 1 === 8 ? rainAt8 : 0, sun: 0, humidity: 60, wind: 2, pressure: 1015 }) as unknown as WeatherRow);
const hours = { "2025-11-30": hourRows("2025-11-30", 6), "2024-12-01": hourRows("2024-12-01", 2) };
const props = (station = STATION) => ({ store: storeWith(FIXED, monthRows(null), hours), station, month: MONTH, today: "2026-12-13", onClose: noop });
// 押すたびに描き直す（次に押すボタンは、前に押したあとに出る）。
const press = (...labels: string[]) => (b: HTMLElement) => {
  for (const l of labels) flushSync(() => [...b.querySelectorAll("button")].find((x) => x.textContent?.trim() === l)!.click());
};
const card = (b: HTMLElement) => b.querySelector<HTMLElement>("[data-claim-day]")!;
const keys = (b: HTMLElement) => card(b).dataset.claimDay!.split(" ").join("\n");

describe("日ごとのカードの鍵（親の側）", () => {
  it("1 日まるごと・気温：見ている日と前年同曜日の最高・最低。地点つき", () =>
    expect(renderPart(MonthReview, props(), press("日ごと"), keys)).toBe(
      [
        "v3|47893|max|day|2025-11-30..2025-11-30|||value|||day.max@1|day.target@1",
        "v3|47893|max|day|2024-12-01..2024-12-01|||value|||day.max@1|day.target@1",
        "v3|47893|min|day|2025-11-30..2025-11-30|||value|||day.min@1|day.target@1",
        "v3|47893|min|day|2024-12-01..2024-12-01|||value|||day.min@1|day.target@1",
      ].join("\n"),
    ));
  it("朝・降水：両側の主張の鍵に朝の帯が入る（1 日まるごとの雨とは別の鍵）", () =>
    expect(renderPart(MonthReview, props(), press("朝", "日ごと", "降水"), keys)).toBe(
      ["v3|47893|rain|day|2025-11-30..2025-11-30||morning|value|||day.rain@1|band.complete@1+day.target@1", "v3|47893|rain|day|2024-12-01..2024-12-01||morning|value|||day.rain@1|band.complete@1+day.target@1"].join("\n"),
    ));
  it("朝・降水：カードの値は時間ごとの値から（今年 6.0、前年 2.0、差 +4.0。日の行の雨 0 ではない）", () =>
    expect(renderPart(MonthReview, props(), press("朝", "日ごと", "降水"), (b) => card(b).textContent ?? "")).toBe("日曜日11/30’24/12/1差降水mm6.02.0+4.0"));
  // 落ちたときの知らせは長い文字の途中を切るので、壊したときに見たい欄だけを短く取り出す試験も置く（欄の番号は鍵の書式 v2）。
  const field = (n: number) => (b: HTMLElement) => card(b).dataset.claimDay!.split(" ").map((k) => k.split("|")[n]).join(" ");
  const day = (b: HTMLElement) => field(4)(b).replace(/\d{4}-(\d\d-\d\d)\.\.\d{4}-\d\d-\d\d/g, "$1");
  it("欄：主張の日は、今年・前年・今年・前年（前年の側は前年の行から）", () => expect(renderPart(MonthReview, props(), press("日ごと"), day)).toBe("11-30 12-01 11-30 12-01"));
  it("欄：朝を選ぶと、両側の帯が morning", () => expect(renderPart(MonthReview, props(), press("朝", "日ごと", "降水"), field(6))).toBe("morning morning"));
  it("別の地点なら別の鍵（同じ値でも）", () =>
    expect(renderPart(MonthReview, props("44132"), press("日ごと"), (b) => card(b).dataset.claimDay!.split(" ")[0]!)).toBe("v3|44132|max|day|2025-11-30..2025-11-30|||value|||day.max@1|day.target@1"));
});
