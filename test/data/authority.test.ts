import { describe, expect, it } from "vitest";
import { decideDay, decideHours, fillFrom, verdict } from "../../src/data/authority";
import type { DayRecord, HourRecord } from "../../src/data/db";
import type { WeatherRow } from "../../shared/types";

const row = (over: Partial<WeatherRow> = {}): WeatherRow => ({
  date: "2026-11-01",
  n: 1,
  type: "actual",
  provider: "JMA",
  raw: {},
  quality: {},
  max: 20,
  min: 10,
  sun: 5,
  ...over,
});
const day = (r: WeatherRow | null, over: Partial<DayRecord> = {}): DayRecord => ({
  key: "47893/2026-11-01",
  station: "47893",
  date: "2026-11-01",
  row: r,
  kind: "variable",
  source: "jma",
  savedAt: 0,
  fetchedAt: 100,
  ...over,
});

describe("正本管理: whose copy of a day is kept", () => {
  it("ranks JMA fixed > JMA provisional > AMeDAS > forecast", () => {
    const fc = day(row({ type: "forecast", max: 30 }), { source: "forecast" });
    const amedas = day(row({ max: 22 }), { source: "recent" });
    const jma = day(row({ max: 21 }));
    expect(decideDay(fc, amedas).row?.max).toBe(22);
    expect(decideDay(amedas, jma).row?.max).toBe(21);
    expect(decideDay(jma, amedas).row?.max).toBe(21); // AMeDAS never replaces JMA
    expect(decideDay(jma, fc).row?.max).toBe(21);
  });

  it("fills a gap from a lower source field by field and keeps where each came from", () => {
    const jma = day(row({ sun: null, unpublished: ["sun"] }));
    const amedas = day(row({ max: 99, sun: 6.2 }), { source: "recent" });
    const kept = decideDay(jma, amedas);
    expect(kept.row).toMatchObject({ max: 20, sun: 6.2, origin: { sun: "amedas" } });
    // When JMA later publishes the value, its own value replaces the filled one.
    const published = decideDay(kept, day(row({ sun: 5.9 }), { fetchedAt: 200 }));
    expect(published.row?.sun).toBe(5.9);
    expect(published.row?.origin).toBeUndefined();
  });

  it("never lets the answer to an older request replace a newer copy", () => {
    const newer = day(row({ max: 21 }), { fetchedAt: 200 });
    const older = day(row({ max: 18 }), { fetchedAt: 100 });
    expect(decideDay(newer, older).row?.max).toBe(21);
  });

  it("never lets a half-empty page replace a complete copy, fixed or not", () => {
    const full = day(row(), { kind: "fixed" });
    const broken = day(row({ max: null, min: null }), { fetchedAt: 200 });
    expect(decideDay(full, broken)).toBe(full);
    expect(decideDay(day(row()), day(row({ max: null }), { fetchedAt: 200 })).row?.max).toBe(20);
  });

  it("applies an official correction: same source, newer, complete — even over fixed data", () => {
    const fixed = day(row({ max: 20 }), { kind: "fixed" });
    const corrected = day(row({ max: 19.4 }), { kind: "fixed", fetchedAt: 200 });
    expect(decideDay(fixed, corrected).row?.max).toBe(19.4);
  });

  it("applies a correction listed in the ledger even when it withdraws a value", () => {
    const fixed = day(row({ max: 20 }), { kind: "fixed" });
    const withdrawn = day(row({ max: null }), { kind: "variable", fetchedAt: 200, rev: 1 });
    expect(decideDay(fixed, withdrawn).row?.max).toBeNull();
  });

  it("keeps a row when a source answers with no row", () => {
    const held = day(row());
    expect(decideDay(held, day(null, { fetchedAt: 200 }))).toBe(held);
  });

  it("does not let a forecast stand in for a missing measured value", () => {
    const measured = row({ max: null, unpublished: ["max"] });
    const forecast = row({ type: "forecast", max: 24, solar: 300 });
    const out = fillFrom(measured, "jma", forecast, "forecast");
    expect(out.max).toBeNull();
    expect(out.solar).toBe(300); // radiation, which the measuring source does not have at all
  });

  it("keeps an observed weather, and the forecast's weather beside it as forecastWeather", () => {
    const measured = row({ weather: "晴れ" });
    const forecast = row({ type: "forecast", weather: "曇り", weatherCode: 3 });
    const out = fillFrom(measured, "amedas", forecast, "forecast");
    expect(out.weather).toBe("晴れ");
    expect(out.forecastWeather).toBe("曇り");
    expect(out.weatherCode).toBe(3);
    expect((out.origin as Record<string, string>).weatherCode).toBe("forecast");
  });

  it("a value filled from a lower source yields to a higher source's own value, even when that copy is kept (12/2)", () => {
    // 昨日の 24時：気象庁の表の天気がまだ空のあいだに、予報の天気と速報の日照で埋めた。あとで表に「晴れ」が出たが、
    // 新しい写しは日照が空（夜）で「完全さ」で負け、借りた天気が残っていた。
    const held = row({ weather: "晴", sun: 0, origin: { weather: "forecast", sun: "amedas" } });
    const next = row({ weather: "晴れ", sun: null });
    const out = fillFrom(held, "jma", next, "jma");
    expect(out.weather).toBe("晴れ");
    expect(out.sun).toBe(0);
    // 借りていた予報の天気は、観測の天気の横（forecastWeather）に移して残す（R7-11：観測 → 予報の順と同じ答え）。
    expect(out.origin).toEqual({ sun: "amedas", forecastWeather: "forecast" });
    expect(out.forecastWeather).toBe("晴");
    // 同じか下の取得元は、ある値を置き換えない。
    expect(fillFrom(held, "jma", row({ weather: "曇" }), "forecast").weather).toBe("晴");
    expect(fillFrom(row({ weather: "晴れ" }), "jma", row({ weather: "曇" }), "amedas").weather).toBe("晴れ");
  });

  describe("#715 外部レビュー R2-01〜03", () => {
    it("R2-01: the replaced value's raw text and quality come from the same candidate, or go", () => {
      const held = row({ sun: 6.2, raw: { sun: "6.2" }, quality: { sun: "normal" }, origin: { sun: "amedas" } });
      const withMeta = fillFrom(held, "jma", row({ sun: 5.9, raw: { sun: "5.9)" }, quality: { sun: "partial" } }), "jma");
      expect(withMeta).toMatchObject({ sun: 5.9, raw: { sun: "5.9)" }, quality: { sun: "partial" } });
      const bare = fillFrom(held, "jma", row({ sun: 5.9 }), "jma");
      expect(bare.sun).toBe(5.9);
      expect(bare.raw.sun).toBeUndefined();
      expect(bare.quality.sun).toBeUndefined();
    });

    it("R2-02: a value now of the row's own source is not left marked unpublished (it would hide)", () => {
      const held = row({ sun: 6.2, unpublished: ["sun"], origin: { sun: "amedas" } });
      const out = fillFrom(held, "jma", row({ sun: 5.9 }), "jma");
      expect(out.unpublished).toEqual([]);
      // 値がある欄として扱う：下の取得元の値で埋め直さない（段階3B で completeness を消したので、ふるまいで確かめる）。
      expect(fillFrom(out, "jma", row({ max: 1, min: 1, sun: 1 }), "amedas")).toBe(out);
      // まだ出ていない欄を下の取得元で埋めたときは、未公表の印も出どころも残す（今までどおり）。
      const filled = fillFrom(row({ sun: null, unpublished: ["sun"] }), "jma", row({ sun: 6.2 }), "amedas");
      expect(filled).toMatchObject({ sun: 6.2, unpublished: ["sun"], origin: { sun: "amedas" } });
    });

    it("R2-03: the rule holds for every value field, not only the weather", () => {
      const borrowed = row({ sun: 6.2, max: 21, origin: { sun: "amedas", max: "amedas" } });
      // 下の借りた値 → 上の有効な値：置き換える（天気以外の欄でも）
      expect(fillFrom(borrowed, "jma", row({ sun: 5.9, max: 20.5 }), "jma")).toMatchObject({ sun: 5.9, max: 20.5 });
      // 上の有効な値 → 下の値：残す
      expect(fillFrom(row({ max: 20 }), "jma", row({ max: 25 }), "amedas").max).toBe(20);
      expect(fillFrom(row({ max: 20 }), "jma-fixed", row({ max: 25 }), "jma").max).toBe(20);
      // 同じ順位の値：置き換えない（今までどおり：どちらを残すかは verdict が決める）
      expect(fillFrom(row({ max: 20 }), "jma", row({ max: 25 }), "jma").max).toBe(20);
      // 下の借りた値 → 上の欠測（null・×）：借りた値を消さない（不正な上書きをしない）
      const gone = fillFrom(borrowed, "jma", row({ sun: null, max: null, raw: { sun: "×" }, quality: { sun: "missing" } }), "jma");
      expect(gone).toMatchObject({ sun: 6.2, max: 21, origin: { sun: "amedas", max: "amedas" } });
    });

    it("R2-03: day records — a kept JMA day takes JMA's later value over an AMeDAS-filled one, nothing else moves", () => {
      // 気象庁の日の値で日照が未公表 → 速報で埋めた → 新しい気象庁の写しは日照が出たが、ほかの欄が少ない。
      // 同じ取得元で依頼が新しい写しは、欄の数で比べずに採り、欠けを持っている写しで埋める（外部レビュー第4回 R4-01）。
      const held = decideDay(day(row({ sun: null, unpublished: ["sun"] })), day(row({ sun: 6.2, humidity: 70 }), { source: "recent" }));
      const later = day(row({ max: 20, min: 10, sun: 5.9, humidity: null }), { fetchedAt: 200 });
      const kept = decideDay(held, later);
      expect(kept.row).toMatchObject({ max: 20, min: 10, sun: 5.9, humidity: 70 });
      expect(kept.row?.unpublished ?? []).not.toContain("sun");
      expect(kept.row?.origin).toEqual({ humidity: "amedas" });
      // 速報（下）が後から来ても、気象庁の値は動かない。
      expect(decideDay(kept, day(row({ sun: 9, max: 30 }), { source: "recent", fetchedAt: 300 })).row).toMatchObject({ sun: 5.9, max: 20 });
    });
  });

  it("counts filled values as present", () => {
    // 未公表の欄でも、ほかの取得元で埋めた値は「ある」：同じ順位の取得元の値で埋め直さない。埋めていない未公表の欄は「無い」。
    // （段階3B で completeness を消したので、ふるまいで確かめる）
    const filled = row({ sun: 5, unpublished: ["sun"], origin: { sun: "amedas" } });
    expect(fillFrom(filled, "jma", row({ sun: 9 }), "amedas")).toBe(filled);
    expect(fillFrom(row({ sun: 5, unpublished: ["sun"] }), "jma", row({ sun: 9 }), "amedas").sun).toBe(9);
  });

  it("verdict: higher wins; within the same source the newer request wins regardless of how many fields it has (R4-01)", () => {
    const a = { origin: "jma" as const, row: row(), fetched: 100 };
    expect(verdict(a, { ...a, origin: "jma-fixed" })).toBe("replace");
    expect(verdict(a, { ...a, origin: "amedas", fetched: 999 })).toBe("keep");
    expect(verdict(a, { ...a, fetched: 50 })).toBe("keep");
    expect(verdict(a, { ...a, row: row({ max: null, min: null }), fetched: 200 })).toBe("replace");
  });
});

