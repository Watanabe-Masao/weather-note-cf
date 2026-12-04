// 正本の判定は入力を書き換えない（外部レビュー第8回 R8-03）。
// 段階3の差分の試験（#774 で外した）は、答えのほかに「入力を書き換えないか」も前の実装と比べていた（R7-06）。前の実装の写しは
// 戻さず、変化がある代表の場面で、入力を深く凍らせて渡し、呼んだあとも前の写しと同じであることを直接確かめる。
// 見るのは値・raw・quality・origin・unpublished・取得元ごとの時刻まで（凍らせた物を書き換えると、モジュールは strict なので投げる）。
// 変化が無いときに同じ参照を返すことは authority.test.ts の代表例で見ている。
import { describe, expect, it } from "vitest";
import { decideDay, decideHours, fillFrom } from "../../src/data/authority";
import type { DayRecord, HourRecord } from "../../src/data/db";
import type { WeatherRow } from "../../shared/types";

const DATE = "2026-11-10";
function deepFreeze<T>(x: T): T {
  if (x && typeof x === "object" && !Object.isFrozen(x)) {
    Object.freeze(x);
    for (const v of Object.values(x as Record<string, unknown>)) deepFreeze(v);
  }
  return x;
}
/** 凍らせた入力で呼び、呼ぶ前の写しと比べる。 */
function untouched<A extends unknown[], R>(f: (...a: A) => R, ...args: A): R {
  const before = structuredClone(args);
  const out = f(...(args.map((a) => deepFreeze(a)) as A));
  expect(args).toEqual(before);
  return out;
}

const hr = (n: number, over: Partial<WeatherRow> = {}): WeatherRow => ({ date: DATE, n, type: "actual", provider: "JMA", raw: {}, quality: {}, ...over });
const hours = (rows: WeatherRow[], t: number, source: HourRecord["source"], over: Partial<HourRecord> = {}): HourRecord => ({ key: `47893/${DATE}`, station: "47893", date: DATE, rows, kind: "variable", source, savedAt: t, fetchedAt: t, ...over });
const day = (row: WeatherRow | null, t: number, source: DayRecord["source"], over: Partial<DayRecord> = {}): DayRecord => ({ key: `47893/${DATE}`, station: "47893", date: DATE, row, kind: "variable", source, savedAt: t, fetchedAt: t, ...over });

describe("正本の判定は入力を書き換えない（R8-03）", () => {
  it("decideHours：未公表の欄が新しい写しで埋まる・予報の日射と天気の組を借りる・取得元ごとの時刻が増える", () => {
    const old = hours([hr(9, { temp: null, raw: { temp: "" }, quality: { temp: "missing" }, unpublished: ["temp"], weather: null })], 100, "jma", { fetchedAtByOrigin: { jma: 100 } });
    const next = hours([hr(9, { temp: 12, raw: { temp: "12.0" }, quality: { temp: "normal" }, unpublished: [] })], 200, "jma", { fetchedAtByOrigin: { jma: 200 } });
    const a = untouched(decideHours, old, next);
    expect(a.rows[0].temp).toBe(12);
    const fc = hours([{ ...hr(9), type: "forecast", provider: "OM", solar: 300, weather: "曇り", weatherCode: 3 }], 300, "forecast");
    const b = untouched(decideHours, a, fc);
    expect(b.rows[0].weather).toBe("曇り");
  });

  it("decideHours：暫定の × の行が予報の上に来る（R8-01 の道）・観測の天気が来る", () => {
    const fc = hours([{ ...hr(9), type: "forecast", provider: "OM", weather: "曇り", weatherCode: 3 }], 100, "forecast");
    const jma = hours([hr(9, { weather: null, raw: { weather: "×" }, unpublished: [] })], 200, "jma");
    const out = untouched(decideHours, untouched(decideHours, undefined, fc), jma);
    const observed = hours([hr(9, { weather: "晴れ", raw: { weather: "晴れ" } })], 300, "jma");
    expect(untouched(decideHours, out, observed).rows[0].weather).toBe("晴れ");
  });

  it("decideDay：暫定から確定に移る・速報の欄を確定の写しで置き換える", () => {
    const recent = day({ ...hr(1), n: 10, provider: "JMA-recent", temp: 15, max: 20, raw: { temp: "15" }, quality: { temp: "normal" }, unpublished: ["sun"], sun: null }, 100, "recent", { fetchedAtByOrigin: { amedas: 100 } });
    const fixed = day({ ...hr(1), n: 10, temp: 15.2, max: 20.1, sun: 5, dayWeather: "晴", raw: { temp: "15.2", sun: "5.0" }, quality: { temp: "normal", sun: "normal" }, unpublished: [] }, 200, "jma", { kind: "fixed", fetchedAtByOrigin: { "jma-fixed": 200 } });
    const out = untouched(decideDay, recent, fixed);
    expect(out.row?.temp).toBe(15.2);
  });

  it("fillFrom：欠けを下の取得元で埋める・新しい予報で借りた値を新しくする", () => {
    const base = hr(9, { temp: null, raw: { temp: "" }, quality: { temp: "missing" }, unpublished: ["temp"], solar: 100, origin: { solar: "forecast" } });
    const fill = hr(9, { provider: "JMA-amedas", temp: 11, raw: { temp: "11" }, quality: { temp: "normal" } });
    const out = untouched(fillFrom, base, "jma", fill, "amedas", undefined);
    expect(out.temp).toBe(11);
    const fc = { ...hr(9), type: "forecast" as const, provider: "OM", solar: 400 };
    const out2 = untouched(fillFrom, base, "jma", fc, "forecast", new Set(["forecast"] as const));
    expect(out2.solar).toBe(400);
  });
});
