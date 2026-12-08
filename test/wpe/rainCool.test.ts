// 雨と冷え込み（recipe.rainCool@1、WPE M1a PR 4）の試験。反証 MD-T08・T12・T16・T17、中間審査 MI-03・04・12、降水の「正常な 0 mm」と「欠測」。
import { describe, expect, it } from "vitest";
import { gridOf } from "../../shared/wpe/grid";
import { usable } from "../../shared/wpe/op";
import { tempChange, tempChangePairs } from "../../shared/wpe/ops/tempChange";
import { PROVENANCE_CONTRACT } from "../../shared/wpe/provenance";
import { rainWhyText, runRainCool, runRainCoolTraced, tempWhyText, type RainCoolResult } from "../../shared/wpe/rainCool";
import type { Series, Val } from "../../shared/wpe/types";
import { hourly } from "./parity";

const DAY = { from: "2026-12-05T00:00", to: "2026-12-06T00:00" };
/** 気温：前の日の 23時・24時（00:00）と、その日の 1〜24時。{ h: 値 } で上書き（-1 は前の日の 23時、0 は前の日の 24時）。 */
const tempDay = (base: number, set: Record<number, number | null> = {}): Series => {
  const vals: (number | null)[] = Array.from({ length: 26 }, (_, j) => base);
  for (const [h, v] of Object.entries(set)) vals[Number(h) + 1] = v;
  return hourly("hour.temp", "temp", "℃", vals, "2026-12-04T22:00");
};
/** 雨：その日の 1〜24時。{ h: 値 } で上書き。 */
const rainDay = (set: Record<number, number | null> = {}, base: number | null = 0): Series => {
  const vals: (number | null)[] = Array.from({ length: 24 }, () => base);
  for (const [h, v] of Object.entries(set)) vals[Number(h) - 1] = v;
  return hourly("hour.rain", "rain", "mm", vals, "2026-12-05T00:00");
};
const at = (s: Series, t: string, val: Val): Series => ({ ...s, points: s.points.map((p) => (p.t === t ? { ...p, val } : p)) });

describe("気温の変化の共通の計算（tempChangePairs、T12）", () => {
  it("T12：中が欠測でも両端が正常なら計算する。端が欠けた組は d が null で、欠けた時刻を持つ", () => {
    const s = tempDay(15, { 13: 20, 14: null, 15: 16, 16: null, 17: 14 });
    const u = usable(s, tempChange);
    const pairs = tempChangePairs(gridOf(s, u.points), 2);
    const by = (end: string) => pairs.find((p) => new Date(p.end).toISOString().slice(0, 16) === end)!;
    expect(by("2026-12-05T15:00")).toMatchObject({ d: -4, missing: [] }); // 13時 20 → 15時 16（14時は欠測）
    expect(by("2026-12-05T16:00")).toMatchObject({ d: null, missing: [Date.parse("2026-12-05T14:00:00Z"), Date.parse("2026-12-05T16:00:00Z")] }); // 両端とも欠測
    expect(by("2026-12-05T17:00")).toMatchObject({ d: -2, missing: [] }); // 15時 16 → 17時 14（16時は欠測）
    expect(by("2026-12-05T18:00").missing).toEqual([Date.parse("2026-12-05T16:00:00Z")]);
  });
});

