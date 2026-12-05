// wpe-30：気温の変化（temp.change@1）と、気温の急な下がり・上がりのパターン。研究（research/wpe-phase3、T01〜T16）と同じ反例を本体でも。
// 実データでの照らし合わせ（2016〜2025 の全部の日で研究と同じ判定）は research/wpe-phase3/port.ts parity。
import { describe, expect, it } from "vitest";
import { patternsOf, patternsOfDay } from "../../shared/wpe/patterns";
import { monthHourOf, normalRise, tempChange } from "../../shared/wpe/ops/tempChange";
import { run } from "../../shared/wpe/op";
import { createHash } from "node:crypto";
import { TEMP_RISE_NORMAL_META, TEMP_RISE_NORMAL_N, TEMP_RISE_NORMAL_W1 } from "../../shared/wpe/tempNormals";
import type { Series, Val } from "../../shared/wpe/types";
import type { Quality } from "../../shared/types";

const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);

/** その日の型の系列：対象の期間は「0時の w 時間前〜24時」（研究の 3-1）。f(n) は n 時（1〜24、前日の分は 0 以下）の気温。 */
function day(date: string, w: number, f: (n: number) => number | null, q: (n: number) => Quality = () => "normal", where = "47893", doubt: (n: number) => boolean = () => false): Series {
  const d0 = Date.parse(`${date}T00:00:00Z`);
  const from = d0 - w * H;
  const n = 24 + w;
  return {
    var: "hour.temp",
    key: "temp",
    unit: "℃",
    grain: "1h",
    where,
    origin: "obs",
    frame: { from: iso(from), to: iso(d0 + 24 * H) },
    points: Array.from({ length: n }, (_, i) => {
      const hr = i + 1 - w; // 1〜24 がその日、0 以下は前日
      const v = f(hr);
      const val: Val = v === null ? ({ none: "absent" } as Val) : ({ v, unit: "℃", q: q(hr), src: "JMA", ...(doubt(hr) ? { doubt: true } : {}) } as Val);
      return { t: iso(from + (i + 1) * H), val };
    }),
  };
}
/** 日の型の入口（patternsOfDay）で判定する。系列は前日を多めに含めて渡す（型ごとに入口が切る）。 */
const state = (s: Series, id: string, date = "2018-03-10") => patternsOfDay(s, date).find((r) => r.pattern.startsWith(`${id}@`))!.state;

describe("気温の急な下がり（temp.fallSharp@1：2時間で 3.5℃ 以上）", () => {
  it("2時間で 4℃ 下がる日は成り立つ。3.4℃ では成り立たない", () => {
    expect(state(day("2018-03-10", 2, (n) => (n < 18 ? 15 : 11)), "temp.fallSharp")).toBe("match");
    expect(state(day("2018-03-10", 2, (n) => (n < 18 ? 15 : 11.6)), "temp.fallSharp")).toBe("no");
  });

  it("T14（版 2、R3-18）観測の刻みどおり：5.1→1.6 は 3.5℃ の下がり（計算の誤差 3.4999… で外さない）。5.1→1.7 は外す", () => {
    expect(5.1 - 1.6).toBeLessThan(3.5);
    expect(state(day("2018-03-10", 2, (n) => (n < 18 ? 5.1 : 1.6)), "temp.fallSharp")).toBe("match");
    expect(state(day("2018-03-10", 2, (n) => (n < 18 ? 5.1 : 1.7)), "temp.fallSharp")).toBe("no");
  });

  it("R3-05 疑問値（#）は使わない：その値だけで成り立つ下がりは成り立たない（欠測と同じで判定できない）", () => {
    expect(state(day("2018-03-10", 2, (n) => (n === 19 ? 10 : 15), () => "normal", "47893", (n) => n === 19), "temp.fallSharp")).toBe("unknown");
  });

  it("R3-07 いちばん大きな下がりの始まりと終わりを返す", () => {
    const r = patternsOfDay(day("2018-03-10", 2, (n) => (n < 18 ? 15 : 10)), "2018-03-10").find((x) => x.pattern.startsWith("temp.fallSharp@"))!;
    expect(r.features?.claim).toMatchObject({ maxFall: 5, maxFallStart: "2018-03-10T16:00", maxFallEnd: "2018-03-10T18:00" });
  });

  it("T12 日付の境目：前日 23時→当日 1時の下がりは当日の型（対象の期間に前日の 2時間を入れる）", () => {
    expect(state(day("2018-03-10", 2, (n) => (n <= -1 ? 15 : 10)), "temp.fallSharp")).toBe("match");
  });

  it("T11 欠測があって、確かめた組では成り立たない：判定できない（成り立たないとしない）", () => {
    expect(state(day("2018-03-10", 2, (n) => (n === 15 ? null : 12)), "temp.fallSharp")).toBe("unknown");
  });

  it("欠測があっても、確かめた組で成り立てば成り立つ", () => {
    expect(state(day("2018-03-10", 2, (n) => (n === 3 ? null : n < 18 ? 15 : 10)), "temp.fallSharp")).toBe("match");
  });

  it("K7 準正常（)）の値は使わない：その値だけで成り立つ下がりは成り立たない（欠測と同じで判定できない）", () => {
    expect(state(day("2018-03-10", 2, (n) => (n === 18 ? 5 : 15), (n) => (n === 18 ? "partial" : "normal")), "temp.fallSharp")).toBe("unknown");
  });
});

