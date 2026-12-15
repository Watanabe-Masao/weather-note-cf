// @vitest-environment jsdom
// 年の概要の雨は、計画と計画の日ごとの入力から 1 回だけ作った答えを読む（月・年の雨の実装計画 1d、R09〜R12・R16・R18）。
// 親（YearReview）を描き、タイルの値と差、寄りの言葉の 2/29 の内訳を見る。2/29 の内訳は、演算が相手の無い日として使った値
// （PairDiff.only の v）から言う（前は店を読み直していた）。
// 入力：2024 年（うるう年）。どの日も雨 1mm、2/29 だけ 100mm。前年（2023）は 365 日とも 1mm。答えは手で書いた：
//   今年 365 + 100 = 465mm、前年 365mm、暦の差 +100mm（多め）。2/29 を除くと 365 対 365 で同じくらいなので、寄りの言葉に「2/29 に 100.0mm」を添える。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { YearReview } from "../../src/ui/YearReview";
import { capture } from "../support/t35";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";

const ST = "47893";
const span = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
const row = (d: string) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 14, min: 6, rain: d.endsWith("-02-29") ? 100 : 1, sun: 5 }) as unknown as WeatherRow;
const ALL = [...span("2023-01-01", "2023-12-31"), ...span("2024-01-01", "2024-12-31")];
const store = storeWith(FIXED, Object.fromEntries(ALL.map((d) => [d, row(d)])));
const noop = () => undefined;
const props = { store, station: ST, year: "2024", today: "2025-01-05", onClose: noop, onMonth: noop };
const text = () => renderPart(YearReview, props);

describe("年の親：雨は入口の 1 つの答えから（1d）", () => {
  it("タイルの雨の値は 465.0mm、暦の差は +100.0mm（主張の値）", () => {
    const got = capture(() => text()).tapped;
    const a = got.find((t) => t.site === "year.rainTile.a")?.value as { value: { v: number } } | undefined;
    const d = got.find((t) => t.site === "year.rainTile.diff")?.value as { value: { v: number } } | undefined;
    expect([a?.value.v, d?.value.v]).toEqual([465, 100]);
  });
  it("寄りの言葉の 2/29 の内訳は、演算が使った 2/29 の値（100.0mm）", () => expect(/雨は多め（2\/29 ?に ?([\d.]+)mm）/.exec(text())?.[1]).toBe("100.0"));
});
