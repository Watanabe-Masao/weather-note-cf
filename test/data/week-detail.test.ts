// 曜日のページ（統計の相談 12/9 渡辺さん）：「いちばん高い・多いのは〇曜」の文は言わない。数と棒は出す。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { WeekDetail } from "../../src/ui/MonthReview";

const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const row = (d: string) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 10 + (+d.slice(8) % 7), min: 5, rain: 0, sun: 7 }) as WeatherRow;

describe("曜日のページ", () => {
  it("曜日の順位の文を出さない（曜日は天気に意味の無い区切り）。曜日ごとの数は出す", () => {
    const html = renderToStaticMarkup(createElement(WeekDetail, { store: null, station: "47893", days, rows: days.map(row), rowsB: days.map(() => null), picked: new Set<string>() }));
    const t = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(t).not.toMatch(/いちばん(高い|低い|多い|少ない)のは/);
    expect(t).toContain("太い塗りの棒はこの月");
    expect(t).toMatch(/月 .*1[0-6]\.0/);
  });
});
