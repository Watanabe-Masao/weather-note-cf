// 12/13 の直しで、試験が届いていなかった句（段1 の再審査 B-R2-07 の N08・N19。板 B の試験 r2-untested-branches.test.ts を移した）。
// 期待は、コードの説明の文（決まり）から。台帳 D4・S7。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { minHoursFor } from "../../shared/availability";
import { SUN_BANDS } from "../../shared/timeBands";
import { sameWeekdayBack } from "../../shared/prevYear";
import { dailyRadiation, extremePartial } from "../../src/chartMetrics";
import { MonthReport } from "../../src/ui/month/MonthReport";
import { statsOf } from "../../src/monthStats";
import { fakeStore } from "../support/store";
import { row as wrow } from "../support/weather";

describe("N19：目視の時代の視程（3 時間ごとがそろい）には「取得できた範囲」を付けない", () => {
  const D = "2015-05-01";
  const hours = [3, 6, 9, 12, 15, 18, 21, 24].map((n) => wrow({ date: D, n, type: "actual", provider: "JMA", visibility: 15 }));
  it("この日の視程の要る回数は 20 より少ない（目視の時代）", () => expect(minHoursFor("visibility", D, 20)).toBeLessThan(20));
  it("8 回そろっていれば付けない", () => expect(extremePartial(hours, "visibility")).toBe(false));
});

describe("N08：時間帯を選んでいて、時間ごとの記録がこれから届く日がある間は、月のレポートの日数の文を出さない", () => {
  const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
  const daysB = days.map((d) => sameWeekdayBack(d));
  const row = (d: string) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 20, min: 12, rain: 0, sun: 7 }) as WeatherRow;
  const text = (hoursComing: boolean) => {
    // 時間帯で絞った日の値は時間ごとの記録から作る（月のレポートの日数は月の数と同じ入口で数える、12/20）。日照は 7〜20 時に 0.5 時間ずつ（7 時間）。
    const hours = Object.fromEntries([...days, ...daysB].map((d) => [d, Array.from({ length: 24 }, (_, i) => wrow({ date: d, n: i + 1, type: "actual", provider: "JMA", temp: 15, rain: 0, sun: i + 1 >= 7 && i + 1 <= 20 ? 0.5 : 0, humidity: 60, wind: 2, pressure: 1015 }))]));
    const store = fakeStore({ days: Object.fromEntries([...days, ...daysB].map((d) => [d, row(d)])), hours, other: "ready", kind: "fixed", fetchedAt: Date.parse("2026-12-05T00:00:00Z"), hoursComing });
    return renderToStaticMarkup(createElement(MonthReport, { station: "47893", days, daysB, parts: new Set(SUN_BANDS.map((p) => p.id)), mo: statsOf(store, "47893", days, new Set(SUN_BANDS.map((p) => p.id))), moB: statsOf(store, "47893", daysB, new Set(SUN_BANDS.map((p) => p.id))), picked: false, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown: null, store }))
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
  };
  // 長い画面の文に toContain を当てない（落ちたとき受け取った側が切られる。docs/test-quality.md 4 章）。あるか無いかだけを比べる。
  it("届く途中：出さない", () => {
    expect(text(true).includes("日照が6時間以上の日は")).toBe(false);
    expect(text(true).includes("読み込み中の日があるので")).toBe(true);
  });
  it("届いたあと：出す", () => expect(text(false)).toContain("選んだ時間帯の日照が6時間以上の日は 30日"));
});

// 12/13 段1 の再審査 B-R2-02：壊しても落ちなかった関数の句（RM21・RD09）に、固定の入力の試験を足す。

describe("RM21：台風の進路データが読めないときは、台風の日を出せないと言う", () => {
  const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
  const daysB = days.map((d) => sameWeekdayBack(d));
  const row = (d: string) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 20, min: 12, rain: 0, sun: 7 }) as WeatherRow;
  const text = (typhoonKnown: { none: boolean; record: null } | null) => {
    const store = fakeStore({ days: Object.fromEntries([...days, ...daysB].map((d) => [d, row(d)])), other: "ready", kind: "fixed", fetchedAt: Date.parse("2026-12-05T00:00:00Z") });
    return renderToStaticMarkup(createElement(MonthReport, { station: "47893", days, daysB, parts: null, mo: statsOf(store, "47893", days), moB: statsOf(store, "47893", daysB), picked: false, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown, store }))
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
  };
  const say = (t: string) => t.match(/台風の進路データが読めないため、台風の日は出せません。/)?.[0] ?? "（言わない）";
  it("読めない：言う", () => expect(say(text({ none: true, record: null }))).toBe("台風の進路データが読めないため、台風の日は出せません。"));
});

describe("RD09：実績の日の日射量が、予報から借りた値なら使わない（DS-01）", () => {
  const day = { date: "2026-11-10", n: 10, type: "actual", provider: "JMA", raw: {}, quality: {}, radiation: 12.3 } as WeatherRow;
  it("自分で測った値：使う", () => expect(dailyRadiation(day, null)).toBe(12.3));
  it("予報から借りた値で、時間の記録が無い：出さない", () => expect(dailyRadiation({ ...day, origin: { radiation: "forecast" } } as WeatherRow, null)).toBe(null));
});
