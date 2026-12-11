// 共通の作り手が「観測か予報か（type）・どこの値か（provider）」を毎回書かせるか（12/12 決定 3）。
// 型の確かめ：@ts-expect-error の行が「誤りにならない」と typecheck が落ちる（既定が入った・欄が任意になった）。
// 実行の確かめ：型をすり抜けた呼び方（as・JS）でも row() が止まる。
import { describe, expect, it } from "vitest";
import { hours, row } from "../support/weather";

const D = "2026-12-12";

describe("共通の作り手：type・provider に既定が無い", () => {
  it("型：書かないと型の誤りになる", () => {
    // @ts-expect-error type・provider なし
    expect(() => row({ date: D, n: 12 })).toThrow();
    // @ts-expect-error provider なし
    expect(() => row({ date: D, n: 12, type: "actual" })).toThrow();
    // @ts-expect-error type なし
    expect(() => row({ date: D, n: 12, provider: "JMA" })).toThrow();
    // @ts-expect-error 型の外の type
    expect(() => row({ date: D, n: 12, type: "obs", provider: "JMA" })).toThrow();
    // @ts-expect-error hours の base に provider なし（Omit で必須が消えた穴の再発を見張る）
    expect(() => hours(D, { type: "forecast" })).toThrow();
    // @ts-expect-error hours の base に type なし
    expect(() => hours(D, { provider: "Open-Meteo" })).toThrow();
  });

  it("実行：型をすり抜けても止まり、空の provider も止まる", () => {
    const loose = row as (s: unknown) => unknown;
    expect(() => loose({ date: D, n: 12 })).toThrow(/type/);
    expect(() => loose({ date: D, n: 12, type: "actual", provider: "" })).toThrow(/provider/);
  });

  it("書いたものがそのまま入り、ほかの欄は勝手に足さない", () => {
    const r = row({ date: D, n: 12, type: "forecast", provider: "Open-Meteo", temp_max: 15 });
    expect(r).toMatchObject({ type: "forecast", provider: "Open-Meteo", temp_max: 15 });
    expect(r).not.toHaveProperty("provisional");
    const hs = hours(D, { type: "actual", provider: "JMA" }, (n) => ({ temp: n }));
    expect(hs).toHaveLength(24);
    expect(hs.every((h) => h.type === "actual" && h.provider === "JMA")).toBe(true);
  });
});
