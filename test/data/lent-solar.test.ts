// 予報が観測の行に貸す日射は、観測に日射が無いときだけ（DS-01「予報は日射・天気だけを貸し、観測の値を埋めない」）。
// 気象庁の1時間ごとの表は日射を radiation（MJ/㎡）で持ち、予報は solar（W/m²）で持つ。欄の名前が違うので、前は気象庁の行に
// 予報の solar が入り、radiationOf（solar を先に見る）が測った日射の代わりに予報の値を出していた（12/4 の 3.7 の確かめで見つけた）。
import { describe, expect, it } from "vitest";
import { decideHours, fillFrom, type Origin } from "../../src/data/authority";
import type { HourRecord } from "../../src/data/db";
import { radiationOf } from "../../shared/feel";
import type { WeatherRow } from "../../shared/types";

const jma = (over: Partial<WeatherRow> = {}): WeatherRow => ({ date: "2026-11-10", n: 12, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, radiation: 1.8, ...over });
const amedas = (over: Partial<WeatherRow> = {}): WeatherRow => ({ date: "2026-11-10", n: 12, type: "actual", provider: "AMeDAS", raw: {}, quality: {}, temp: 15, ...over });
const fc = (over: Partial<WeatherRow> = {}): WeatherRow => ({ date: "2026-11-10", n: 12, type: "forecast", provider: "OM", raw: {}, quality: {}, solar: 200, ...over });
const MEASURED = 1.8 * (1e6 / 3600); // 500 W/m²

describe("測った日射（radiation）がある時間に、予報の日射（solar）を貸さない", () => {
  it("気象庁の行に測った日射があれば、予報の日射を貸さない", () => {
    const base = jma();
    const out = fillFrom(base, "jma", fc(), "forecast");
    expect(out).toBe(base); // 採る欄が無い：持っている行そのもの（貸してから外すのではない）
    expect(radiationOf(out)).toBeCloseTo(MEASURED);
  });

  it("日射がまだ出ていない（未公表）時間も貸さない", () => {
    const out = fillFrom(jma({ radiation: null, unpublished: ["radiation"] }), "jma", fc(), "forecast");
    expect(out.solar).toBeUndefined();
  });

  it("日射を測っていない速報の行には、今までどおり貸す", () => {
    const out = fillFrom(amedas(), "amedas", fc(), "forecast");
    expect(out.solar).toBe(200);
    expect((out.origin as Record<string, Origin>).solar).toBe("forecast");
  });

  it("予報の日射を借りている行に測った日射が来たら、借りた日射を外す", () => {
    const held = amedas({ solar: 200, origin: { solar: "forecast" } });
    const out = fillFrom(held, "amedas", jma(), "jma");
    expect(out.radiation).toBe(1.8);
    expect(out.solar).toBeUndefined();
    expect((out.origin as Record<string, Origin>).solar).toBeUndefined();
    expect(radiationOf(out)).toBeCloseTo(MEASURED);
  });

  it("すでに両方を持っている行（直す前に保存された行）は、次に合わせるときに借りた日射を外す", () => {
    const saved = jma({ solar: 200, origin: { solar: "forecast" } });
    const out = fillFrom(saved, "jma", fc({ solar: 300 }), "forecast", new Set<Origin>(["forecast"]));
    expect(out.solar).toBeUndefined();
    expect(radiationOf(out)).toBeCloseTo(MEASURED);
  });

  it("時間の記録で、届く順によらず測った日射が残る", () => {
    const rec = (rows: WeatherRow[], t: number, source: HourRecord["source"]): HourRecord => ({ key: "47893/2026-11-10", station: "47893", date: "2026-11-10", rows, kind: "variable", source, savedAt: t, fetchedAt: t });
    const a = decideHours(decideHours(undefined, rec([fc()], 100, "forecast")), rec([jma()], 200, "jma"));
    const b = decideHours(decideHours(undefined, rec([jma()], 100, "jma")), rec([fc()], 200, "forecast"));
    for (const h of [a, b]) {
      const r = h.rows.find((x) => x.n === 12)!;
      expect(r.solar).toBeUndefined();
      expect(radiationOf(r)).toBeCloseTo(MEASURED);
    }
  });
});

describe("外部レビュー（12/4 11:43）の反例：#752 の残り", () => {
  const rec = (rows: WeatherRow[], t: number, source: HourRecord["source"], over: Partial<HourRecord> = {}): HourRecord => ({ key: "47893/2026-11-10", station: "47893", date: "2026-11-10", rows, kind: "variable", source, savedAt: t, fetchedAt: t, ...over });
  const missing = (mark: string) => jma({ radiation: null, raw: { radiation: mark }, quality: { radiation: "missing" }, unpublished: [] });

  for (const mark of ["×", "///"]) {
    it(`日射が「${mark}」（取得元の欠測）の時間に、予報の日射を貸さない`, () => {
      const base = missing(mark);
      const out = fillFrom(base, "jma", fc(), "forecast");
      expect(out).toBe(base); // 採る欄が無い：持っている行そのもの
      expect(out.solar).toBeUndefined();
      const h = decideHours(decideHours(undefined, rec([missing(mark)], 100, "jma")), rec([fc()], 200, "forecast"));
      expect(h.rows.find((x) => x.n === 12)!.solar).toBeUndefined();
    });

    it(`日射が「${mark}」の行に、前に借りた日射があれば外す`, () => {
      const saved = jma({ radiation: null, raw: { radiation: mark }, quality: { radiation: "missing" }, solar: 200, origin: { solar: "forecast" } });
      const out = fillFrom(saved, "jma", fc({ solar: 300 }), "forecast", new Set<Origin>(["forecast"]));
      expect(out.solar).toBeUndefined();
      expect(radiationOf(out)).toBeNull();
    });
  }

  it("測った日射と借りた日射を両方持つ保存行に、日射が空欄の新しい気象庁の行が来ても、借りた日射は戻らない（fillFrom）", () => {
    const saved = jma({ solar: 200, origin: { solar: "forecast" } });
    const next = jma({ radiation: null });
    const out = fillFrom(next, "jma", saved, "jma", new Set<Origin>(["jma"]));
    expect(out.radiation).toBe(1.8);
    expect(out.solar).toBeUndefined();
    expect(radiationOf(out)).toBeCloseTo(MEASURED);
  });

  it("同じ反例を、保存行 → 新しい気象庁の行の時間の記録の道で（次に合わせるときに直る）", () => {
    const saved = rec([jma({ solar: 200, origin: { solar: "forecast" }, from: "jma" })], 100, "jma", { fetchedAtByOrigin: { jma: 100, forecast: 90 } });
    const h = decideHours(saved, rec([jma({ radiation: null })], 200, "jma"));
    const r = h.rows.find((x) => x.n === 12)!;
    expect(r.radiation).toBe(1.8);
    expect(r.solar).toBeUndefined();
    expect(radiationOf(r)).toBeCloseTo(MEASURED);
  });
});