describe("雨と冷え込み：重なりと、研究済みの計算（T08・T16）", () => {
  it("T08：いちばん大きな下がり（朝、雨なし）ではなく、雨と重なる午後の下がりを見つける。主張は重なりだけ。根拠は雨の時間と気温の両端", () => {
    const temp = tempDay(15, { 6: 15, 7: 12, 8: 10, 13: 18, 14: 17, 15: 14.5 });
    const rain = rainDay({ 14: 2, 15: 3 });
    const r = runRainCool(rain, temp, DAY);
    expect([r.state, r.complete, r.claim]).toEqual(["match", true, "overlaps"]);
    expect(r.matches.map((m) => [m.rain.start, m.rain.end, m.drop.start, m.drop.end, m.drop.d, m.by])).toEqual([["2026-12-05T13:00", "2026-12-05T15:00", "2026-12-05T13:00", "2026-12-05T15:00", -3.5, "actual"]]);
    expect(r.matches[0].common).toEqual({ start: "2026-12-05T13:00", end: "2026-12-05T15:00" });
    expect(r.params).toMatchObject({ win: 2, maxFall: 3.5 }); // 研究済みの temp.fallSharp@2 の定義から
    expect(r.evidence.map((e) => [e.key, e.t, e.v])).toEqual([
      ["rain", "2026-12-05T14:00", 2],
      ["rain", "2026-12-05T15:00", 3],
      ["temp", "2026-12-05T13:00", 18],
      ["temp", "2026-12-05T15:00", 14.5],
    ]);
  });

  it("T16：0.1℃ に丸めてから比べる（5.1 → 1.6 は 3.5 で成立）。3.4 は不成立。疑問値の端は使わず、不明の候補になる", () => {
    const rain = rainDay({ 11: 1, 12: 1 });
    // ほかの時間は 5.1℃（下がる組はこの1つだけ）
    expect(runRainCool(rain, tempDay(5.1, { 11: 3.4, 12: 1.6 }), DAY).state).toBe("match");
    expect(runRainCool(rain, tempDay(5.1, { 11: 3.4, 12: 1.7 }), DAY).state).toBe("no");
    const doubt = at(tempDay(5.1, { 11: 3.4, 12: 1.6 }), "2026-12-05T12:00", { v: 1.6, unit: "℃", q: "normal", src: "JMA", doubt: true });
    const r = runRainCool(rain, doubt, DAY);
    expect([r.state, r.complete]).toEqual(["unknown", false]);
    expect(r.unknown.some((u) => u.drop.why?.includes("doubtful"))).toBe(true);
  });
});

describe("時間：その日に終わる変化だけ・前の日は借りるだけ（T17・MI-03）", () => {
  it("T17：前の日 22時 → その日 0時（24時）の下がりは前の日の変化として数えない。23時 → 1時は数える", () => {
    const rainAll = rainDay({}, 1); // 一日中の雨
    const end24 = tempDay(10, { [-1]: 14, 0: 12, 1: 10 }); // 前の日の 23時 14 → その日の 1時 10（−4）
    const r = runRainCool(rainAll, end24, DAY);
    expect(r.matches.map((m) => [m.drop.start, m.drop.end])).toContainEqual(["2026-12-04T23:00", "2026-12-05T01:00"]);
    expect(r.matches.every((m) => m.drop.end > DAY.from)).toBe(true);
    // 前の日の 22時 → 0時 の下がりだけ（その日の中では下がらない）→ 数えないので不成立
    // 22時 20 → 23時 18 → 0時 16、その日は 16 のまま：22時 → 0時（−4）は前の日、23時 → 1時（−2）は届かない
    const prevOnly = hourly("hour.temp", "temp", "℃", [20, 18, 16, ...Array<number>(24).fill(16)], "2026-12-04T21:00");
    expect(runRainCool(rainAll, prevOnly, DAY).state).toBe("no");
    // 許す差（1時間）で 0時に接する前の日の変化まで届いても、前の日の変化なので数えない
    expect(runRainCool(rainAll, prevOnly, DAY, { lag: 1 }).state).toBe("no");
  });

  it("temp の期間が、対象の期間の win 時間前から始まっていなければ投げる（借りる分が無い）", () => {
    const short = hourly("hour.temp", "temp", "℃", Array<number>(24).fill(10), "2026-12-05T00:00");
    expect(() => runRainCool(rainDay(), short, DAY)).toThrow(/2 時間前から/);
  });

  it("入力の期間と対象の期間を分けて返す（入力は前の日 22時から）", () => {
    expect(runRainCool(rainDay(), tempDay(10), DAY).frame).toMatchObject({ target: DAY, input: { from: "2026-12-04T22:00", to: "2026-12-06T00:00" } });
  });
});

describe("降水の「正常な 0 mm」と「欠測」を区別する（中間審査 7章）", () => {
  const drop = tempDay(15, { 13: 18, 15: 14 });
  it("雨がすべて正常な 0 mm → 候補が無く、気温が欠測でも不成立（complete）", () => {
    const tGap = tempDay(15, { 14: null, 16: null });
    expect(runRainCool(rainDay(), tGap, DAY)).toMatchObject({ state: "no", complete: true, counts: { rain: 0, rainUnknown: 0 } });
  });
  it("雨がすべて欠測 → 気温の下がりがあれば不明", () => {
    expect(runRainCool(rainDay({}, null), drop, DAY)).toMatchObject({ state: "unknown", complete: false, counts: { rain: 0, rainUnknown: 24 } });
  });
  it("雨がすべて欠測でも、気温がどこも下がらない（欠測も無い）なら不成立", () => {
    expect(runRainCool(rainDay({}, null), tempDay(15), DAY)).toMatchObject({ state: "no", complete: true });
  });
});

