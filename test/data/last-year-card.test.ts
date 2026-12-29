// 去年のこの時期と比べる札（src/ui/todayAnswer/lastYearCard.tsx、12/19 統合審査の段 C）：一言は言葉の層の head・word・tail、
// 図は主張の窓・端の日・今日の値をそのまま描く、今日の最高は今日のページの最高の札と同じ行の同じ値、予報は白抜きの点、
// 横の軸は去年の日付（R-05）、読み込み中・去年の窓が欠けたら出さない。
import { tickWidth } from "../../src/ui/figures/figures";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { lastYearDates } from "../../shared/claims/lastYearMax";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../../src/data/store";
import { fakeStore } from "../support/store";
import { num } from "../../src/design/format";
import { LastYearTile, lastYearCardOf } from "../../src/ui/todayAnswer/lastYearCard";
import { day, STATION } from "../support/stage2Examples";
import { todayText } from "../support/todayText";

const T = "2026-12-19";
const FETCHED = Date.parse("2026-12-19T00:00:00Z");
/** 去年の窓：いちばん低い 12.0（12/4 ほか）、いちばん高い 15.0。 */
const LAST = new Map(lastYearDates(T).map((d, i) => [d, day(d, "actual", 12 + (i % 7) * 0.5, 4, 0)] as const));
const obs = (n: number, temp: number) => ({ ...day(T, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
function storeOf(today: WeatherRow | null, o: { hours?: WeatherRow[]; drop?: string; empty?: string } = {}): WeatherStore {
  const days: Record<string, WeatherRow | null> = Object.fromEntries(LAST);
  if (o.drop) days[o.drop] = null;
  days[T] = today;
  return fakeStore({ days, states: o.empty ? { [o.empty]: "empty" } : {}, other: "ready", kind: "fixed", fetchedAt: FETCHED, hours: { [T]: o.hours ?? [] } });
}
const card = (row: WeatherRow | null, o?: Parameters<typeof storeOf>[1]) => lastYearCardOf(storeOf(row, o), STATION, T);
const html = (row: WeatherRow, o?: Parameters<typeof storeOf>[1]) => {
  const s = card(row, o);
  if (!s) throw new Error("no card");
  return { s, h: renderToStaticMarkup(createElement(LastYearTile, { c: s.c, result: s.result })) };
};

describe("去年のこの時期と比べる札", () => {
  it("図の説明は、図の左の端より外へ出ない（12/29。幅 320 で左の 1 字が切れていた。試験の図の幅 160 でも同じ）", () => {
    const { h } = html(day(T, "actual", 11.5, 4, 0));
    const x = Number(/<text x="([^"]+)" y="12" text-anchor="end"[^>]*>去年のこの時期の毎日の最高気温</.exec(h)![1]);
    expect(x - tickWidth("去年のこの時期の毎日の最高気温")).toBeGreaterThanOrEqual(0);
  });
  it("確定 11.5℃：見出しは「最高気温」、一言は「低い」だけ太字、図は去年の線・いちばん低い線・塗りの今日、軸は去年の日付", () => {
    const { s, h } = html(day(T, "actual", 11.5, 4, 0));
    expect(s.result.text).toBe("今日の最高気温は、去年のこの時期のどの日よりも低い");
    expect(h).toContain(">最高気温　去年のこの時期と<");
    expect(h).toContain(">今日<"); // 今日の点は去年の時間の軸の外の列
    expect(h).toContain(">0.5℃</tspan><tspan style=\"fill:var(--ink-primary)\"> 低い<");
    expect(h).toContain("去年のこの時期のどの日<span class=\"ly-keep\">よりも<b>低い</b></span>");
    expect(h).toContain('data-mark="end"');
    expect(h.match(/data-mark="end-day"/g)).toHaveLength(1); // 輪は名前を付ける端の日だけ
    expect(h).toContain('data-mark="range"');
    expect(h).toMatch(/data-mark="today"[^>]*fill="(?!var\(--surface-raised\))/);
    expect(h).toContain(">去年 12/4<");
    expect(h).toContain(">12/19<");
    expect(h).not.toMatch(/<rect[^>]*fill="var\(--data/); // 気温は棒にしない
    expect(h).toContain(">1/3<");
    expect(h).toContain("今日 11.5℃・去年 12/4〜1/3 でいちばん低い 12.0℃（12/4 ほか 4 日）");
    expect(h).toContain(">観測<");
  });
  it("予報 16.0℃（ここまで 10.0℃）：白抜きの点線の今日、「高くなる予報」、札は予報", () => {
    const { s, h } = html(day(T, "forecast", 16, 8, 0), { hours: [obs(9, 10)] });
    expect(s.result.text).toBe("今日の最高気温は、去年のこの時期のどの日よりも高くなる予報");
    expect(h).toMatch(/data-mark="today"[^>]*fill="var\(--surface-raised\)"/);
    expect(h).toContain(">予報<");
  });
  it("予報 11.0℃ でも、ここまでの観測 12.4℃ が去年のいちばん低い値以上なら出さない（R-01）", () => {
    expect(card(day(T, "forecast", 11, 4, 0), { hours: [obs(9, 12.4)] })).toBeNull();
    expect(card(day(T, "forecast", 11, 4, 0), { hours: [obs(9, 11.8)] })!.result.text).toMatch(/低くなる予報$/);
  });
  it("予報 17.0℃・ここまで 15.2℃：「すでに」、今日の点はここまでの値（塗り）", () => {
    const { s, h } = html(day(T, "forecast", 17, 8, 0), { hours: [obs(9, 13), obs(12, 15.2)] });
    expect(s.result.text).toBe("今日の最高気温は、すでに去年のこの時期のどの日よりも高い");
    expect(h).toContain("今日 15.2℃");
    expect(h).toMatch(/data-mark="today"[^>]*fill="(?!var\(--surface-raised\))/);
  });
  it("同じ値・内側は出さない。読み込み中・去年の窓に行の無い日があれば出さない", () => {
    expect(card(day(T, "actual", 12, 4, 0))).toBeNull();
    expect(card(day(T, "actual", 13, 4, 0))).toBeNull();
    expect(card(day(T, "actual", 11.5, 4, 0), { empty: "2025-12-20" })).toBeNull();
    expect(card(day(T, "actual", 11.5, 4, 0), { drop: "2025-12-20" })).toBeNull();
    expect(card(null)).toBeNull();
  });
  it("今日のページの最高の札と同じ行・同じ値：予報・確定", () => {
    const b = day(addDays(T, -364), "actual", 14, 6, 0);
    for (const row of [day(T, "forecast", 16, 8, 0), day(T, "actual", 11.5, 4, 0)]) {
      const max = todayText(T, { row, state: "ready" }, { row: b, state: "ready" }).cards.find((x) => x.item === "max")!;
      expect(max.dots).toEqual([card(row)!.c.v, b.max]);
      expect(max.value).toBe(card(row)!.c.v.toFixed(1));
    }
  });
});
