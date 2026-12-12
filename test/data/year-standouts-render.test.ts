// 年の概要の目立った日（src/ui/YearReview.tsx の YearStandouts）を描いて確かめる（12/13 段1 の完了審査 U-01、J1 案 1。板 A の 4 つ）：
// 同じ値の 2 日なら別の日付のボタンが 2 つ、3 日以上なら総日数、ボタンはそれぞれの月の概要を開く、欠けた日があれば取得の範囲。
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { standoutsOf } from "../../src/monthReport";
import { YearStandouts } from "../../src/ui/YearReview";
import { row } from "../support/weather";

const day = (date: string, max: number | null) => row({ date, n: +date.slice(8), type: "actual", provider: "JMA", max, min: 5, rain: 0 });
const of = (rs: (WeatherRow | null)[], ds: string[]) => standoutsOf(rs, ds).filter((x) => x.label === "いちばん暑い日").map((x) => ({ ...x, color: "#000" }));
const text = (el: ReactElement) => renderToStaticMarkup(el).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
/** 描いた木からボタンを集める（押したときに開く月を確かめるため。DOM を使わずに onClick を呼ぶ）。 */
const buttons = (node: ReactNode): { label: string; click: () => void }[] => {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(buttons);
  const el = node as ReactElement<{ children?: ReactNode; onClick?: () => void; "aria-label"?: string }>;
  if (typeof el.type === "function") return buttons((el.type as (p: unknown) => ReactNode)(el.props));
  const own = el.type === "button" && el.props.onClick ? [{ label: el.props["aria-label"] ?? "", click: el.props.onClick }] : [];
  return [...own, ...buttons(el.props.children)];
};

describe("年の目立った日：同じ値の日", () => {
  const ds = ["2026-07-30", "2026-08-12", "2026-09-01"];
  it("同じ値の 2 日なら、別の日付のボタンが 2 つ。押すとそれぞれの月の概要（7 月・8 月）", () => {
    const opened: string[] = [];
    const el = createElement(YearStandouts, { standouts: of([day(ds[0], 36.2), day(ds[1], 36.2), day(ds[2], 33)], ds), loading: false, onMonth: (m) => opened.push(m) });
    const bs = buttons(el);
    expect(bs.map((b) => b.label)).toEqual(["7/30（7月の概要を開く）", "8/12（8月の概要を開く）"]);
    bs.forEach((b) => b.click());
    expect(opened).toEqual(["2026-07", "2026-08"]);
  });
  it("同じ値の 3 日なら、ボタン 2 つと「など 3日」", () => {
    const el = createElement(YearStandouts, { standouts: of(ds.map((d) => day(d, 36.2)), ds), loading: false, onMonth: () => {} });
    expect(buttons(el)).toHaveLength(2);
    expect(text(el)).toBe("いちばん暑い日 最高 36.2℃ 7/30 8/12 など 3日");
  });
});

describe("年の目立った日：欠けと読み込み中", () => {
  const ds = ["2026-07-30", "2026-08-12", "2026-09-01"];
  it("欠けた日があれば「取れた 2日の中で」", () => {
    expect(text(createElement(YearStandouts, { standouts: of([day(ds[0], 36.2), null, day(ds[2], 33)], ds), loading: false, onMonth: () => {} }))).toBe("いちばん暑い日 最高 36.2℃ 7/30 取れた 2日の中で");
  });
  it("読み込み中は出さない", () => {
    expect(text(createElement(YearStandouts, { standouts: of(ds.map((d) => day(d, 36.2)), ds), loading: true, onMonth: () => {} }))).toBe("目立った日は、読み込みがそろってから出します。");
  });
});