describe("気温の急な上がり（temp.riseUnusual@1：1時間で 2℃ 以上、いつもより 2℃ 以上大きい）", () => {
  it("いつもの値の表は 12か月×24時刻で、どのかぎもある（調整の期間で 30 個以上）", () => {
    expect(TEMP_RISE_NORMAL_W1).toHaveLength(12);
    expect(TEMP_RISE_NORMAL_W1.every((r) => r.length === 24 && r.every((v) => typeof v === "number"))).toBe(true);
  });

  it("R3-17 いつもの値の表の版・数・指紋：中身を変えたら版を上げてここを書き直す（黙って変えない）", () => {
    expect(TEMP_RISE_NORMAL_META.version).toBe(2);
    expect(TEMP_RISE_NORMAL_N.every((r) => r.length === 24 && r.every((n) => n >= 30))).toBe(true);
    expect(createHash("sha256").update(JSON.stringify(TEMP_RISE_NORMAL_W1)).digest("hex").slice(0, 16)).toBe("086a204afcdbb48e");
  });

  it("月と時刻：0時は前日の 24時（いつもの値を前日の月・24時で引く）", () => {
    expect(monthHourOf(Date.parse("2018-04-01T00:00:00Z"))).toEqual({ month: 3, hour: 24 });
    expect(monthHourOf(Date.parse("2018-04-01T09:00:00Z"))).toEqual({ month: 4, hour: 9 });
  });

  it("T01 いつもの上がりが大きい時刻（3月 9〜10時）の +2.5℃ は、いつもより 2℃ 大きくないので成り立たない。夜の +2.5℃ は成り立つ", () => {
    const m10 = normalRise("47893", 1, Date.parse("2018-03-10T10:00:00Z"))!;
    const m22 = normalRise("47893", 1, Date.parse("2018-03-10T22:00:00Z"))!;
    expect(2.5 - m10).toBeLessThan(2); // 表の事実（3月の朝はいつも上がる）
    expect(2.5 - m22).toBeGreaterThanOrEqual(2);
    expect(state(day("2018-03-10", 1, (n) => (n < 10 ? 10 : 12.5)), "temp.riseUnusual")).toBe("no");
    expect(state(day("2018-03-10", 1, (n) => (n < 22 ? 10 : 12.5)), "temp.riseUnusual")).toBe("match");
  });

  it("実際の上がりが 2℃ 未満なら、いつもより大きくても成り立たない（物理の変化と珍しさの両方）", () => {
    expect(state(day("2018-03-10", 1, (n) => (n < 22 ? 10 : 11.9)), "temp.riseUnusual")).toBe("no");
  });

  it("高知でない地点は、いつもの値の表が無いので判定できない", () => {
    expect(state(day("2018-03-10", 1, (n) => (n < 22 ? 10 : 15), () => "normal", "47891"), "temp.riseUnusual")).toBe("unknown");
  });

  it("T11 欠測があって確かめた組で成り立たない：判定できない", () => {
    expect(state(day("2018-03-10", 1, (n) => (n === 5 ? null : 10)), "temp.riseUnusual")).toBe("unknown");
  });

  it("R3-04（レビューの反例）前日 23時→24時の +5℃ を、当日の上がりにしない：同じ系列（2時間前から）に両方の型を当てても", () => {
    const s = day("2018-03-10", 2, (n) => (n <= -1 ? 10 : 15)); // 前日 23時 10℃、前日 24時から 15℃
    expect(state(s, "temp.riseUnusual")).toBe("no");
    // 前の入口（系列をそのまま当てる）なら、前日の変化を当日に入れていた
    expect(patternsOf(s).find((r) => r.pattern.startsWith("temp.riseUnusual@"))!.state).toBe("match");
    // 下がりの型は、同じ系列から前日 23時→当日 1時の組を数えられる
    expect(state(day("2018-03-10", 2, (n) => (n <= -1 ? 15 : 10)), "temp.fallSharp")).toBe("match");
  });

  it("win 2 のいつもの値は無い（上がりのずれは求めない）", () => {
    const r = run(tempChange, day("2018-03-10", 2, (n) => (n < 22 ? 10 : 15)), { win: 2, x: 0 });
    expect("finding" in r && r.finding.unknown?.riseDev).toBe("insufficient");
  });
});

