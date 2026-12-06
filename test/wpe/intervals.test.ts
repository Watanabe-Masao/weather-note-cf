// 時間区間と関係の試験（WPE M1a PR 3、設計 第3版 7章、反証 MD-T08〜T11・T13〜T15、2026-12-06）。
// T12（中が欠測・両端が正常）は候補を作る側（気温の変化の共通の計算）の性質なので、それを取り出す PR 4 で確かめる。
import { describe, expect, it } from "vitest";
import { MS_H, msOf } from "../../shared/wpe/grid";
import { analysisFrame, and3, type Candidate, relate, relateAll, spanOf, type TimeSpan } from "../../shared/wpe/intervals";
import type { Series } from "../../shared/wpe/types";
import { hourly } from "./parity";

const acc = (s: string, e: string) => spanOf(`2026-12-05T${s}`, `2026-12-05T${e}`, "accumulation");
const btw = (s: string, e: string) => spanOf(`2026-12-05T${s}`, `2026-12-05T${e}`, "betweenObservations");
const c = (span: TimeSpan, ok: boolean | null, why?: string): Candidate => ({ span, ok, ...(why ? { why } : {}) });

describe("区間の意味と重なり（MD-01）", () => {
  it("15時の降水の値が表す 14:00〜15:00 の積算区間と、13時→16時の気温の変化の区間は重なる（共通は 14:00〜15:00）", () => {
    const r = relate(acc("14:00", "15:00"), btw("13:00", "16:00"), "overlaps");
    expect(r).toEqual({ rel: "overlaps", ok: true, by: "actual", common: { start: msOf("2026-12-05T14:00"), end: msOf("2026-12-05T15:00") } });
  });

  it("一方が他方を含めば重なる。共通は内側の区間", () => {
    expect(relate(btw("13:00", "16:00"), acc("14:00", "15:00"), "overlaps").common).toEqual({ start: msOf("2026-12-05T14:00"), end: msOf("2026-12-05T15:00") });
  });
});

describe("端点と許す差（MD-02、反証 T10・T11）", () => {
  it("T10：終わりと始まりが同じ時刻（接する）は重ならない。差 0 の先行・遅行", () => {
    const a = acc("12:00", "13:00");
    const b = btw("13:00", "15:00");
    expect(relate(a, b, "overlaps")).toEqual({ rel: "overlaps", ok: false });
    expect(relate(a, b, "precedes")).toEqual({ rel: "precedes", ok: true, by: "actual", gapH: 0 });
    expect(relate(b, a, "follows")).toEqual({ rel: "follows", ok: true, by: "actual", gapH: 0 });
  });

  it("T11：許す差だけで重なる → by: tolerance で成立、実際の共通の時間は返さない（広げた区間を雨の区間として返さない）", () => {
    const a = acc("12:00", "13:00");
    const b = btw("14:00", "16:00");
    expect(relate(a, b, "overlaps")).toEqual({ rel: "overlaps", ok: false });
    expect(relate(a, b, "overlaps", { beforeH: 0, afterH: 1 })).toEqual({ rel: "overlaps", ok: false }); // ちょうど届く（接する）だけ
    expect(relate(a, b, "overlaps", { beforeH: 0, afterH: 1.5 })).toEqual({ rel: "overlaps", ok: true, by: "tolerance" });
    expect(relate(a, b, "overlaps", { beforeH: 3, afterH: 0 })).toEqual({ rel: "overlaps", ok: false }); // 向きが違う（A の前へ広げても B に届かない）
  });

  it("許す差は A を基準にした B の範囲：先行は afterH、遅行は beforeH まで", () => {
    const a = acc("12:00", "13:00");
    const b = btw("15:00", "17:00");
    expect(relate(a, b, "precedes")).toEqual({ rel: "precedes", ok: true, by: "actual", gapH: 2 });
    expect(relate(a, b, "precedes", { beforeH: 0, afterH: 2 }).ok).toBe(true);
    expect(relate(a, b, "precedes", { beforeH: 9, afterH: 1 })).toEqual({ rel: "precedes", ok: false, gapH: 2 });
    expect(relate(b, a, "follows", { beforeH: 2, afterH: 0 }).ok).toBe(true);
    expect(relate(b, a, "follows", { beforeH: 1, afterH: 9 }).ok).toBe(false);
    expect(relate(b, a, "precedes").ok).toBe(false);
  });

  it("入口で断る：読めない時刻・逆転・長さ 0・負や NaN や無限の許す差・知らない関係", () => {
    expect(() => spanOf("2026-12-05T13:00", "2026-12-05T12:00", "accumulation")).toThrow(/逆転/);
    expect(() => spanOf("2026-12-05T13:00", "2026-12-05T13:00", "accumulation")).toThrow(/長さが 0/);
    expect(() => spanOf("きのう", "2026-12-05T13:00", "accumulation")).toThrow(/読めない/);
    expect(() => spanOf("2026-02-30T13:00", "2026-03-01T13:00", "accumulation")).toThrow(/読めない/);
    const a = acc("12:00", "13:00");
    for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY]) expect(() => relate(a, a, "overlaps", { beforeH: bad, afterH: 0 })).toThrow(/許す差/);
    expect(() => relate(a, a, "during" as never)).toThrow(/関係/);
    expect(() => relate({ start: 0, end: MS_H, meaning: "instant" as never }, a, "overlaps")).toThrow(/意味/);
  });
});

