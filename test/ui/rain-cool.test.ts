// 降水と気温の下がりが重なった時間（src/ui/rainCool.ts、WPE M3a）：言葉・出す日と出さない日・入口を通ること・言わない言葉。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import type { RainCoolPair } from "../../shared/wpe/rainCool";
import { groupsOf, hourLabel, type HourInput, linesOf, rainCoolView, spanLabel } from "../../src/ui/rainCool";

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
    expect(v.unknown).toEqual([expect.stringMatching(/^使えない値があるため、重なりを判定できない時間があります（気温の端が使えない：14時（欠測）/)]);
    const both = rows(D, (h) => (h === 20 ? null : h <= 13 ? 18 : h === 14 ? 16 : 13.8), (h) => (h === 15 ? 8.5 : h === 14 ? 2 : h >= 19 ? 1 : 0));
    const w = rainCoolView("47893", D, TODAY, hoursOf(both), NOW);
    if (w.kind !== "result") throw new Error(w.kind);
    expect(linesOf(w.result, D).unknown[0]).toMatch(/^ほかに、使えない値があるため/);
  });
});

describe("複数の組の出し方（M3a 第1回実装審査 2 章）：時間で重なる組はまとめ、代表はいちばん大きな下がり", () => {
  const pair = (s: string, e: string, d: number): RainCoolPair =>
    ({ rain: { start: s, end: e, state: "yes" }, drop: { start: s, end: e, state: "yes", d }, relation: "overlap", common: { start: s, end: e } }) as unknown as RainCoolPair;
  it("重なる組は 1 つに（代表は大きな下がり、同じなら早い方）。離れた組は別に", () => {
    const a = pair("2026-12-05T18:00", "2026-12-05T20:00", -6.5);
    const b = pair("2026-12-05T19:00", "2026-12-05T21:00", -4.5);
    const c = pair("2026-12-05T05:00", "2026-12-05T07:00", -3.6);
    expect(groupsOf([b, a, c])).toEqual([
      { rep: c, others: 0 },
      { rep: a, others: 1 },
    ]);
    const t1 = pair("2026-12-05T10:00", "2026-12-05T12:00", -4);
    const t2 = pair("2026-12-05T11:00", "2026-12-05T13:00", -4);
    expect(groupsOf([t2, t1])).toEqual([{ rep: t1, others: 1 }]);
    // 端が接するだけ（12時で終わり、12時から始まる）は重ならない
    const u = pair("2026-12-05T12:00", "2026-12-05T14:00", -5);
    expect(groupsOf([t1, u]).map((g) => g.rep)).toEqual([t1, u]);
  });

  it("本文はまとまりごとに 1 文。根拠のために全部の組は結果に残る", () => {
    const two = rows(D, (h) => (h <= 18 ? 18 : h === 19 ? 15 : h === 20 ? 13 : 11), (h) => (h >= 19 && h <= 21 ? 2 : 0));
    const v = rainCoolView("47893", D, TODAY, hoursOf(two), NOW);
    if (v.kind !== "result") throw new Error(v.kind);
    expect(v.result.matches.length).toBeGreaterThan(1);
    expect(v.lines).toHaveLength(1);
    expect(v.lines[0]).toMatch(/^18〜20時に気温が 5\.0℃ 下がり、同じ時間に降水がありました（19時\u00a02\.0\u00a0mm・20時\u00a02\.0\u00a0mm）。同じまとまりに、ほか \d 組の判定結果があります（根拠に全部）。$/);
  });
});

describe("取得の時刻と確定（M3a 第1回実装審査 R02・R03）", () => {
  const early = (d: string, rs: WeatherRow[], at: string, kind: "fixed" | "variable" = "fixed"): [string, HourInput] => [d, { state: "ready", rows: rs, kind, fetchedAt: Date.parse(`${at}:00+09:00`) }];
  const view = (...hs: [string, HourInput][]) => rainCoolView("47893", D, TODAY, (d) => new Map(hs).get(d) ?? { state: "empty", rows: [], kind: null }, NOW);

  it("前の日だけ先に取ってあっても（前の日の取得 12/5 3:00、その日 12/7 9:00）、それぞれの日をその日の取得の時刻で確かめて通る。基準は遅い方", () => {
    const v = view(early(PREV, flat, "2026-12-05T03:00"), early(D, wet, "2026-12-07T09:00"));
    expect(v).toMatchObject({ kind: "result", fetchedAt: "2026-12-07T09:00", result: { state: "match" } });
  });

  it("取得より後の観測の点があれば断る：その日を、その日が終わる前に取っていた／前の日を、前の日が終わる前に取っていた", () => {
    expect(view(early(PREV, flat, "2026-12-05T03:00"), early(D, wet, "2026-12-05T20:00"))).toEqual({ kind: "note", text: expect.stringContaining("そろってから") });
    expect(view(early(PREV, flat, "2026-12-04T23:30"), early(D, wet, "2026-12-07T09:00"))).toEqual({ kind: "note", text: expect.stringContaining("そろってから") });
  });

  it("取得の時刻が分からない：その日なら断る。前の日なら使わない（判定できない）。実行の時刻で確かめたことにしない", () => {
    const noAt = (d: string, rs: WeatherRow[]): [string, HourInput] => [d, { state: "ready", rows: rs, kind: "fixed" }];
    expect(view(early(PREV, flat, "2026-12-06T09:00"), noAt(D, wet))).toEqual({ kind: "note", text: expect.stringContaining("そろってから") });
    expect(view(noAt(PREV, flat), noAt(D, wet))).toEqual({ kind: "note", text: expect.stringContaining("そろってから") });
    const night = rows(D, (h) => (h === 1 ? 15 : h <= 13 ? 15 : h === 14 ? 13 : 11), (h) => (h === 1 || h === 15 ? 3 : 0));
    const v = view(noAt(PREV, rows(PREV, () => 20)), early(D, night, "2026-12-07T09:00"));
    if (v.kind !== "result") throw new Error(v.kind);
    expect(v.fetchedAt).toBe("2026-12-07T09:00");
    expect(v.lines.every((l) => !l.startsWith("前日"))).toBe(true);
    expect(v.unknown[0]).toContain("確定前");
  });

  it("前の日が確定していなければ、前の日の値は使わない：0〜1時の下がりは「確定前」で判定できない。その日の中の重なりは出す", () => {
    // 前の日 24時 20℃ → その日 1時 15℃（雨 3 mm）と、13〜15時の重なり
    const night = rows(D, (h) => (h === 1 ? 15 : h <= 13 ? 15 : h === 14 ? 13 : 11), (h) => (h === 1 || h === 15 ? 3 : 0));
    const warmPrev = rows(PREV, () => 20);
    const fixedPrev = view(early(PREV, warmPrev, "2026-12-06T09:00"), early(D, night, "2026-12-07T09:00"));
    if (fixedPrev.kind !== "result") throw new Error(fixedPrev.kind);
    expect(fixedPrev.lines.some((l) => l.startsWith("前日23時〜1時") || l.startsWith("0〜1時") || l.startsWith("前日24時"))).toBe(true);
    const unfixed = view(early(PREV, warmPrev, "2026-12-06T09:00", "variable"), early(D, night, "2026-12-07T09:00"));
    if (unfixed.kind !== "result") throw new Error(unfixed.kind);
    expect(unfixed.lines.every((l) => !l.startsWith("前日"))).toBe(true);
    expect(unfixed.lines.some((l) => l.startsWith("13〜15時"))).toBe(true);
    expect(unfixed.unknown[0]).toContain("確定前");
  });
});
