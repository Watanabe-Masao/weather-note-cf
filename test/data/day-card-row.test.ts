// 月の「日ごと」の日のカードの 1 行（src/ui/MonthReview.tsx の dayCardRow）。12/13 段1 の完了審査 F-05：
// 資料不足（気象庁の表の「]」）の値は「]」を添えて出し、差は出さない（DS-10。比べる表・グラフの読み取りの表と同じ）。
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { dayCardRow } from "../../src/ui/month/MonthDayCard";
import { insufficient } from "../support/weather";

const row = (o: Partial<WeatherRow> = {}) => ({ date: "2026-11-06", n: 6, type: "actual", provider: "JMA", raw: {}, quality: {}, max: 20.4, min: 10, rain: 3, ...o }) as WeatherRow;
const cells = (a: WeatherRow | null, b: WeatherRow | null, key = "max", unit = "℃") => {
  const r = dayCardRow("最高", key, unit, "red", a, b);
  return `${r.a}｜${r.b}｜${renderToStaticMarkup(createElement(Fragment, null, r.diff))}`;
};

describe("日のカード：資料不足", () => {
  it("この月の側が資料不足：値に「]」、差は出さない", () => {
    expect(cells(insufficient(row(), "max"), row({ max: 18.1 }))).toBe("20.4]｜18.1｜");
  });
  it("前年の側が資料不足：値に「]」、差は出さない", () => {
    expect(cells(row(), insufficient(row({ max: 18.1 }), "max"))).toBe("20.4｜18.1]｜");
  });
  it("ほかの項目の資料不足は、この項目に響かない", () => {
    expect(cells(insufficient(row(), "min"), row({ max: 18.1 }))).toBe("20.4｜18.1｜+2.3");
  });
});

describe("日のカード：ふつう", () => {
  it("両方に値：差を出す", () => {
    expect(cells(row(), row({ max: 18.1 }))).toBe("20.4｜18.1｜+2.3");
  });
  it("片方に値が無い：「—」", () => {
    expect(cells(row(), null)).toBe("20.4｜—｜");
  });
});