describe("入口の検査（中間審査 MI-01・MI-02）", () => {
  const ok = [c(acc("12:00", "13:00"), true)];
  it("MI-01：候補が空でも、知らない関係・負や欠けた許す差・不正な候補を、不成立にせず投げる", () => {
    expect(() => relateAll([], [], "during" as never)).toThrow(/関係/);
    expect(() => relateAll([], ok, "overlaps", { beforeH: -1, afterH: 0 })).toThrow(/許す差/);
    expect(() => relateAll([], [], "overlaps", { beforeH: 1 } as never)).toThrow(/afterH/);
    expect(() => relateAll([], [], "overlaps", { afterH: 1 } as never)).toThrow(/beforeH/);
    expect(() => relateAll([], [], "overlaps", { beforeH: "1", afterH: 0 } as never)).toThrow(/beforeH/);
    expect(() => relateAll([], [{ span: { start: MS_H, end: MS_H, meaning: "accumulation" }, ok: true }], "overlaps")).toThrow(/長さが 0/);
    expect(() => relateAll(ok, [{ span: acc("12:00", "13:00"), ok: "yes" as never }], "overlaps")).toThrow(/ok/);
    expect(() => relateAll(ok, [null as never], "overlaps")).toThrow(/候補/);
    expect(() => relate(acc("12:00", "13:00"), acc("12:00", "13:00"), "overlaps", { beforeH: 1 } as never)).toThrow(/afterH/);
    // 正しい呼び出しで候補が空なら、不成立（気象の答え）
    expect(relateAll([], [], "overlaps", { beforeH: 0, afterH: 1 })).toMatchObject({ state: "no", complete: true });
  });

  it("MI-02：後ろに余計な文字・存在しない日付・24:00 を、区間でも対象の期間でも入力の系列の期間でも投げる。+09:00 つきは同じ時刻", () => {
    expect(() => spanOf("2026-12-05T12:00garbage", "2026-12-05T13:00", "accumulation")).toThrow(/読めない/);
    expect(() => spanOf("2026-12-05T24:00", "2026-12-06T01:00", "accumulation")).toThrow(/読めない/);
    expect(spanOf("2026-12-05T12:00+09:00", "2026-12-05T13:00:00", "accumulation")).toEqual(acc("12:00", "13:00"));
    const t = hourly("hour.temp", "temp", "℃", Array<number>(24).fill(10), "2026-12-05T00:00");
    const target = { from: "2026-12-05T00:00", to: "2026-12-06T00:00" };
    expect(() => analysisFrame({ t }, { from: "2026-12-05T00:00x", to: target.to })).toThrow(/対象の期間/);
    expect(() => analysisFrame({ t: { ...t, frame: { from: "2026-02-30T00:00", to: "2026-12-06T00:00" } } }, target)).toThrow(/t の期間/);
    expect(() => analysisFrame({ t: { ...t, frame: { from: "2026-12-05T00:00", to: "2026-12-06T00:00junk" } } }, target)).toThrow(/t の期間/);
  });
});

