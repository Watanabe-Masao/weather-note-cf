// 空気がよく乾いた日（計算は shared/dryAir.ts、判定は shared/claims/dryDay.ts）：線、実効湿度、欠け、予報。
import { describe, expect, it } from "vitest";
import { dryDayOf } from "../../shared/claims/dryDay";
import { DRY_LINES, dryAirOf, effectiveHumidityOf } from "../../shared/dryAir";
import type { WeatherRow } from "../../shared/types";
import { drySaid } from "../../shared/words/dryDay";
import { readSaid } from "../../shared/said";

const row = (o: Record<string, unknown>) => ({ date: "2026-11-26", n: 0, type: "actual", raw: {}, quality: {}, ...o }) as WeatherRow;
const past = (humidity: number | null, n: number = DRY_LINES.days) => Array.from({ length: n }, () => row({ humidity }));

describe("空気がよく乾いた日", () => {
  it("実効湿度は、その日が 3 割・前の日までが 7 割。同じ湿度が続けば、その湿度になる", () => {
    expect(effectiveHumidityOf([50, 50, 50])).toBeCloseTo(50, 9);
    expect(effectiveHumidityOf([80, 40])).toBeCloseTo(68, 9);
  });
  it("最小湿度 40 以下と実効湿度 60 以下の両方。片方だけでは言わない", () => {
    const is = (min: number, today: number, before: number) => dryDayOf(row({ humidity: today, humidityMin: min }), past(before)) !== null;
    expect(is(40, 60, 60)).toBe(true);
    expect(is(41, 60, 60)).toBe(false);
    expect(is(20, 45, 80)).toBe(false); // 前の日まで湿っていた：69.5%
  });
  it("その日か、前の日までの 10 日が 1 つでも欠ければ決めない（埋めない）", () => {
    const day = row({ humidity: 50, humidityMin: 30 });
    expect(dryAirOf(day, past(50))).not.toBeNull();
    expect(dryAirOf(day, [...past(50, 9), row({ humidity: null })])).toBeNull();
    expect(dryAirOf(day, past(50, 9))).toBeNull();
    expect(dryAirOf(row({ humidity: 50, humidityMin: null }), past(50))).toBeNull();
    expect(dryAirOf(row({ humidity: 50, humidityMin: 30, quality: { humidityMin: "insufficient" } }), past(50))).toBeNull();
    expect(dryAirOf(null, past(50))).toBeNull();
  });
  it("予報の日は見込みで言い、観測がそろった日は言い切る。注意報とは言わない", () => {
    const text = (type: string) => readSaid(drySaid(dryDayOf(row({ humidity: 50, humidityMin: 30, type }), past(50))!));
    expect([text("forecast"), text("actual")]).toEqual(["空気はよく乾く見込み", "空気はよく乾いた"]);
  });
});