describe("正本管理: hours", () => {
  const hours = (rows: WeatherRow[], over: Partial<HourRecord> = {}): HourRecord => ({
    key: "47893/2026-11-10",
    station: "47893",
    date: "2026-11-10",
    rows,
    kind: "variable",
    source: "forecast",
    savedAt: 0,
    fetchedAt: 100,
    ...over,
  });
  const h = (n: number, over: Partial<WeatherRow> = {}) => row({ date: "2026-11-10", n, temp: 10 + n, ...over });

  it("observed hours win over forecast hours, either order, and borrow only the radiation", () => {
    const forecast = hours([h(1, { type: "forecast", solar: 0 }), h(2, { type: "forecast", solar: 120, temp: 30 })]);
    const observed = hours([h(1, { temp: 9 })], { source: "current", fetchedAt: 50 });
    for (const merged of [decideHours(forecast, observed), decideHours(observed, forecast)]) {
      expect(merged.rows.map((r) => [r.n, r.type, r.temp])).toEqual([
        [1, "actual", 9],
        [2, "forecast", 30],
      ]);
      expect(merged.rows[0]).toMatchObject({ solar: 0, origin: { solar: "forecast" } });
      expect(merged.source).toBe("current");
    }
  });

  const day24 = (over: (n: number) => Partial<WeatherRow> = () => ({})) =>
    Array.from({ length: 24 }, (_, i) => h(i + 1, { date: "2026-10-01", ...over(i + 1) }));
  const jmaDay = (rows: WeatherRow[], over: Partial<HourRecord> = {}) =>
    hours(rows, { key: "47893/2026-10-01", date: "2026-10-01", source: "jma", kind: "fixed", ...over });

  it("a fixed day is replaced only by a newer whole fixed copy", () => {
    const fixed = jmaDay(day24());
    expect(decideHours(fixed, jmaDay(day24().slice(1), { fetchedAt: 200 }))).toBe(fixed); // an hour missing
    expect(decideHours(fixed, jmaDay(day24(), { kind: "variable", fetchedAt: 200 }))).toBe(fixed);
    expect(decideHours(fixed, jmaDay(day24((n) => (n === 1 ? { temp: 3 } : {})), { fetchedAt: 50 }))).toBe(fixed); // older
    const corrected = jmaDay(day24((n) => (n === 1 ? { temp: 3 } : {})), { fetchedAt: 200 });
    expect(decideHours(fixed, corrected).rows[0].temp).toBe(3);
  });

  it("applies a ledger correction only from a whole page: a withdrawn value yes, a broken page no", () => {
    const fixed = jmaDay(day24());
    const withdrawn = jmaDay(day24((n) => (n === 5 ? { temp: null } : {})), { kind: "variable", fetchedAt: 200, rev: 1 });
    expect(decideHours(fixed, withdrawn).rows[4].temp).toBeNull();
    const dup = day24();
    dup[5] = { ...dup[4] }; // hour 6 missing, hour 5 twice: still 24 rows
    expect(decideHours(fixed, jmaDay(dup, { kind: "variable", fetchedAt: 200, rev: 1 }))).toBe(fixed);
    const otherDay = day24((n) => (n === 1 ? { date: "2026-10-02" } : {}));
    expect(decideHours(fixed, jmaDay(otherDay, { kind: "variable", fetchedAt: 200, rev: 1 }))).toBe(fixed);
    // Daily: a missing row is a broken fetch even with a ledger revision.
    const held = day(row(), { kind: "fixed" });
    expect(decideDay(held, day(null, { fetchedAt: 200, rev: 1 }))).toBe(held);
    expect(decideDay(held, day(row({ max: null }), { fetchedAt: 200, rev: 1 })).row?.max).toBeNull();
  });

  it("each hour keeps its own source through saving and reading back", () => {
    const forecast = hours([h(1, { type: "forecast" }), h(2, { type: "forecast" })]);
    const merged = decideHours(forecast, hours([h(1, { temp: 9 })], { source: "current", fetchedAt: 200 }));
    expect(merged.rows.map((r) => r.from)).toEqual(["amedas", "forecast"]);
    // Read back as plain JSON (IndexedDB) under a record whose summary source says "jma":
    const reread = JSON.parse(JSON.stringify({ ...merged, source: "jma" })) as HourRecord;
    const later = decideHours(reread, hours([h(1, { type: "forecast", temp: 30 }), h(2, { type: "forecast", temp: 31 })], { fetchedAt: 300 }));
    expect(later.rows.map((r) => [r.from, r.temp])).toEqual([
      ["amedas", 9], // the observation still wins over the newer forecast
      ["forecast", 31],
    ]);
  });

  it("drops stray rows saved from a broken page when they meet a merge", () => {
    const stray = hours([h(1), h(0), h(2, { date: "2026-11-09" })], { source: "jma" });
    const merged = decideHours(stray, hours([h(1, { temp: 7 })], { source: "jma", fetchedAt: 200 }));
    expect(merged.rows.map((r) => [r.date, r.n])).toEqual([["2026-11-10", 1]]);
  });
});