describe("3値とすべての組（MD-03・04、反証 T08・T09・T13・T14）", () => {
  it("組の答えは3値の積（設計審査の表）", () => {
    expect(and3(true, true, true)).toBe(true);
    expect(and3(true, null, true)).toBe(null);
    expect(and3(true, null, false)).toBe(false);
    expect(and3(false, null, true)).toBe(false);
  });

  it("T08：いちばん大きな下がり（午前）は雨と重ならず、小さい下がり（午後）が重なる → 重なる組を見つける", () => {
    const rain = [c(acc("14:00", "16:00"), true)];
    const drops = [c(btw("06:00", "08:00"), true, "−5℃"), c(btw("13:00", "15:00"), true, "−4℃")];
    const r = relateAll(rain, drops, "overlaps");
    expect(r.state).toBe("match");
    expect(r.matches.map((p) => [p.a, p.b])).toEqual([[0, 1]]);
    expect(r.counts).toEqual({ a: 1, b: 2, pairs: 2, matches: 1, unknown: 0, no: 1 });
  });

  it("T09：成り立つ組が複数 → すべて返す", () => {
    const rain = [c(acc("03:00", "05:00"), true), c(acc("15:00", "17:00"), true)];
    const drops = [c(btw("02:00", "04:00"), true), c(btw("14:00", "16:00"), true), c(btw("16:00", "18:00"), true)];
    const r = relateAll(rain, drops, "overlaps");
    expect(r.matches.map((p) => [p.a, p.b])).toEqual([[0, 0], [1, 1], [1, 2]]);
    expect(r.complete).toBe(true);
  });

  it("T13：成り立つ組と不明の組が並ぶ → 全体は成立、一覧は不完全（complete: false）。不明の理由が残る", () => {
    const rain = [c(acc("14:00", "16:00"), true)];
    const drops = [c(btw("13:00", "15:00"), true), c(btw("15:00", "17:00"), null, "17時の気温が欠測")];
    const r = relateAll(rain, drops, "overlaps");
    expect([r.state, r.complete]).toEqual(["match", false]);
    expect(r.unknown.map((p) => [p.b, p.why])).toEqual([[1, "17時の気温が欠測"]]);
  });

  it("不明の組だけが残る → 全体は不明", () => {
    const r = relateAll([c(acc("14:00", "16:00"), true)], [c(btw("15:00", "17:00"), null, "欠測")], "overlaps");
    expect([r.state, r.complete]).toEqual(["unknown", false]);
  });

  it("T14：欠測があっても不成立と決まる：雨の候補が無い（期間の雨がすべて正常な 0 mm）・雨の候補が不成立・関係が不成立", () => {
    const unk = [c(btw("15:00", "17:00"), null, "欠測")];
    expect(relateAll([], unk, "overlaps")).toMatchObject({ state: "no", complete: true });
    expect(relateAll([c(acc("14:00", "16:00"), false)], unk, "overlaps")).toMatchObject({ state: "no", complete: true });
    expect(relateAll([c(acc("01:00", "02:00"), true)], unk, "overlaps")).toMatchObject({ state: "no", complete: true });
  });

  it("時間の離れた不成立の組は、数だけ（組そのものは返さない）", () => {
    const r = relateAll([c(acc("01:00", "02:00"), true)], [c(btw("10:00", "12:00"), true), c(btw("20:00", "22:00"), true)], "overlaps");
    expect([r.matches.length, r.unknown.length, r.counts.no]).toEqual([0, 0, 2]);
    expect(Object.keys(r).sort()).toEqual(["complete", "counts", "matches", "state", "unknown"]);
  });
});

describe("解析の共通の条件（MD-05、反証 T15）", () => {
  const base = (vals: number[], start = "2026-12-05T00:00"): Series => hourly("hour.temp", "temp", "℃", vals, start);
  const target = { from: "2026-12-05T00:00", to: "2026-12-06T00:00" };

  it("対象の期間と入力の期間（前の日から借りた分）を分ける", () => {
    const temp = base(Array<number>(27).fill(10), "2026-12-04T21:00");
    const rain = { ...hourly("hour.rain", "rain", "mm", Array<number>(24).fill(0), "2026-12-05T00:00") };
    expect(analysisFrame({ rain, temp }, target)).toEqual({ where: "47893", origin: "obs", target, input: { from: "2026-12-04T21:00", to: "2026-12-06T00:00" } });
  });

  it("T15：地点・観測と予報・asOf・区切りがそろわない、期間が対象を覆わない、期間が無い → 投げる", () => {
    const t = base(Array<number>(24).fill(10));
    expect(() => analysisFrame({ a: t, b: { ...t, where: "47898" } }, target)).toThrow(/地点/);
    expect(() => analysisFrame({ a: t, b: { ...t, origin: "fc" } }, target)).toThrow(/観測・予報/);
    const fc = { ...t, origin: "fc" as const, asOf: { cutoff: "2026-12-04T14:00" } };
    expect(() => analysisFrame({ a: fc, b: { ...fc, asOf: { cutoff: "2026-12-04T17:00" } } }, target)).toThrow(/asOf/);
    expect(() => analysisFrame({ a: fc, b: { ...fc, asOf: undefined } }, target)).toThrow(/asOf/);
    const am = { set: "clock.half", id: "am", label: "午前", basis: "clock" as const, date: "2026-12-05", fromMin: 0, toMin: 720, snapped: false };
    expect(() => analysisFrame({ a: { ...t, band: am }, b: { ...t, band: { ...am, id: "pm", label: "午後", fromMin: 720, toMin: 1440 } } }, target)).toThrow();
    expect(() => analysisFrame({ a: { ...t, band: am }, b: t }, target)).toThrow();
    expect(() => analysisFrame({ a: t, b: base(Array<number>(12).fill(10)) }, target)).toThrow(/覆っていない/);
    expect(() => analysisFrame({ a: t, b: { ...t, frame: undefined } }, target)).toThrow(/frame/);
    expect(() => analysisFrame({ a: t }, { from: "2026-12-06T00:00", to: "2026-12-05T00:00" })).toThrow(/逆転/);
  });
});
