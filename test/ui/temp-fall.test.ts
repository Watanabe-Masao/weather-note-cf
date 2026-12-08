// 1日の気温グラフの「2時間で 3.5℃ 以上の低下」（src/ui/tempFall.ts、WPE M3b 3 段目）：帯・言葉・出す日と出さない日。
import { describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import type { TempFallDrop } from "../../shared/wpe/tempFall";
import type { HourInput } from "../../src/ui/rainCool";
import { bandsOf, fallAbout, fallRule, fallTitle, hourOnDay, tempFallView } from "../../src/ui/tempFall";

const row = (date: string, n: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: { temp: "normal", rain: "normal" }, ...o });
const rows = (date: string, temp: (h: number) => number | null) => Array.from({ length: 24 }, (_, i) => row(date, i + 1, temp(i + 1) === null ? {} : { temp: temp(i + 1)! }));
const FETCHED = Date.parse("2026-12-07T00:00:00Z");
const ready = (r: WeatherRow[], kind: "fixed" | "variable" = "fixed"): HourInput => ({ state: "ready", rows: r, kind, fetchedAt: FETCHED });
const D = "2026-12-05";
const P = "2026-12-04";
const TODAY = "2026-12-07";
const NOW = "2026-12-07T10:00";
// 前の日 23時 19℃ → 1時 15℃、18〜20時 17.7 → 11.2（19〜21時も 15.7 → 11.2）、22時が欠測
const day = rows(D, (h) => (h === 1 ? 15 : h === 22 ? null : h <= 18 ? 17.7 : h === 19 ? 15.7 : 11.2));
const prev = rows(P, (h) => (h === 23 ? 19 : 18));
const hoursOf = (d0: WeatherRow[], kind: "fixed" | "variable" = "fixed") => (d: string): HourInput => (d === D ? ready(d0, kind) : d === P ? ready(prev) : { state: "empty", rows: [], kind: null });
const BANNED = ["急変", "異常", "警戒", "冷え込み", "前線", "雨"];

describe("帯（表示のまとめ。区間の判定は変えない）", () => {
  const drop = (start: string, end: string, ok: boolean | null): TempFallDrop => ({ start, end, d: ok ? -4 : ok === false ? -1 : null, ok });
  it("前の日の時刻はグラフの 0時に、次の日の 0時は 24時に", () => {
    expect([hourOnDay("2026-12-04T23:00", D), hourOnDay("2026-12-05T13:00", D), hourOnDay("2026-12-06T00:00", D)]).toEqual([0, 13, 24]);
  });
  it("時間で重なる区間は 1 本に。判定できない区間は別の帯（種類ごと）。該当しない区間は帯にしない", () => {
    const b = bandsOf(
      [drop("2026-12-04T23:00", "2026-12-05T01:00", true), drop("2026-12-05T18:00", "2026-12-05T20:00", true), drop("2026-12-05T19:00", "2026-12-05T21:00", true), drop("2026-12-05T10:00", "2026-12-05T12:00", false), drop("2026-12-05T20:00", "2026-12-05T22:00", null), drop("2026-12-05T22:00", "2026-12-06T00:00", null)],
      D,
    );
    expect(b).toEqual([
      { from: 0, to: 1, kind: "fall" },
      { from: 18, to: 21, kind: "fall" },
      { from: 20, to: 24, kind: "unknown" },
    ]);
  });
});

