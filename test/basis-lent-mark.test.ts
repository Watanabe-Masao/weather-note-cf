// 根拠の表の日射の列：観測の時間に予報から借りた日射が入っていれば印を出す（DS-01、計画 3.7「今の推定・表示」。12/4）。
import { describe, expect, it } from "vitest";
import { hasLent } from "../src/beta/lent";
import type { WeatherRow } from "../shared/types";

const hour = (n: number, over: Partial<WeatherRow> = {}): WeatherRow => ({ date: "2026-11-10", n, type: "actual", provider: "AMeDAS", raw: {}, quality: {}, temp: 15, ...over });

describe("根拠の表：借りた日射の印（hasLent）", () => {
  it("観測の時間に予報から借りた日射があれば印", () => {
    expect(hasLent([hour(10, { solar: 300, origin: { solar: "forecast" } }), hour(11, { radiation: 1.2 })], "solar")).toBe(true);
  });
  it("測った日射だけ・予報の時間だけなら印は無い", () => {
    expect(hasLent([hour(10, { radiation: 1.2 })], "solar")).toBe(false);
    expect(hasLent([hour(10, { type: "forecast", solar: 300 })], "solar")).toBe(false);
  });
});