describe("入口と由来（MI-04・MI-12）", () => {
  it("MI-04：同じ区切りの名前でも、本当の境目が違えば合わせない", () => {
    const am = { set: "sun.day", id: "morning", label: "朝", basis: "sun" as const, date: "2026-12-05", fromMin: 400, toMin: 600, snapped: true };
    expect(() => runRainCool({ ...rainDay(), band: am }, { ...tempDay(10), band: { ...am, fromMin: 420 } }, DAY)).toThrow(/本当の境目/);
  });

  it("知らないパラメータ・範囲の外の値・違う変数は投げる", () => {
    expect(() => runRainCool(rainDay(), tempDay(10), DAY, { foo: 1 } as never)).toThrow(/知らない/);
    expect(() => runRainCool(rainDay(), tempDay(10), DAY, { lag: -1 })).toThrow(/範囲/);
    expect(() => runRainCool(tempDay(10), rainDay(), DAY)).toThrow(/hour.rain/);
  });

  it("補修 3（MF-04・N5）：雨は正の量で rainAt 以上。rainAt は 0 より大きい数だけ。観測の刻みの倍数でなくてよい", () => {
    expect(() => runRainCool(rainDay(), tempDay(10), DAY, { rainAt: 0 })).toThrow(/0 より大きい/);
    expect(() => runRainCool(rainDay(), tempDay(10), DAY, { rainAt: -0.5 })).toThrow();
    // 0.3 mm（0.5 の倍数でない）でもよい：0.5 の雨は雨の区間になる
    const r = runRainCool(rainDay({ 14: 0.5 }), tempDay(15, { 13: 18, 15: 14.5 }), DAY, { rainAt: 0.3 });
    expect(r.counts.rain).toBe(1);
    // 条件に届かない（0.5 < 1）は候補にしない。0 mm も候補にしない
    expect(runRainCool(rainDay({ 14: 0.5 }), tempDay(15, { 13: 18, 15: 14.5 }), DAY, { rainAt: 1 }).counts.rain).toBe(0);
    expect(runRainCool(rainDay(), tempDay(15, { 13: 18, 15: 14.5 }), DAY).state).toBe("no");
  });

  it("補修 3（MC-01）：雨と気温は既存の入力の契約を通す（単位の違い・有限でない値は断る）", () => {
    const bad = rainDay({ 14: 2 });
    expect(() => runRainCool({ ...bad, unit: "cm" }, tempDay(10), DAY)).toThrow();
    // M6 試験 D（D-06）：系列も値もそろって違う単位（すべて cm）でも断る。値ごとの単位の照らしだけでは見つからない（系列の単位を契約と照らす）
    const allCm = { ...bad, unit: "cm", points: bad.points.map((p) => ({ ...p, val: { ...p.val, unit: "cm" } })) } as typeof bad;
    expect(() => runRainCool(allCm, tempDay(10), DAY)).toThrow(/単位/);
    expect(() => runRainCool(at(rainDay(), "2026-12-05T14:00", { v: Number.NaN, unit: "mm", q: "normal", src: "JMA" } as Val), tempDay(10), DAY)).toThrow(/有限/);
  });

  it("補修 3（MF-05・MF-09）：対象の期間の端は格子にそろったものだけ。時刻は厳しく読む", () => {
    expect(() => runRainCool(rainDay(), tempDay(10), { from: "2026-12-05T10:30", to: "2026-12-06T00:00" })).toThrow();
    expect(() => runRainCool(rainDay(), tempDay(10), { from: "2026-12-05T00:00", to: "2026-12-05T25:00" })).toThrow();
    expect(() => runRainCool(rainDay(), tempDay(10), { from: "2026-12-05T00:00", to: "2026-12-05T18:00" })).not.toThrow();
  });

  it("補修 3（MF-08）：24時（翌日 0:00）の雨はその日の 23〜24時。前の日の 24時（その日の 0:00）の値は数えない", () => {
    const r = runRainCool(rainDay({ 24: 2 }), tempDay(15, { 22: 18, 24: 14.5 }), DAY);
    expect(r.matches.map((m) => [m.rain.start, m.rain.end])).toEqual([["2026-12-05T23:00", "2026-12-06T00:00"]]);
  });

  it("MI-12：由来に、構成資産（演算・研究済みのパターン）とその時の値・入力の指紋が残る（契約 2）", () => {
    const t = runRainCoolTraced(rainDay({ 14: 2, 15: 3 }), tempDay(15, { 13: 18, 15: 14.5 }), DAY, { kind: "production" });
    expect(t.provenance).toMatchObject({ contract: PROVENANCE_CONTRACT, asset: "recipe.rainCool@1", params: { rainAt: 0.5, lag: 0 }, reproducibility: { kind: "traceable" } });
    expect(PROVENANCE_CONTRACT).toBe(2);
    expect(t.provenance.components).toEqual([
      { asset: "series.features@4", kind: "op" },
      { asset: "temp.change@2", kind: "op", params: { win: 2 } },
      { asset: "temp.fallSharp@2", kind: "pattern", params: { win: 2, maxFall: 3.5 } },
    ]);
    expect(t.provenance.inputs.map((i) => [i.name, i.var, i.digest.points])).toEqual([["rain", "hour.rain", 24], ["temp", "hour.temp", 26]]);
    expect(t.result.state).toBe("match");
  });
});