describe("正本管理: hours — the 12/2 case end to end", () => {
  const rec = (rows: WeatherRow[], source: HourRecord["source"], fetchedAt: number): HourRecord => ({
    key: "47893/2026-12-01", station: "47893", date: "2026-12-01", rows, kind: "variable", source, savedAt: 0, fetchedAt,
  });
  const r = (n: number, over: Partial<WeatherRow>) => ({ date: "2026-12-01", n, type: "actual", raw: {}, quality: {}, temp: 11.8, ...over }) as WeatherRow;
  const table = (w24: string | null) => Array.from({ length: 24 }, (_, i) => r(i + 1, { provider: "JMA", weather: i === 23 ? w24 : "晴れ", sun: null }));

  it("yesterday's 24時 takes JMA's weather once the table shows it", () => {
    let held = rec([r(24, { type: "forecast", weather: "晴", solar: 0 })], "forecast", 1);
    held = decideHours(held, rec([r(24, { weather: null, sun: 0 })], "current", 2));
    held = decideHours(held, rec(table(null), "jma", 3));
    expect(held.rows.find((x) => x.n === 24)?.origin).toMatchObject({ weather: "forecast" });
    held = decideHours(held, rec(table("晴れ"), "jma", 4));
    const h24 = held.rows.find((x) => x.n === 24)!;
    expect(h24.weather).toBe("晴れ");
    expect((h24.origin as Record<string, string> | undefined)?.weather).toBeUndefined();
  });
});
