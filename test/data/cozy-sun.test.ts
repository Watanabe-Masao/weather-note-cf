// 風をよけられる日なたなら、ポカポカする昼過ぎ（shared/claims/cozySun.ts）：線・欠け・過ぎたかと予報。
import { describe, expect, it } from "vitest";
import { COZY_LINES, cozySunOf } from "../../shared/claims/cozySun";
import { feelReasonOf } from "../../shared/claims/feelReason";
import { readSaid } from "../../shared/said";
import type { WeatherRow } from "../../shared/types";
import { cozySaid, cozyWhenSaid } from "../../shared/words/cozySun";

const [BASE, DAY, ST] = ["2026-12-28", "2026-12-29", "47893"];
const hours = (date: string, over: (n: number) => Record<string, unknown> = () => ({})) =>
  Array.from({ length: 24 }, (_, i) => ({ date, n: i + 1, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 14, humidity: 50, wind: 6, rain: 0, sun: i > 6 && i < 17 ? 1 : 0, ...over(i + 1) }) as WeatherRow);
const cozy = (over?: (n: number) => Record<string, unknown>) => {
  const rows = hours(DAY, over);
  return cozySunOf(ST, rows, feelReasonOf(ST, DAY, hours(BASE), rows)!);
};

describe("風をよけられる日なた", () => {
  it("風が無ければ 25 以上、開けた日なたで 25 未満の、日の差す昼過ぎだけ", () => {
    expect(COZY_LINES).toEqual({ feel: 25, sun: 0.5 });
    expect(cozy()).toEqual({ from: 12, to: 15, over: true, forecast: false });
    // 寒くて届かない・開けた日なたでもう暖かい・日が差さない
    expect(cozy(() => ({ temp: 5 }))).toBeNull();
    expect(cozy(() => ({ temp: 24, wind: 1 }))).toBeNull();
    expect(cozy((n) => (n > 12 && n < 16 ? { sun: 0.4, temp: 20 } : {}))).toBeNull();
    expect(cozy((n) => (n > 12 && n < 16 ? { sun: 0.5, temp: 20 } : {}))).not.toBeNull();
  });
  it("昼過ぎの値が 1 つでも欠けたら言わない。ほかの時間帯の欠けは関係ない", () => {
    expect(cozy((n) => (n === 14 ? { wind: null } : {}))).toBeNull();
    expect(cozy((n) => (n === 20 ? { wind: null } : {}))).not.toBeNull();
  });
  it("予報なら「するかも」と見込み、過ぎたら「したかも」", () => {
    const text = (c: ReturnType<typeof cozy>) => [...cozySaid(c!), cozyWhenSaid(c!)].map(readSaid).join("");
    expect(text(cozy())).toBe("風をよけられる日なたなら、ポカポカしたかも昼過ぎ（12〜15時）");
    expect(text(cozy((n) => (n > 9 ? { type: "forecast", wind: 4 } : {})))).toBe("風をよけられる日なたなら、ポカポカするかも昼過ぎ（12〜15時）の見込み");
  });
});