describe("判定できないわけの構造（M1b B、12/8）：構造が正本、文字は構造から作る", () => {
  /** すべての組で：why と missing は一緒に付き、why は missing から作った文字と同じ。成り立った組・確かめられた側には付かない。 */
  const consistent = (r: RainCoolResult) => {
    for (const u of [...r.matches, ...r.unknown]) {
      for (const [side, text] of [[u.rain, rainWhyText], [u.drop, tempWhyText]] as const) {
        expect(side.why === undefined, JSON.stringify(side)).toBe(side.missing === undefined);
        if (side.missing) expect(side.why).toBe(text(side.missing));
        if (side.ok !== null) expect(side.missing).toBeUndefined();
      }
    }
  };
  it("気温の端が欠測：欠けた時刻と記号（absent）。2 つ欠ければ 2 つ。文字は M1a からと同じ", () => {
    const r = runRainCool(rainDay({ 14: 2 }), tempDay(15, { 13: 18, 15: null }), DAY);
    const u = r.unknown.find((x) => x.drop.start === "2026-12-05T13:00")!;
    expect(u.drop.missing).toEqual([{ t: "2026-12-05T15:00", code: "absent" }]);
    expect(u.drop.why).toBe("気温の端が使えない：2026-12-05T15:00（absent）");
    const two = runRainCool(rainDay({ 14: 2 }), tempDay(15, { 13: null, 15: null }), DAY).unknown.find((x) => x.drop.start === "2026-12-05T13:00")!;
    expect(two.drop.missing).toEqual([{ t: "2026-12-05T13:00", code: "absent" }, { t: "2026-12-05T15:00", code: "absent" }]);
    consistent(r);
  });
  it("疑問値の端：記号は doubtful。雨の欠測：雨の時間の終わりの時刻と記号", () => {
    const doubt = at(tempDay(5.1, { 11: 3.4, 12: 1.6 }), "2026-12-05T12:00", { v: 1.6, unit: "℃", q: "normal", src: "JMA", doubt: true });
    const r = runRainCool(rainDay({ 11: 1, 12: 1 }), doubt, DAY);
    expect(r.unknown.some((u) => u.drop.missing?.some((m) => m.t === "2026-12-05T12:00" && m.code === "doubtful"))).toBe(true);
    consistent(r);
    const rr = runRainCool(rainDay({}, null), tempDay(15, { 13: 18, 15: 14 }), DAY);
    const ru = rr.unknown.find((x) => x.rain.end === "2026-12-05T14:00")!;
    // 期待する記号を明示する（返った値を期待値に使わない：M1b B 実装審査の推奨）。欠測の点は none: "absent"（test/wpe/parity.ts の hourly）
    expect(ru.rain.missing).toEqual([{ t: "2026-12-05T14:00", code: "absent" }]);
    expect(ru.rain.why).toBe("2026-12-05T14:00 の雨が使えない（absent）");
    consistent(rr);
  });
  it("成り立った組・不成立の日には付かない", () => {
    const r = runRainCool(rainDay({ 14: 2 }), tempDay(15, { 13: 18, 15: 14 }), DAY);
    expect(r.state).toBe("match");
    consistent(r);
    expect(JSON.stringify(r)).not.toContain("missing");
  });
});
