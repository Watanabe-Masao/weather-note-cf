// @vitest-environment jsdom
// 月の概要の雨は、計画と計画の日ごとの入力から 1 回だけ作った答えを読む（月・年の雨の実装計画 PR 3、R13・R14・R15）。
// 親（MonthReview）を描き、実際の操作（曜日で選ぶ・朝を選ぶ・全に戻す）を通して、タイルの鍵と値、表の行、AI に渡す数を見る。
// 入力：2025/11（stage2Examples の monthRows）。今年は 0・7・14・21・28 日目（11/1・8・15・22・29、どれも土曜）だけ 12.5mm、
// 前年同曜日は 0・5・10…日目だけ 8.0mm。土曜だけを選ぶと、今年 62.5mm、前年同曜日（2024/11/2・9・16・23・30）は 11/2 だけ 8.0mm。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { flushSync } from "react-dom";
import type { WeatherRow } from "../../shared/types";
import { reviewWireOf } from "../../src/monthWire";
import { MonthReview } from "../../src/ui/MonthReview";
import { capture } from "../support/t35";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { day, MONTH, MONTH_DAYS, monthRows, STATION } from "../support/stage2Examples";

const noop = () => undefined;
const props = (rows: Record<string, WeatherRow>) => ({ store: storeWith(FIXED, rows), station: STATION, month: MONTH, today: "2026-12-13", onClose: noop });
const press = (...labels: string[]) => (b: HTMLElement) => {
  for (const l of labels) flushSync(() => [...b.querySelectorAll("button")].find((x) => x.textContent?.trim() === l)!.click());
};
const tile = (b: HTMLElement) => b.querySelector<HTMLElement>(".month-tile[data-claim-diff]")!;
/** 鍵の文字の欄（v3|地点|項目|粒度|範囲|日々|帯|側|相手の範囲|相手の日々|相手の帯|比べ方|定義|決まり）から、選んだ日々と帯を取り出す。 */
const keyParts = (b: HTMLElement) => {
  const v = tile(b).dataset.claimValue!.split("|");
  const d = tile(b).dataset.claimDiff!.split("|");
  return `${v[5]}/${v[6]}/${d[9]}/${d[10]}`;
};

describe("月の親の操作と雨の鍵（R13）", () => {
  const rows = monthRows(null);
  it("土曜だけを選ぶ：今年は 11/1・8・15・22・29、相手は前年同曜日の 2024/11/2・9・16・23・30（間の日を予定に入れない）", () =>
    expect(renderPart(MonthReview, props(rows), press("土"), keyParts)).toBe(
      "2025-11-01,2025-11-08,2025-11-15,2025-11-22,2025-11-29//2024-11-02,2024-11-09,2024-11-16,2024-11-23,2024-11-30/",
    ));
  it("土曜に朝を重ねる：両側の鍵に朝が入る", () => expect(renderPart(MonthReview, props(rows), press("土", "朝"), keyParts).endsWith("/morning")).toBe(true));
  it("全に戻すと、選んだ日々が鍵から消える（古い鍵が残らない）", () => expect(renderPart(MonthReview, props(rows), press("土", "全"), keyParts)).toBe("///"));
});

describe("タイル・表・AI に渡す数が同じ雨の答え（R14・R15）", () => {
  it("土曜だけ：タイルの値は 62.5mm、前年との差は +54.5mm", () => {
    const t = renderPart(MonthReview, props(monthRows(null)), press("土"), (b) => tile(b).textContent ?? "");
    expect([t.includes("62.5"), t.includes("+54.5")]).toEqual([true, true]);
  });
  it("実測 0mm の月は確定の 0.0、欠けのある 0mm の月は「—」（下限 0 を雨なしと言わない）", () => {
    const zero = Object.fromEntries(Object.entries(monthRows(null)).map(([d, r]) => [d, { ...r, rain: 0 }]));
    const gap = { ...zero, "2025-11-08": day("2025-11-08", "actual", 18, 10, null as never) };
    const value = (b: HTMLElement) => (tile(b).querySelector(".month-tile-value, .tile-value, b")?.textContent ?? tile(b).textContent ?? "").trim();
    const z = renderPart(MonthReview, props(zero), null, value);
    const g = renderPart(MonthReview, props(gap), null, value);
    expect([z.includes("0.0"), g.includes("0.0")]).toEqual([true, false]);
  });
  it("AI に渡す雨（全日・選ばないとき）は、タイルの差と同じ組（29 組・62.5 対 48.0 ではなく、組でそろえた値）", () => {
    // 11/8 の雨が無い月。AI に渡す数は、ReviewTrial に渡ったもの（照合の口）を読む。
    const { tapped } = capture(() => renderPart(MonthReview, props(monthRows("2025-11-08")), null));
    const wire = tapped.find((t) => t.site === "month.reviewTrial")?.value as ReturnType<typeof reviewWireOf>;
    const diff = tapped.find((t) => t.site === "month.rainTile.diff")?.value as { conds: { pairs?: number; pairA?: number; pairB?: number } };
    const pair = wire?.rain && "pair" in wire.rain ? wire.rain.pair : null;
    expect(pair ? `${pair.days}/${pair.of}/${pair.a}/${pair.b}` : "組なし").toBe(`${diff.conds.pairs}/30/${diff.conds.pairA}/${diff.conds.pairB}`);
  });
  it("AI に渡す雨：欠けのある 0mm（下限 0）は送らない", () => {
    const zero = Object.fromEntries(Object.entries(monthRows(null)).map(([d, r]) => [d, { ...r, rain: 0 }]));
    const gap = { ...zero, "2025-11-08": day("2025-11-08", "actual", 18, 10, null as never) };
    const { tapped } = capture(() => renderPart(MonthReview, props(gap), null));
    const wire = tapped.find((t) => t.site === "month.reviewTrial")?.value as ReturnType<typeof reviewWireOf>;
    expect(wire?.rain).toBe(undefined);
  });
});

describe("雨は 1 回だけ数える（R21）", () => {
  it("月の画面の雨の値は、雨の入口の答えと同じ（選んだ日 30 日、11/8 の雨が無い：下限 50.0）", () => {
    const { tapped } = capture(() => renderPart(MonthReview, props(monthRows("2025-11-08")), null));
    const a = tapped.find((t) => t.site === "month.rainTile.a")?.value as { value: { v: number; kind: string } };
    expect([a.value.v, a.value.kind, MONTH_DAYS.length]).toEqual([50, "lower", 30]);
  });
});

describe("読み込み中の日がある月（雨の入口の入力の読み込み中）", () => {
  it("1 日でも読み込み中なら、雨の今年の値は「読み込み中」、差も読み込み中", () => {
    const store = storeWith(FIXED, monthRows(null), {}, { days: { "2025-11-10": "empty" } });
    const { tapped } = capture(() => renderPart(MonthReview, { store, station: STATION, month: MONTH, today: "2026-12-13", onClose: noop }, null));
    const why = (site: string) => (tapped.find((t) => t.site === site)?.value as { value: { why?: string } } | undefined)?.value.why ?? "（無い）";
    expect(`${why("month.rainTile.a")}/${why("month.rainTile.diff")}`).toBe("loading/loading");
  });
});