describe("言葉と出す日（M3b）", () => {
  it("確定した過去の日：帯・一文（代表の値には観測間隔を添える）・該当した区間すべて（日付をまたぐ区間は本来の間隔と両端の値）・判定できない区間とわけ", () => {
    const v = tempFallView("47893", D, TODAY, hoursOf(day), NOW);
    if (v.kind !== "result") throw new Error(v.kind);
    expect(v.answer).toMatchObject({ ok: true, asset: "temp.fallSharp@2", effective: "validated" });
    expect(v.bands).toEqual([
      { from: 0, to: 1, kind: "fall" },
      { from: 18, to: 21, kind: "fall" },
      { from: 20, to: 24, kind: "unknown" },
    ]);
    expect(v.line).toBe("18〜20時に 6.5℃ 低下（ほか 2 区間）・判定できない区間あり");
    expect(v.falls).toEqual([
      { span: "前日23時〜1時", d: "−4.0℃", ends: "前日23時 19.0℃ → 1時 15.0℃" },
      { span: "18〜20時", d: "−6.5℃", ends: "18時 17.7℃ → 20時 11.2℃" },
      { span: "19〜21時", d: "−4.5℃", ends: "19時 15.7℃ → 21時 11.2℃" },
    ]);
    expect(v.unknown).toEqual([
      { span: "20〜22時", why: ["22時の気温の観測値がありません。"] },
      { span: "22〜24時", why: ["22時の気温の観測値がありません。"] },
    ]);
    // 見出し・説明・条件の数は、WPE の結果の定義（幅・閾値）から作る（ここに数を書かない）
    expect([v.title, v.about, v.rule]).toEqual([fallTitle(v.result.params), fallAbout(v.result.params), fallRule(v.result.params)]);
    expect(v.title).toBe("2時間で 3.5℃ 以上の低下");
    expect(fallTitle({ win: 3, maxFall: 5 })).toBe("3時間で 5.0℃ 以上の低下");
    expect(fallAbout({ win: 3, maxFall: 5 })).toContain("3時間離れた観測時刻の気温を比較し、5.0℃以上下がった区間");
    // 説明は「異常な変化であるかは判定していません」と否定で言う（設計審査の推奨の文）ので、言わない言葉の確かめからは外す
    expect(v.about).toContain("異常な変化であるかは判定していません");
    for (const w of [v.line, ...v.falls.map((f) => f.span)]) for (const b of BANNED) expect(w).not.toContain(b);
  });
  it("該当なしの日は帯を出さず、一文は「該当なし」", () => {
    const flat = (d: string) => rows(d, () => 15);
    const v = tempFallView("47893", D, TODAY, (d) => ready(flat(d)), NOW);
    if (v.kind !== "result") throw new Error(v.kind);
    expect([v.bands, v.line, v.falls]).toEqual([[], "該当なし", []]);
  });
  it("今日・先の日・確定していない日・ほかの地点は何も出さない（対象外・未確定）", () => {
    expect(tempFallView("47893", TODAY, TODAY, hoursOf(day), NOW).kind).toBe("hidden");
    expect(tempFallView("47893", D, TODAY, hoursOf(day, "variable"), NOW).kind).toBe("hidden");
    expect(tempFallView("44132", D, TODAY, hoursOf(day), NOW).kind).toBe("hidden");
    expect(tempFallView("47893", D, TODAY, () => ({ state: "empty", rows: [], kind: null }), NOW).kind).toBe("hidden");
  });
  it("研究済み（validated）のまま通ったときだけ出す：入口が暫定に下げた答えでは出さない", async () => {
    vi.resetModules();
    vi.doMock("../../shared/wpe/public", async (orig) => {
      const m = await orig<typeof import("../../shared/wpe/public")>();
      return { ...m, tempFallOfDay: (...a: Parameters<typeof m.tempFallOfDay>) => ((r) => (r.answer.ok ? { ...r, answer: { ...r.answer, effective: "provisional" as const } } : r))(m.tempFallOfDay(...a)) };
    });
    const mod = await import("../../src/ui/tempFall");
    expect(mod.tempFallView("47893", D, TODAY, hoursOf(day), NOW).kind).toBe("hidden");
    vi.doUnmock("../../shared/wpe/public");
    vi.resetModules();
  });
  it("前の日の時別の値が来ていない・取得に失敗しても、その日の結果は消さない。前の日に頼る組だけ「判定できない」、取得が戻ればその組だけ判定し直す（12/8 指摘）", () => {
    // 18時 18℃ → 20時 14℃（−4.0）。前の日の 23時は 19℃（取れれば 23時 → 1時 も −4.0）
    const d0 = rows(D, (h) => (h === 1 ? 15 : h <= 18 ? 18 : h === 19 ? 16 : 14));
    for (const bad of [{ state: "error", rows: [], kind: null }, { state: "empty", rows: [], kind: null }] as HourInput[]) {
      const v = tempFallView("47893", D, TODAY, (d) => (d === D ? ready(d0) : bad), NOW);
      if (v.kind !== "result") throw new Error(`${bad.state}: ${v.kind}`);
      expect(v.falls.map((f) => f.span)).toEqual(["18〜20時"]);
      expect(v.unknown.map((u) => u.span)).toEqual(["前日23時〜1時", "0〜2時"]);
      expect(v.bands).toEqual([
        { from: 18, to: 20, kind: "fall" },
        { from: 0, to: 2, kind: "unknown" },
      ]);
    }
    // 取得が戻ると、日付をまたぐ組だけ判定し直す（18〜20時はそのまま）
    const back = tempFallView("47893", D, TODAY, (d) => (d === D ? ready(d0) : ready(prev)), NOW);
    if (back.kind !== "result") throw new Error(back.kind);
    expect(back.falls.map((f) => f.span)).toEqual(["前日23時〜1時", "18〜20時"]);
    expect(back.unknown).toEqual([]);
  });
  it("M3b-F01：判定できた区間に該当が無く一部が不明なら「確認できた範囲では該当なし」、全部が不明なら「判定できません」、全部が不成立なら「該当なし」", () => {
    const some = rows(D, (h) => (h === 20 ? null : 15));
    const flatPrev = rows(P, () => 15);
    const a = tempFallView("47893", D, TODAY, (d) => (d === D ? ready(some) : ready(flatPrev)), NOW);
    if (a.kind !== "result") throw new Error(a.kind);
    expect([a.line, a.falls.length, a.unknown.length]).toEqual(["確認できた範囲では該当なし", 0, 2]);
    // その日の気温が 23時だけ（ほかは欠測）：どの組も端が欠けるので、全部が不明
    const b = tempFallView("47893", D, TODAY, (d) => (d === D ? ready(rows(D, (h) => (h === 23 ? 15 : null))) : ready(rows(P, () => null))), NOW);
    if (b.kind !== "result") throw new Error(b.kind);
    expect([b.line, b.result.counts.fall, b.result.counts.no]).toEqual(["判定できません", 0, 0]);
    const c = tempFallView("47893", D, TODAY, (d) => ready(rows(d, () => 15)), NOW);
    if (c.kind !== "result") throw new Error(c.kind);
    expect(c.line).toBe("該当なし");
  });
});

