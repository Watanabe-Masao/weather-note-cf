// 「この1か月の流れ」は観測した日だけで作る（12/14 渡辺さん b）。先の日を見ると前の 30 日に予報の日が入り、平均に予報が混ざっていた。
// 答えは手で書いた：前の 30 日のうち 28 日が観測で最高 20.0、後ろ 2 日が予報で最高 30.0 → 平均は 20.0（予報を混ぜると 20.7）。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { type ObservedRow, observedRows } from "../../shared/facts";
import { trendOf } from "../../shared/insights/month";
import { dayMonth } from "../support/insightText";
import type { DayInput } from "../../shared/insights/types";
import type { WeatherRow } from "../../shared/types";

const R = (date: string, type: "actual" | "forecast", max: number) => ({ date, n: +date.slice(8), type, provider: "JMA", raw: {}, quality: {}, max, min: 10 }) as unknown as WeatherRow;
const DATE = "2026-12-16";
const before = Array.from({ length: 30 }, (_, i) => {
  const d = addDays(DATE, i - 30);
  return d > "2026-12-13" ? R(d, "forecast", 30) : R(d, "actual", 20);
});
const trend = (b: WeatherRow[], min = 18) =>
  dayMonth({ date: DATE, today: "2026-12-13", row: R(DATE, "forecast", 21), prev: null, next: null, prevWeek: null, nextWeek: null, before: b, after: [] } as unknown as DayInput).find((i) => i.kind === "day.trend")?.text ?? `（無い：${min}）`;

describe("この1か月の流れは観測した日だけ（12/14 渡辺さん b）", () => {
  it("前の 30 日の後ろ 2 日が予報でも、平均は観測の 28 日の 20.0℃", () => {
    expect(trend(before).match(/平均は([\d.]+)℃/)?.[1]).toBe("20.0");
  });
  it("観測した日が要る日数に足りなければ、流れの文を出さない（予報の日で埋めない）", () => {
    const fewObs = before.map((r, i) => (i < 20 ? R(r.date, "forecast", 20) : r));
    expect(trend(fewObs).startsWith("（無い")).toBe(true);
  });
  it("観測の行だけを残す：予報の 2 日が落ち、並びは変わらない", () => {
    expect(observedRows(before).map((r) => r.date)).toEqual(before.slice(0, 28).map((r) => r.date));
  });
  // 型の検査（npm run typecheck）が見る。予報の混ざりうる行を渡せるようになると、下の @ts-expect-error が要らなくなって落ちる。動かしはしない。
  it("予報の混ざりうる行は、型が合わず渡せない", () => {
    const wrong = (mixed: WeatherRow[], forecast: WeatherRow & { type: "forecast" }) => {
      // @ts-expect-error 観測か予報か分からない並び
      trendOf(mixed, 21, DATE);
      // @ts-expect-error 予報の行
      trendOf([forecast], 21, DATE);
      // @ts-expect-error 分からない行を観測の行と呼ぶ
      const one: ObservedRow | undefined = mixed[0];
      return one;
    };
    expect(typeof wrong).toBe("function");
  });
});
