// 共通の作り手が「観測か予報か（type）・どこの値か（provider）」を毎回書かせるか（12/12 決定 3）。
// 型の確かめ：@ts-expect-error の行が「誤りにならない」と typecheck が落ちる（既定が入った・欄が任意になった）。
// 実行の確かめ：型をすり抜けた呼び方（as・JS）でも row() が止まる。
import { describe, expect, it } from "vitest";
import { hours, row } from "../support/weather";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { FIXED, VARIABLE, fakeStore, storeWith } from "../support/store";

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

// 保存の層の偽物（test/support/store.ts）：状態・確定か・取った時刻・ほかの日の状態は既定を持たない（12/12 rd-1e）。
describe("保存の層の偽物の作り手：既定を持たない", () => {
  const r = row({ date: D, n: 12, type: "actual", provider: "JMA", max: 15 });
  it("型：kind・fetchedAt・other が無ければ型で止まる", () => {
    // @ts-expect-error kind なし
    expect(() => fakeStore({ days: {}, other: "ready", fetchedAt: 0 })).toThrow(/kind/);
    // @ts-expect-error fetchedAt なし
    expect(() => fakeStore({ days: {}, other: "ready", kind: "fixed" })).toThrow(/fetchedAt/);
    // @ts-expect-error other なし
    expect(() => fakeStore({ days: {}, kind: "fixed", fetchedAt: 0 })).toThrow(/other/);
  });
  it("書いた日は ready、ほかの日は other、状態の上書きは行を隠す。取った時刻が null なら持たない", () => {
    const s = fakeStore({ days: { [D]: r }, states: { "2026-11-02": "error" }, other: "empty", kind: "fixed", fetchedAt: 5 });
    expect(s.getDay("47893", D)).toMatchObject({ state: "ready", row: r, kind: "fixed", fetchedAt: 5 });
    expect(s.getDay("47893", "2026-11-02")).toMatchObject({ state: "error", row: null });
    expect(s.getDay("47893", "2026-11-03")).toMatchObject({ state: "empty", row: null });
    expect(fakeStore({ days: { [D]: r }, other: "ready", kind: "variable", fetchedAt: null }).getDay("47893", D)).not.toHaveProperty("fetchedAt");
  });
});

// 部品を描く試験の店（storeWith）も同じ作り手を通る（12/14 段2 の試験の見直し A：前は renderPart.ts に既定つきの 2 つ目の作り手があり、
// 画面の試験はいつも「確定・3 日後に取った」で、確定前の値の場面を通らなかった）。
describe("部品を描く試験の店：確定か・取った時刻は呼ぶ所で選ぶ", () => {
  const r = row({ date: D, n: 12, type: "actual", provider: "JMA", max: 15 });
  it("確定か・取った時刻・行の無い日を書かなければ止まる", () => {
    expect(() => storeWith({} as never, { [D]: r })).toThrow(/kind/);
    expect(() => storeWith({ kind: "fixed", other: "ready" } as never, { [D]: r })).toThrow(/fetchedAt/);
  });
  it("FIXED は確定・その日の 3 日後に取った、VARIABLE は確定前。状態の上書きと時間の値の状態も届く", () => {
    expect(storeWith(FIXED, { [D]: r }).getDay("47893", D)).toMatchObject({ state: "ready", kind: "fixed", fetchedAt: Date.parse("2026-12-15T15:00:00Z") });
    expect(storeWith(VARIABLE, { [D]: r }).getDay("47893", D)).toMatchObject({ state: "ready", kind: "variable" });
    expect(storeWith(FIXED, {}, {}, { days: { [D]: "error" } }).getDay("47893", D)).toMatchObject({ state: "error", row: null });
    expect(storeWith(FIXED, { [D]: r }, {}, { hourStates: { [D]: "error" } }).getHours("47893", D)).toMatchObject({ state: "error", rows: [] });
  });
  it("見張り：保存の層の偽物（日の値を返す getDay を持つ物）を作る所は test/support/store.ts だけ", () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const p = join(dir, f);
        return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
      });
    const others = files("test").map((f) => f.replace(/\\/g, "/")).filter((f) => !f.endsWith("test/support/store.ts") && /getDay\s*:\s*\(/.test(readFileSync(f, "utf8")));
    // 12/14 に今ある、その場で店を作る試験（一斉には書き換えない。直すときに storeWith・fakeStore へ寄せて、ここから外す。減る向きだけ）。
    const LEGACY = [
      "test/data/chart-readout-render.test.ts", "test/data/compare-render.test.ts", "test/data/day-glance-states.test.ts", "test/data/day-same-value.test.ts",
      "test/data/day-states.test.ts", "test/data/glance-rain-none.test.ts", "test/data/m6-break-ui.test.ts", "test/data/m6-pre.test.ts",
      "test/data/month-agg.test.ts", "test/data/month-day-loading.test.ts", "test/data/month-hours-loading.test.ts", "test/data/month-marks.test.ts",
      "test/data/month-report.test.ts", "test/data/year-counts.test.ts", "test/data/year-leap-pairs.test.ts",
    ];
    expect(others.filter((f) => !LEGACY.includes(f))).toEqual([]);
    expect(LEGACY.filter((f) => !others.includes(f)), "寄せた試験は一覧から外す").toEqual([]);
  });
});
