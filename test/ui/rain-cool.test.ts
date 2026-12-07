// 降水と気温の下がりが重なった時間（src/ui/rainCool.ts、WPE M3a）：言葉・出す日と出さない日・入口を通ること・言わない言葉。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { hourLabel, type HourInput, linesOf, rainCoolView, spanLabel } from "../../src/ui/rainCool";

const row = (date: string, n: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: { temp: "normal", rain: "normal" }, ...o });
const rows = (date: string, temp: (h: number) => number | null, rain: (h: number) => number = () => 0, o: Partial<WeatherRow> = {}) =>
  Array.from({ length: 24 }, (_, i) => row(date, i + 1, { ...(temp(i + 1) === null ? {} : { temp: temp(i + 1)! }), rain: rain(i + 1), ...o }));
const FETCHED = Date.parse("2026-12-07T00:00:00Z"); // 日本時間 12/7 9:00
const ready = (r: WeatherRow[], kind: "fixed" | "variable" = "fixed"): HourInput => ({ state: "ready", rows: r, kind, fetchedAt: FETCHED });
const NOW = "2026-12-07T10:00";
const TODAY = "2026-12-07";
const D = "2026-12-05";
const PREV = "2026-12-04";
const wet = rows(D, (h) => (h <= 13 ? 18 : h === 14 ? 16 : 13.8), (h) => (h === 15 ? 8.5 : h === 14 ? 2 : 0));
const dry = rows(D, (h) => 18 - h * 0.1);
const flat = rows(PREV, () => 18);
const hoursOf = (day: WeatherRow[], kind: "fixed" | "variable" = "fixed") => (d: string): HourInput => (d === D ? ready(day, kind) : d === PREV ? ready(flat) : { state: "empty", rows: [], kind: null });
const BANNED = ["冷え込み", "急な", "夕立", "前線", "原因"];

describe("時刻の言葉", () => {
  it("その日・24時・前日。区間は「13〜15時」「前日23時〜1時」", () => {
    expect(hourLabel("2026-12-05T14:00", D)).toBe("14時");
    expect(hourLabel("2026-12-06T00:00", D)).toBe("24時");
    expect(hourLabel("2026-12-04T23:00", D)).toBe("前日23時");
    expect(spanLabel("2026-12-05T13:00", "2026-12-05T15:00", D)).toBe("13〜15時");
    expect(spanLabel("2026-12-05T22:00", "2026-12-06T00:00", D)).toBe("22〜24時");
    expect(spanLabel("2026-12-04T23:00", "2026-12-05T01:00", D)).toBe("前日23時〜1時");
  });
});

describe("出す日と出さない日", () => {
  it("今日・先の日は出さない。時別の値がまだなら出さない", () => {
    expect(rainCoolView("47893", TODAY, TODAY, hoursOf(wet), NOW)).toEqual({ kind: "hidden" });
    expect(rainCoolView("47893", "2026-12-08", TODAY, hoursOf(wet), NOW)).toEqual({ kind: "hidden" });
    expect(rainCoolView("47893", D, TODAY, () => ({ state: "empty", rows: [], kind: null }), NOW)).toEqual({ kind: "hidden" });
  });

  it("確定していない日は判定しない。ほかの地点は「確かめていません」", () => {
    expect(rainCoolView("47893", D, TODAY, hoursOf(wet, "variable"), NOW)).toEqual({ kind: "note", text: expect.stringContaining("確定してから") });
    expect(rainCoolView("47898", D, TODAY, hoursOf(wet), NOW)).toEqual({ kind: "note", text: expect.stringContaining("確かめていません") });
  });
});

describe("言葉（入口を通した結果から）", () => {
  it("重なりあり：時間・下がり・降水量（重なった時間の計）。言わない言葉を使わない", () => {
    const v = rainCoolView("47893", D, TODAY, hoursOf(wet), NOW);
    expect(v).toMatchObject({ kind: "result", answer: { ok: true, asset: "recipe.rainCool@1", verification: "provisional" }, fetchedAt: "2026-12-07T09:00" });
    if (v.kind !== "result") return;
    expect(v.lines).toEqual(["13〜15時に気温が 4.2℃ 下がり、同じ時間に降水がありました（14時\u00a02.0\u00a0mm・15時\u00a08.5\u00a0mm）。"]);
    expect(v.unknown).toEqual([]);
    for (const l of v.lines) for (const w of BANNED) expect(l, w).not.toContain(w);
  });

  it("重なりなし：決まりを添えて短く", () => {
    const v = rainCoolView("47893", D, TODAY, hoursOf(dry), NOW);
    if (v.kind !== "result") throw new Error(v.kind);
    expect(v.result.state).toBe("no");
    expect(v.lines).toEqual(["この日は、2時間で 3.5℃ 以上の気温の下がりと、1時間 0.5\u00a0mm 以上の降水が重なった時間はありません。"]);
  });

  it("判定できない：欠測の時刻を「14時」の形で添える。重なりがあれば「ほかに」", () => {
    const gap = rows(D, (h) => (h === 14 ? null : 18), () => 1);
    const v = rainCoolView("47893", D, TODAY, hoursOf(gap), NOW);
    if (v.kind !== "result") throw new Error(v.kind);
    expect(v.result.state).toBe("unknown");
    expect(v.lines).toEqual([]);
    expect(v.unknown).toEqual([expect.stringMatching(/^欠測があるため、重なりを判定できない時間があります（気温の端が使えない：14時（欠測）/)]);
    const both = rows(D, (h) => (h === 20 ? null : h <= 13 ? 18 : h === 14 ? 16 : 13.8), (h) => (h === 15 ? 8.5 : h === 14 ? 2 : h >= 19 ? 1 : 0));
    const w = rainCoolView("47893", D, TODAY, hoursOf(both), NOW);
    if (w.kind !== "result") throw new Error(w.kind);
    expect(linesOf(w.result, D).unknown[0]).toMatch(/^ほかに、欠測があるため/);
  });
});
