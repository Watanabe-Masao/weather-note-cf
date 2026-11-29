// 前日14時の予報と実績（雨）（shared/rainAsOf.ts、2026-11-29 #569）：渡辺さんの文の表（6つの場面）と、桁・時間帯・当日の途中。
import { describe, expect, it } from "vitest";
import { rainAsOf, signed, type RainHour } from "../shared/rainAsOf";

/** 24時間分（f(n) が値）。 */
const day = (f: (n: number) => number | null, upTo = 24): RainHour[] => Array.from({ length: upTo }, (_, i) => ({ n: i + 1, value: f(i + 1) }));
const at = (hours: Record<number, number>) => (n: number) => hours[n] ?? 0;

describe("前日14時の予報と実績：文", () => {
  it("実績が多かった", () => {
    const r = rainAsOf(day(at({ 15: 2.5, 20: 1.0, 8: 0.5 })), day(at({ 14: 2.0, 16: 2.5, 19: 2.5 })), false);
    expect(r).toMatchObject({ state: "ok", fc: 4, ac: 7, diff: 3, upTo: 24 });
    expect(r.sentence).toBe("前日14時の予報は4.0mm、実績は7.0mm。予報より3.0mm多く降りました。");
  });
  it("実績が少なかった", () => {
    expect(rainAsOf(day(at({ 15: 4 })), day(at({ 15: 1 })), false).sentence).toBe("前日14時の予報は4.0mm、実績は1.0mm。予報より3.0mm少なくなりました。");
  });
  it("時点の言葉を選べる（発表と実績のページで選んだ発表・時点、11/29）", () => {
    expect(rainAsOf(day(at({ 15: 4 })), day(at({ 15: 1 })), false, "11/27 5時の発表の時点").sentence).toBe("11/27 5時の発表の時点の予報は4.0mm、実績は1.0mm。予報より3.0mm少なくなりました。");
    expect(rainAsOf(day(() => null), day(at({ 15: 1 })), false, "前日 18時").sentence).toBe("前日 18時の予報を確認できません。実績は1.0mmでした。");
  });
  it("時点が当日なら、その時刻から後だけを比べる（それより前は、その時点ではもう過ぎていた）", () => {
    const r = rainAsOf(day(at({ 9: 5, 20: 1 })), day(at({ 9: 2, 19: 3 })), false, "11/9 17時の発表の時点", 17);
    expect(r).toMatchObject({ state: "ok", from: 17, upTo: 24, fc: 1, ac: 3, diff: 2 });
    expect(r.sentence).toBe("11/9 17時の発表の時点の予報は1.0mm、実績は3.0mm（17時から）。予報より2.0mm多く降りました。");
    expect(r.bands.map((b) => [b.from, b.to, b.fc, b.ac, !!b.before])).toEqual([
      [0, 6, null, null, true],
      [6, 12, null, null, true],
      [17, 18, 0, 0, false],
      [18, 24, 1, 3, false],
    ]);
    // 当日の途中で、時点より後の観測がまだ無い
    expect(rainAsOf(day(at({ 20: 1 })), day(() => 0, 12), true, "当日 17時", 17).state).toBe("notYet");
  });
  it("どちらも 0", () => {
    expect(rainAsOf(day(() => 0), day(() => 0), false).sentence).toBe("予報・実績ともに0.0mmでした。");
  });
  it("合計は同じで時間帯が違う（午前は 0〜12時、午後は 12〜24時）", () => {
    expect(rainAsOf(day(at({ 9: 4 })), day(at({ 16: 4 })), false).sentence).toBe("一日合計は予報・実績ともに4.0mm。予報は午前、実際は午後に降りました。");
    // 同じ側なら時間帯は言わない
    expect(rainAsOf(day(at({ 9: 4 })), day(at({ 10: 4 })), false).sentence).toBe("一日合計は予報・実績ともに4.0mm。");
  });
  it("当日の途中：観測がそろった時刻までで両方を集計（そのあとの予報は数えない）", () => {
    const r = rainAsOf(day(at({ 5: 2, 15: 6 })), day(at({ 5: 3 }), 12), true);
    expect(r).toMatchObject({ state: "ok", upTo: 12, fc: 2, ac: 3, diff: 1 });
    expect(r.sentence).toBe("12時までの雨量は、予報2.0mm・実績3.0mm。");
    expect(r.bands.map((b) => [b.from, b.to, b.fc, b.ac, !!b.pending])).toEqual([
      [0, 6, 2, 3, false],
      [6, 12, 0, 0, false],
      [12, 18, 6, null, true],
      [18, 24, 0, null, true],
    ]);
  });
  it("当日の途中で時間帯の中ほどまで：その時間帯はそろった時刻で切る", () => {
    const r = rainAsOf(day(at({ 7: 1, 9: 2 })), day(at({ 7: 1 }), 8), true);
    expect(r.bands[1]).toMatchObject({ from: 6, to: 8, fc: 1, ac: 1, diff: 0 });
    expect(r.sentence).toBe("8時までの雨量は、予報・実績ともに1.0mm。");
  });
  it("前日14時の記録が無い", () => {
    expect(rainAsOf(day(() => null), day(at({ 3: 7 })), false)).toMatchObject({ state: "noForecast", sentence: "前日14時の予報を確認できません。実績は7.0mmでした。" });
  });
  it("実績に欠測（1時間でも）・過ぎた日に時間が足りない", () => {
    expect(rainAsOf(day(() => 0), day((n) => (n === 10 ? null : 0)), false)).toMatchObject({ state: "actualMissing", sentence: "実績が一部そろっていないため、一日合計の差は未確定です。" });
    expect(rainAsOf(day(() => 0), day(() => 0, 20), false).state).toBe("actualMissing");
  });
  it("当日、まだ観測が無い", () => {
    expect(rainAsOf(day(() => 0), [], true).state).toBe("notYet");
  });
});

describe("前日14時の予報と実績：桁", () => {
  it("小数1桁。合計は足してから丸め、差は丸めた値どうし", () => {
    const r = rainAsOf(day(at({ 1: 0.15, 2: 0.15 })), day(at({ 1: 0.5 })), false);
    expect(r).toMatchObject({ fc: 0.3, ac: 0.5, diff: 0.2 });
  });
  it("差の書き方", () => {
    expect([signed(3), signed(-0.5), signed(0)]).toEqual(["+3.0", "−0.5", "±0.0"]);
  });
});
