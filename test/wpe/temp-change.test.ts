// wpe-30：気温の変化（temp.change@1）と、気温の急な下がり・上がりのパターン。研究（research/wpe-phase3、T01〜T16）と同じ反例を本体でも。
// 実データでの照らし合わせ（2016〜2025 の全部の日で研究と同じ判定）は research/wpe-phase3/port.ts parity。
import { describe, expect, it } from "vitest";
import { patternsOf } from "../../shared/wpe/patterns";
import { monthHourOf, normalRise, tempChange } from "../../shared/wpe/ops/tempChange";
import { run } from "../../shared/wpe/op";
import { TEMP_RISE_NORMAL_W1 } from "../../shared/wpe/tempNormals";
import type { Series, Val } from "../../shared/wpe/types";
import type { Quality } from "../../shared/types";

const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);

/** その日の型の系列：対象の期間は「0時の w 時間前〜24時」（研究の 3-1）。f(n) は n 時（1〜24、前日の分は 0 以下）の気温。 */
function day(date: string, w: number, f: (n: number) => number | null, q: (n: number) => Quality = () => "normal", where = "47893"): Series {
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
      const val: Val = v === null ? ({ none: "absent" } as Val) : ({ v, unit: "℃", q: q(hr), src: "JMA" } as Val);
      return { t: iso(from + (i + 1) * H), val };
    }),
  };
}
const state = (s: Series, id: string) => patternsOf(s).find((r) => r.pattern.startsWith(`${id}@`))!.state;

describe("気温の急な下がり（temp.fallSharp@1：2時間で 3.5℃ 以上）", () => {
  it("2時間で 4℃ 下がる日は成り立つ。3.4℃ では成り立たない", () => {
    expect(state(day("2018-03-10", 2, (n) => (n < 18 ? 15 : 11)), "temp.fallSharp")).toBe("match");
    expect(state(day("2018-03-10", 2, (n) => (n < 18 ? 15 : 11.6)), "temp.fallSharp")).toBe("no");
  });

  it("T14 丸めると 3.5 に見える 3.46℃ の下がりは成り立たない（丸める前の値で）", () => {
    expect(state(day("2018-03-10", 2, (n) => (n < 18 ? 10 : 6.54)), "temp.fallSharp")).toBe("no");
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

  it("下がりと上がりは別の演算の組（win）で、同じ系列に両方を当てても互いに影響しない", () => {
    const s = day("2018-03-10", 2, (n) => (n < 22 ? 10 : 15));
    const r = run(tempChange, s, { win: 2, x: 0 });
    expect("finding" in r && r.finding.unknown?.riseDev).toBe("insufficient"); // win 2 のいつもの値は無い
  });
});