describe("疑問値（#）が、元の文字から判定まで失われずに伝わる（R3-05 の再審査）", () => {
  // 元の文字 → numericCell → valOf → wire（JSON の往復）→ usable → 気温の変化の判定。既存の演算は今のまま使う。
  it("10.0# は値 10.0・品質は正常・印 doubt。wire を往復しても印が残り、temp.change@2 は使わず、series.features@4 は使う", async () => {
    const { numericCell } = await import("../../worker/src/jma-tables");
    const { valOf } = await import("../../shared/wpe/series");
    const { readRunRequest, runRequest } = await import("../../shared/wpe/wire");
    const raw = (n: number) => (n === 19 ? "10.0#" : "15.0"); // 下がりは 19時の疑問値だけで起きる
    const d0 = Date.parse("2018-03-10T00:00:00Z");
    const points = Array.from({ length: 26 }, (_, i) => {
      const n = i - 1; // −1・0 は前日の 23・24時
      const r = raw(n);
      const c = numericCell(r, "temp");
      return { t: iso(d0 + (i - 1) * H), val: valOf({ temp: c.value, quality: { temp: c.quality }, raw: { temp: r }, provider: "JMA" } as never, "temp", "℃") };
    });
    // 1. 読み取りと valOf
    expect(numericCell("10.0#", "temp")).toEqual({ value: 10, quality: "normal" });
    expect(points[20].val).toMatchObject({ v: 10, q: "normal", doubt: true });
    const series = { var: "hour.temp", key: "temp", unit: "℃", grain: "1h" as const, where: "47893", origin: "obs" as const, frame: { from: iso(d0 - 2 * H), to: iso(d0 + 24 * H) }, points };
    // 2. wire の往復
    const read = readRunRequest(JSON.parse(JSON.stringify({ name: "temp.change@2", series, params: { win: 2, x: 0 } })));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.req.series.points[20].val).toMatchObject({ doubt: true });
    // 3. temp.change@2 は使わない（19時の 10.0 を外す）。疑問値だけで成り立つ下がりは、判定できない
    const mine = runRequest(JSON.parse(JSON.stringify({ name: "temp.change@2", series, params: { win: 2, x: 0 } })));
    expect(mine.ok && "finding" in mine.outcome && mine.outcome.finding.excluded).toEqual([{ t: "2018-03-10T19:00", why: "doubtful" }]);
    expect(patternsOfDay(read.req.series, "2018-03-10").find((r) => r.pattern.startsWith("temp.fallSharp@"))!.state).toBe("unknown");
    // 4. 既存の演算（series.features@4）は今のまま使う（2026-12-03 案A）
    const old = runRequest(JSON.parse(JSON.stringify({ name: "series.features@4", series, params: { win: 2 } })));
    expect(old.ok && "finding" in old.outcome && old.outcome.finding.excluded).toEqual([]);
    expect(old.ok && "finding" in old.outcome && old.outcome.finding.claim.maxFall).toBe(5);
  });
});
